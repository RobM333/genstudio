"use client";

// My Avatar, truest mouth (Rob 2026-12-29): a 20-30 second video of the person
// talking. It starts with a consent line and a fresh code said on camera, then
// they just talk. The lip-sync engines keep their real head movement and
// expressions and redraw only the mouth. The video goes straight from the
// browser to storage (too big for our server); the server only checks the words.

import { useEffect, useRef, useState } from "react";
import type { AppMode } from "@/lib/config";
import { CLIP_TALK_IDEAS, clipConsentSentence, MAX_CLIP_SECONDS, MIN_CLIP_SECONDS } from "@/lib/talk";
import { InlineIcon } from "./GlassIcon";

export type TalkClip = { url: string; token: string; seconds?: number; shape?: "9:16" | "16:9" | "1:1" };

const VIDEO_TYPES = ["video/mp4", "video/quicktime", "video/webm"];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function pickRecorderType(): string {
  for (const t of ["video/mp4;codecs=avc1,mp4a", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"]) {
    if (typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(t)) return t;
  }
  return "";
}

function shapeOf(w: number, h: number): TalkClip["shape"] {
  if (!w || !h) return "9:16";
  const r = w / h;
  return r > 1.2 ? "16:9" : r < 0.83 ? "9:16" : "1:1";
}

async function upload(file: Blob, type: string): Promise<{ url: string; demo?: boolean }> {
  const res = await fetch("/api/upload", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind: "clip", type, size: file.size }) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "We couldn't upload your clip.");
  if (data.demo) return { url: URL.createObjectURL(file), demo: true };
  const put = await fetch(data.uploadUrl, { method: "PUT", body: file, headers: { "Content-Type": type } });
  if (!put.ok) throw new Error("The upload didn't finish. Please try again.");
  return { url: String(data.fileUrl) };
}

export default function ClipSetup({ mode, onDone, onCancel }: { mode: AppMode; onDone: (clip: TalkClip) => void; onCancel?: () => void }) {
  const [code, setCode] = useState<{ code: string; ts: string; codeToken: string } | null>(null);
  const [camera, setCamera] = useState(false);
  const [live, setLive] = useState(false); // frames are arriving
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [talked, setTalked] = useState(0); // seconds the microphone heard talking (a guide; the server checks the words)
  const [quiet, setQuiet] = useState(false); // the last take was mostly quiet
  const [clip, setClip] = useState<{ blob: Blob; type: string; preview: string; shape: TalkClip["shape"] } | null>(null);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recRef = useRef<MediaRecorder | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    fetch("/api/talk", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "code" }) })
      .then((r) => r.json())
      .then((d) => d.code && setCode(d))
      .catch(() => setError("Couldn't get your code. Please reload the page."));
    return () => stopAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const audioRef = useRef<AudioContext | null>(null);
  const talkedRef = useRef<() => number>(() => 0);

  function stopAll() {
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = null;
    audioRef.current?.close().catch(() => {});
    audioRef.current = null;
    if (recRef.current && recRef.current.state !== "inactive") recRef.current.stop();
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }

  // The camera picture is attached once the video box is on the page.
  useEffect(() => {
    const v = videoRef.current;
    const s = streamRef.current;
    if (!camera || !v || !s) return;
    v.srcObject = s;
    const ok = () => setLive(true);
    v.addEventListener("playing", ok);
    v.play().catch(() => {});
    const watchdog = setTimeout(() => {
      if (!v.videoWidth) setError("The camera picture isn't coming through. Check the lens cover or privacy switch, and close other apps using the camera.");
    }, 4000);
    return () => {
      v.removeEventListener("playing", ok);
      clearTimeout(watchdog);
    };
  }, [camera]);

  async function openCamera() {
    setError(null);
    setClip(null);
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } }, audio: { echoCancellation: true, noiseSuppression: true } });
      streamRef.current = s;
      setLive(false);
      setCamera(true);
    } catch (e) {
      const name = (e as DOMException)?.name;
      setError(
        name === "NotAllowedError"
          ? "Your browser blocked the camera or microphone. Click the camera icon in the address bar, allow both, then try again."
          : name === "NotFoundError"
            ? "We couldn't find a camera and microphone. You can upload a video instead."
            : "We couldn't start the camera. You can upload a video instead.",
      );
    }
  }

  function startRecording() {
    const s = streamRef.current;
    if (!s) return;
    const type = pickRecorderType();
    let rec: MediaRecorder;
    try {
      rec = type ? new MediaRecorder(s, { mimeType: type }) : new MediaRecorder(s);
    } catch {
      setError("This browser can't record video. Please upload a video instead.");
      return;
    }
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    rec.onstop = () => {
      const base = (rec.mimeType || type || "video/webm").split(";")[0];
      const blob = new Blob(chunks, { type: base });
      const v = videoRef.current;
      const shape = shapeOf(v?.videoWidth ?? 0, v?.videoHeight ?? 0);
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
      setCamera(false);
      setRecording(false);
      setClip({ blob, type: base, preview: URL.createObjectURL(blob), shape });
    };
    recRef.current = rec;
    rec.start(1000);
    setSeconds(0);
    setTalked(0);
    setQuiet(false);
    setRecording(true);
    // A simple loudness meter: time with sound well above the room's quiet counts as talking.
    let level: (() => number) | null = null;
    try {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AC();
      audioRef.current = ctx;
      const an = ctx.createAnalyser();
      an.fftSize = 1024;
      ctx.createMediaStreamSource(s).connect(an);
      const buf = new Float32Array(an.fftSize);
      level = () => {
        an.getFloatTimeDomainData(buf);
        let sum = 0;
        for (const v of buf) sum += v * v;
        return Math.sqrt(sum / buf.length);
      };
    } catch {
      level = null;
    }
    let floor = 0.01;
    let talk = 0;
    const started = Date.now();
    let last = started;
    talkedRef.current = () => (level ? talk : (Date.now() - started) / 1000);
    timerRef.current = setInterval(() => {
      const now = Date.now();
      const secs = Math.floor((now - started) / 1000);
      setSeconds(secs);
      if (level) {
        const l = level();
        // The quiet level follows the room slowly upwards and drops at once to anything quieter.
        floor = l < floor ? Math.max(l, 0.002) : floor * 1.002;
        if (l > Math.max(floor * 3, 0.015)) talk += (now - last) / 1000;
        setTalked(Math.floor(talk));
      }
      last = now;
      if (secs >= MAX_CLIP_SECONDS) stopRecording();
    }, 200);
  }

  function stopRecording() {
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = null;
    setQuiet(talkedRef.current() < MIN_CLIP_SECONDS);
    audioRef.current?.close().catch(() => {});
    audioRef.current = null;
    if (recRef.current && recRef.current.state !== "inactive") recRef.current.stop();
  }

  function pickFile(f: File | undefined) {
    setError(null);
    if (!f) return;
    const type = f.type.toLowerCase();
    if (!VIDEO_TYPES.includes(type)) {
      setError("Please use an MP4, MOV or WebM video.");
      return;
    }
    const url = URL.createObjectURL(f);
    const probe = document.createElement("video");
    probe.preload = "metadata";
    probe.onloadedmetadata = () => {
      if (probe.duration && probe.duration > MAX_CLIP_SECONDS + 5) {
        setError(`That video is about ${Math.round(probe.duration)} seconds. Please use one under a minute.`);
        return;
      }
      setClip({ blob: f, type, preview: url, shape: shapeOf(probe.videoWidth, probe.videoHeight) });
    };
    probe.onerror = () => setClip({ blob: f, type, preview: url, shape: "9:16" });
    probe.src = url;
  }

  async function useClip() {
    if (!clip || !code) return;
    setError(null);
    try {
      setBusy("Uploading your clip...");
      const up = await upload(clip.blob, clip.type);
      setBusy("Checking the consent line and your code...");
      const res = await fetch("/api/talk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "clip", fileUrl: up.url, consent: consent ? "yes" : "no", ...code }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error ?? "We couldn't check your clip.");
      if (d.status === "COMPLETED") {
        onDone({ url: d.url, token: d.token, shape: clip.shape });
        return;
      }
      const started = Date.now();
      while (Date.now() - started < 4 * 60 * 1000) {
        await sleep(2500);
        const q = new URLSearchParams({ step: "clip", requestId: d.requestId, fileUrl: up.url, code: code.code, checkToken: d.checkToken });
        const c = await fetch(`/api/talk?${q}`).then((r) => r.json());
        if (c.status === "CHECKING") continue;
        if (c.status === "COMPLETED") {
          onDone({ url: c.url, token: c.token, seconds: c.seconds, shape: clip.shape });
          return;
        }
        throw new Error(c.error ?? "We couldn't check your clip.");
      }
      throw new Error("The check is taking too long. Please try again.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  const line = code ? clipConsentSentence(code.code) : "Getting your code...";

  return (
    <div className="clip-setup">
      <p className="muted small talk-intro">
        Film yourself talking, looking at the camera, in good light. Keep talking the whole time: we need at least {MIN_CLIP_SECONDS} seconds of you actually talking, the line in the box included (pauses don&apos;t count). 20 to 30 seconds is best. Start by saying the line out loud, then keep going about who you are and what you do.
        Your videos keep your real head movement and expressions, and only your mouth is changed to say your new words. They also keep this clip&apos;s
        background and outfit.
      </p>
      <blockquote className="talk-script talk-read">{line}</blockquote>
      <p className="muted small">{CLIP_TALK_IDEAS}</p>

      {camera && (
        <div className="clip-cam">
          <video ref={videoRef} muted playsInline className="clip-video" />
          <p className="muted small">Make sure your face and shoulders are in the picture, with a little space above your head. Your videos come out this same shape.</p>
          {!recording ? (
            <button className="btn" onClick={startRecording} disabled={!live || !code}>
              <InlineIcon name="talk" /> {live ? "Start filming" : "Starting the camera..."}
            </button>
          ) : (
            <button className="btn" onClick={stopRecording} disabled={seconds < MIN_CLIP_SECONDS}>
              ■ Stop ({seconds}s)
            </button>
          )}
          {recording && (
            <p className={talked >= MIN_CLIP_SECONDS ? "muted small" : "small avatar-wait"}>
              Talking: {Math.min(talked, MIN_CLIP_SECONDS)} of {MIN_CLIP_SECONDS} seconds.{" "}
              {seconds < 8 ? "Say the line first, with your code..." : talked < MIN_CLIP_SECONDS ? "Keep talking the whole time, pauses don't count." : "Great, press Stop whenever you're ready."}
            </p>
          )}
        </div>
      )}

      {!camera && !clip && (
        <div className="chip-row">
          <button className="btn" onClick={openCamera} disabled={mode === "locked" || !code}>
            <InlineIcon name="talk" /> Film it with my camera
          </button>
          <button className="btn btn-light" onClick={() => fileRef.current?.click()} disabled={mode === "locked" || !code}>
            Upload a video
          </button>
          <input ref={fileRef} type="file" accept="video/mp4,video/quicktime,video/webm" hidden onChange={(e) => pickFile(e.target.files?.[0])} />
          {onCancel && (
            <button className="link-btn small" onClick={onCancel}>
              Cancel
            </button>
          )}
        </div>
      )}

      {clip && !camera && (
        <div className="clip-review">
          <video src={clip.preview} controls playsInline className="clip-video" />
          {quiet && (
            <p className="notice warn small-notice">
              That take sounded mostly quiet. We need at least {MIN_CLIP_SECONDS} seconds of you actually talking, so it may not pass. Press &quot;Film or pick again&quot; and keep talking the whole time.
            </p>
          )}
          <label className="refs-consent">
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
            <span>This is me. I agree to ToastyFly using my face and voice from this clip for videos only I make, and I won&apos;t use it to pretend to be anyone else.</span>
          </label>
          <div className="chip-row">
            <button className="btn" onClick={useClip} disabled={!consent || Boolean(busy) || mode === "locked"}>
              {busy ?? "Use this clip"}
            </button>
            <button className="link-btn small" onClick={() => { setClip(null); setConsent(false); }} disabled={Boolean(busy)}>
              Film or pick again
            </button>
          </div>
          {!consent && !busy && <p className="muted small avatar-wait">Tick the box above first, then press &quot;Use this clip&quot;.</p>}
          <p className="muted small">Checking the clip is free. We check that we hear the line, your code and at least {MIN_CLIP_SECONDS} seconds of talking.</p>
        </div>
      )}

      {error && <p className="notice warn small-notice">{error}</p>}
    </div>
  );
}
