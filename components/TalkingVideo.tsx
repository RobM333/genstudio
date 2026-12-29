"use client";

// My Avatar (was "You, talking"): set up your voice and photo once, add a few
// looks of yourself, then type a script and get a video of you saying it in
// your own voice, across a few scenes.
// The voice copy, the photo and the looks are kept in this browser, and in the
// person's account when they are signed in (accounts on).

import { useEffect, useRef, useState } from "react";
import type { AppMode } from "@/lib/config";
import { AD_LANGUAGES } from "@/lib/adplan";
import { formatCredits } from "@/lib/pricing";
import { creditsFor } from "@/lib/pricing";
import {
  consentSentence,
  MAX_RECORD_SECONDS,
  MAX_TALK_CHARS,
  MAX_TALK_SECONDS,
  MIN_RECORD_SECONDS,
  READING_SCRIPT,
  SAMPLE_LINE,
  setupCost,
  talkSeconds,
  TALK_SPEECH_MODEL_ID,
} from "@/lib/talk";
import { finishReference, shrink } from "./ReferencesBox";
import { post, waitForResult } from "./storyRunner";
import { useAccount } from "./account/Account";
import { InlineIcon } from "./GlassIcon";
import PhotoPicker from "./PhotoPicker";
import ClipSetup, { type TalkClip } from "./ClipSetup";
import {
  AI_LABEL_NOTE,
  AVATAR_ENGINES,
  avatarCost,
  checkAvatarScript,
  engineFor,
  ENGINE_TEST_ORDER,
  CLIP_TEST_ORDER,
  LOOK_PLACES,
  LOOK_USD,
  lookLabel,
  MAX_LOOKS,
  cleanSayAs,
  MAX_SAY_AS,
  splitScenes,
  type AvatarQuality,
  type SayAs,
} from "@/lib/avatar";

export type TalkVoice = { id: string; token: string; sampleUrl?: string; at: number };
export type TalkPhoto = { url: string; token: string; shape?: "1:1" | "16:9" | "9:16" }; // the video keeps the photo's shape
export type TalkLook = TalkPhoto & { label: string; at: number };
export type TalkSetup = { voice?: TalkVoice; photo?: TalkPhoto; looks?: TalkLook[]; quality?: AvatarQuality; sayAs?: SayAs[]; clip?: TalkClip };

const STORE = "genstudio.talk.v1";

export function loadTalk(): TalkSetup {
  try {
    const raw = localStorage.getItem(STORE);
    const t = raw ? (JSON.parse(raw) as TalkSetup) : null;
    if (t && typeof t === "object")
      return {
        voice: t.voice && t.voice.id && t.voice.token ? t.voice : undefined,
        photo: t.photo && t.photo.url && t.photo.token ? t.photo : undefined,
        looks: Array.isArray(t.looks) ? t.looks.filter((l) => l && l.url && l.token).slice(0, MAX_LOOKS) : undefined,
        quality: t.quality === "best" ? "best" : "standard",
        sayAs: cleanSayAs(t.sayAs),
        clip: t.clip && t.clip.url && t.clip.token ? t.clip : undefined,
      };
  } catch {
    // nothing saved, or storage blocked
  }
  return {};
}

export function saveTalk(t: TalkSetup) {
  try {
    localStorage.setItem(STORE, JSON.stringify(t));
  } catch {
    // storage full or blocked: the setup just won't be remembered
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Turns any browser recording into a mono 24 kHz WAV file, which the voice copy accepts. */
async function toWav(blob: Blob): Promise<Blob> {
  const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AC();
  const decoded = await ctx.decodeAudioData(await blob.arrayBuffer());
  ctx.close().catch(() => {});
  const rate = 24000;
  const off = new OfflineAudioContext(1, Math.ceil(decoded.duration * rate), rate);
  const src = off.createBufferSource();
  src.buffer = decoded;
  src.connect(off.destination);
  src.start();
  const pcm = (await off.startRendering()).getChannelData(0);
  const buf = new ArrayBuffer(44 + pcm.length * 2);
  const v = new DataView(buf);
  const text = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  text(0, "RIFF");
  v.setUint32(4, 36 + pcm.length * 2, true);
  text(8, "WAVE");
  text(12, "fmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  text(36, "data");
  v.setUint32(40, pcm.length * 2, true);
  for (let i = 0; i < pcm.length; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, pcm[i])) * 0x7fff, true);
  return new Blob([buf], { type: "audio/wav" });
}

/** Records the voice once: the consent sentence with a fresh code, then a short passage. */
export function VoiceSetup({ mode, onDone, onCancel }: { mode: AppMode; onDone: (v: TalkVoice) => void; onCancel?: () => void }) {
  const [code, setCode] = useState<{ code: string; ts: string; codeToken: string } | null>(null);
  const [consent, setConsent] = useState(false);
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [clip, setClip] = useState<Blob | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const rec = useRef<MediaRecorder | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const clipUrl = clip ? URL.createObjectURL(clip) : "";

  useEffect(() => {
    fetch("/api/talk", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "code" }) })
      .then((r) => r.json())
      .then((d) => d.code && setCode(d))
      .catch(() => setError("Couldn't get your code. Please reload the page."));
    return () => {
      if (timer.current) clearInterval(timer.current);
      rec.current?.stream.getTracks().forEach((t) => t.stop());
    };
  }, []);

  async function start() {
    setError(null);
    setClip(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      const r = new MediaRecorder(stream);
      const parts: Blob[] = [];
      r.ondataavailable = (e) => e.data.size && parts.push(e.data);
      r.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        setClip(new Blob(parts, { type: r.mimeType || "audio/webm" }));
      };
      rec.current = r;
      r.start();
      setSeconds(0);
      setRecording(true);
      const began = Date.now();
      timer.current = setInterval(() => {
        const s = Math.floor((Date.now() - began) / 1000);
        setSeconds(s);
        if (s >= MAX_RECORD_SECONDS) stop();
      }, 250);
    } catch {
      setError("We couldn't use your microphone. Allow microphone access in your browser and try again.");
    }
  }

  function stop() {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
    setRecording(false);
    if (rec.current?.state === "recording") rec.current.stop();
    // Stopped after the first line only: say so straight away, before anything is sent.
    setSeconds((s) => {
      if (s < MIN_RECORD_SECONDS)
        setError(`That was only ${s} seconds. Please record again and read everything in the box in one go, from the consent line at the start right to the end.`);
      return s;
    });
  }

  async function send() {
    if (!clip || !code) return;
    setError(null);
    if (!consent) return setError("Please tick the box first.");
    if (seconds < MIN_RECORD_SECONDS)
      return setError(`That was only ${seconds} seconds. Please record again and read everything in the box in one go, from the consent line at the start right to the end.`);
    try {
      setBusy("Getting the recording ready...");
      const wav = await toWav(clip);
      const form = new FormData();
      form.append("file", wav, "voice.wav");
      form.append("code", code.code);
      form.append("ts", code.ts);
      form.append("codeToken", code.codeToken);
      form.append("consent", "yes");
      setBusy("Uploading...");
      const res = await fetch("/api/talk", { method: "POST", body: form });
      let d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error ?? "Upload failed.");
      if (d.status !== "COMPLETED") {
        setBusy("Checking your consent sentence...");
        const q = new URLSearchParams({ step: "consent", requestId: d.requestId, audioUrl: d.audioUrl, code: d.code, checkToken: d.checkToken });
        for (let i = 0; ; i++) {
          if (i > 60) throw new Error("The check took too long. Please try again.");
          await sleep(2500);
          const r = await fetch(`/api/talk?${q}`);
          d = await r.json().catch(() => ({}));
          if (!r.ok || d.status === "REJECTED" || d.status === "FAILED") throw new Error(d.error ?? "The check didn't work.");
          if (d.status === "COPYING") break;
        }
        setBusy("Making the copy of your voice...");
        const c = new URLSearchParams({ step: "clone", requestId: d.requestId, cloneToken: d.cloneToken });
        for (let i = 0; ; i++) {
          if (i > 90) throw new Error("The voice copy took too long. Please try again.");
          await sleep(3000);
          const r = await fetch(`/api/talk?${c}`);
          d = await r.json().catch(() => ({}));
          if (!r.ok || d.status === "FAILED") throw new Error(d.error ?? "The voice copy didn't work.");
          if (d.status === "COMPLETED") break;
        }
      }
      // A short sample, so they can hear it. Using the copy straight away also keeps it from expiring.
      setBusy("Saying hello in your new voice...");
      let sampleUrl: string | undefined;
      try {
        const s = await post("/api/talk", { action: "speak", text: SAMPLE_LINE, voiceId: d.voiceId, voiceToken: d.voiceToken, language: "English" });
        const out = await waitForResult(TALK_SPEECH_MODEL_ID, s);
        sampleUrl = out.url !== "demo" ? out.url : undefined;
      } catch {
        // the sample is a nice extra; the voice is ready without it
      }
      onDone({ id: d.voiceId, token: d.voiceToken, sampleUrl, at: Date.now() });
    } catch (e) {
      setError((e as Error).message || "Something went wrong.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="talk-setup">
      <p className="talk-intro">
        Press <strong>Start recording</strong> and read everything in the box below out loud, in one go, in your normal voice. It starts with a consent line
        that has your code in it. Keep reading straight on to the end, then press <strong>Stop</strong>. It takes about a minute. A quiet room helps.
      </p>
      <blockquote className="talk-script talk-read">
        {code ? `${consentSentence(code.code)} ${READING_SCRIPT}` : "Getting your code..."}
      </blockquote>
      <div className="talk-rec">
        {recording ? (
          <button className="btn btn-light" onClick={stop}>
            ■ Stop ({seconds}s)
          </button>
        ) : (
          <button className="btn btn-light" onClick={start} disabled={!code || !!busy || mode === "locked"}>
            <InlineIcon name="talk" /> {clip ? "Record again" : "Start recording"}
          </button>
        )}
        {recording && (
          <span className={seconds >= MIN_RECORD_SECONDS ? "small" : "muted small"}>
            {seconds < 8 ? "Reading the consent line, with your code..." : seconds < MIN_RECORD_SECONDS ? "Keep going, read right to the end of the box" : "Great, press Stop when you reach the end"}
          </span>
        )}
        {onCancel && !recording && (
          <button className="link-btn" onClick={onCancel}>
            Cancel
          </button>
        )}
      </div>
      {clip && !recording && seconds >= MIN_RECORD_SECONDS && (
        <>
          <audio src={clipUrl} controls className="talk-audio" />
          <label className="refs-consent">
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
            <span>This is my own voice. I agree to ToastyFly making a copy of it that only I use, and I won&apos;t use it to pretend to be anyone else.</span>
          </label>
          <button className="btn btn-light" onClick={send} disabled={!!busy}>
            {busy ?? `Make my voice copy · ${mode === "demo" ? "free in demo" : `est. ${formatCredits(setupCost())}`}`}
          </button>
          {mode !== "demo" && <p className="muted small">One time only, about {creditsFor(setupCost())} credits. If the check or the copy fails, it uses none.</p>}
        </>
      )}
      {error && <p className="notice warn small-notice">{error}</p>}
    </div>
  );
}

/** The user's own photo, checked like every person picture, plus a "this is me" tick. Drop, pick or take it with the camera. */
export function PhotoSetup({ mode, onDone }: { mode: AppMode; onDone: (p: TalkPhoto) => void }) {
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function upload(file: File) {
    setError(null);
    try {
      setBusy("Uploading...");
      const form = new FormData();
      form.append("file", await shrink(file, false), file.name);
      form.append("kind", "person");
      form.append("consent", "yes");
      const res = await fetch("/api/reference", { method: "POST", body: form });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Upload failed.");
      if (data.status !== "COMPLETED") setBusy("Checking the photo...");
      const done = await finishReference(data, "person");
      const dims = await createImageBitmap(file).then((b) => b.width / b.height).catch(() => 1);
      onDone({ ...done, shape: dims > 1.25 ? "16:9" : dims < 0.8 ? "9:16" : "1:1" });
    } catch (e) {
      setError((e as Error).message || "Upload failed.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="talk-setup">
      <p className="muted small">A clear, well-lit photo of you looking at the camera, head and shoulders, on your own. The video keeps its shape.</p>
      <label className="refs-consent">
        <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
        <span>This is a photo of me, the same person whose voice I recorded. I&apos;m an adult.</span>
      </label>
      <PhotoPicker
        onFile={upload}
        check={() => (consent ? null : "Please tick the box first.")}
        disabled={mode === "locked"}
        busy={busy}
      />
      {error && <p className="notice warn small-notice">{error}</p>}
    </div>
  );
}

/** Makes a new look of you: the same face in another place or outfit, from your own checked photo. */
function LookMaker({ mode, photo, onDone, onCancel }: { mode: AppMode; photo: TalkPhoto; onDone: (l: TalkLook) => void; onCancel: () => void }) {
  const [place, setPlace] = useState(LOOK_PLACES[0].id);
  const [ownPlace, setOwnPlace] = useState("");
  const [outfit, setOutfit] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function make() {
    setError(null);
    try {
      setBusy("Making your new look...");
      const shape = photo.shape ?? "9:16";
      let d = await post("/api/talk", { action: "look", photoUrl: photo.url, photoToken: photo.token, place, ownPlace, outfit, shape });
      if (d.status !== "COMPLETED") {
        const q = new URLSearchParams({ step: "look", requestId: String(d.requestId ?? ""), lookToken: String((d as { lookToken?: string }).lookToken ?? "") });
        for (let i = 0; ; i++) {
          if (i > 60) throw new Error("The new look took too long. Please try again.");
          await sleep(3000);
          const r = await fetch(`/api/talk?${q}`);
          d = await r.json().catch(() => ({}));
          if (!r.ok || d.status === "FAILED") throw new Error(d.error ?? "The new look didn't work.");
          if (d.status === "COMPLETED") break;
        }
      }
      const out = d as { url?: string; token?: string };
      if (!out.url || !out.token) throw new Error("The new look didn't work.");
      onDone({ url: out.url, token: out.token, shape, label: lookLabel(place, ownPlace, outfit), at: Date.now() });
    } catch (e) {
      setError((e as Error).message || "Something went wrong.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="talk-setup avatar-look-maker">
      <p className="muted small">Same you, somewhere new. Pick a place, and an outfit if you like.</p>
      <div className="chip-row">
        {LOOK_PLACES.map((p) => (
          <button key={p.id} className={place === p.id && !ownPlace.trim() ? "chip active" : "chip"} onClick={() => { setPlace(p.id); setOwnPlace(""); }}>
            {p.label}
          </button>
        ))}
      </div>
      <input className="text-input" maxLength={200} placeholder="Or describe your own place, e.g. my candle workshop" value={ownPlace} onChange={(e) => setOwnPlace(e.target.value)} />
      <input className="text-input" maxLength={150} placeholder="Outfit (optional), e.g. a navy blazer" value={outfit} onChange={(e) => setOutfit(e.target.value)} />
      <div className="talk-rec">
        <button className="btn btn-light" onClick={make} disabled={!!busy || mode === "locked"}>
          {busy ?? `Make this look · ${mode === "demo" ? "free in demo" : `est. ${formatCredits(LOOK_USD)}`}`}
        </button>
        {!busy && (
          <button className="link-btn" onClick={onCancel}>
            Cancel
          </button>
        )}
      </div>
      {mode !== "demo" && !busy && <p className="muted small">About {creditsFor(LOOK_USD)} credits. If it fails, it uses none.</p>}
      {error && <p className="notice warn small-notice">{error}</p>}
    </div>
  );
}

/** Your photo and looks, as one list: your own photo is always the first look. */
export function avatarLooks(setup: TalkSetup): TalkLook[] {
  if (!setup.photo) return [];
  return [{ ...setup.photo, label: "My photo", at: 0 }, ...(setup.looks ?? [])];
}

/** The Create form for My Avatar: your voice, face and looks, the script in scenes, quality, then make it. */
export function TalkForm({
  mode,
  setup,
  onSetup,
  text,
  onText,
  language,
  onLanguage,
  onGenerate,
  onEngineTest,
  error,
}: {
  mode: AppMode;
  setup: TalkSetup;
  onSetup: (t: TalkSetup) => void;
  text: string;
  onText: (t: string) => void;
  language: string;
  onLanguage: (l: string) => void;
  /** Starts the video; sceneLooks holds the look picture for each scene, in order. */
  onGenerate: (sceneLooks: string[]) => void;
  /** Owner only: the same words and photo through all five engines, side by side (or the clip through the lip-sync ones). */
  onEngineTest?: (clip?: boolean) => void;
  error?: string | null;
}) {
  const owner = Boolean(useAccount()?.me.admin);
  // The voice copy, photo check and looks finish after a wait, so they read the
  // setup as it is then (not as it was when they started) and never undo each other.
  const latest = useRef(setup);
  latest.current = setup;
  const [redoVoice, setRedoVoice] = useState(false);
  const [filming, setFilming] = useState(false);
  const [redoPhoto, setRedoPhoto] = useState(false);
  const [makingLook, setMakingLook] = useState(false);
  const [picked, setPicked] = useState<string[]>([]); // the look chosen for each scene, by picture
  const ready = Boolean(setup.voice && setup.photo);
  const looks = avatarLooks(setup);
  const quality: AvatarQuality = setup.quality ?? "standard";
  const secs = talkSeconds(text, language);
  const tooLong = secs > MAX_TALK_SECONDS;
  const scenes = splitScenes(text, language);
  // A scene without a choice uses the looks in turn, so a longer script changes scene by itself.
  const sceneLooks = scenes.map((_, i) => {
    const want = picked[i];
    return want && looks.some((l) => l.url === want) ? want : (looks[i % Math.max(1, looks.length)]?.url ?? "");
  });
  const script = text.trim() ? checkAvatarScript(text) : ({ ok: true } as const);
  const waitReason = !setup.voice
    ? "First copy your voice in step 2, Your avatar."
    : !setup.photo
      ? "Next add your photo in step 2, Your avatar."
      : !text.trim()
        ? "Type what you want to say in step 3, then press the button."
        : tooLong
          ? `Your script is too long. Keep it under ${MAX_TALK_SECONDS} seconds of talking.`
          : null;
  const cost = avatarCost(scenes.length ? scenes : ["a few words"], quality, language);
  const pick = (i: number, url: string) => setPicked((p) => { const next = [...p]; next[i] = url; return next; });

  return (
    <>
      <section className="g-step">
        <div className="g-head">
          <span className="g-num">2</span>
          <h2>Your avatar</h2>
          <span className="step-opt">set up once</span>
        </div>
        <TalkPrivacy />
        <div className="talk-part">
          <strong><InlineIcon name="talk" /> Your voice</strong>
          {setup.voice && !redoVoice ? (
            <div className="talk-ready">
              <span>✓ Ready</span>
              {setup.voice.sampleUrl && <audio src={setup.voice.sampleUrl} controls className="talk-audio" />}
              <button className="link-btn" onClick={() => setRedoVoice(true)}>
                Record again
              </button>
              <DeleteVoice onDeleted={() => onSetup({ ...latest.current, voice: undefined })} />
            </div>
          ) : (
            <VoiceSetup
              mode={mode}
              onCancel={setup.voice ? () => setRedoVoice(false) : undefined}
              onDone={(voice) => {
                setRedoVoice(false);
                onSetup({ ...latest.current, voice });
              }}
            />
          )}
        </div>
        <div className="talk-part">
          <strong><InlineIcon name="person" /> Your photo and looks</strong>
          {setup.photo && !redoPhoto ? (
            <>
              <div className="avatar-looks">
                {looks.map((l, i) => (
                  <figure key={l.url} className="avatar-look">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={l.url} alt={l.label} className="talk-photo" />
                    <figcaption className="small">{l.label}</figcaption>
                    {i === 0 ? (
                      <button className="link-btn small" onClick={() => setRedoPhoto(true)}>
                        Change photo
                      </button>
                    ) : (
                      <button className="link-btn small" onClick={() => onSetup({ ...setup, looks: (setup.looks ?? []).filter((x) => x.url !== l.url) })}>
                        Remove
                      </button>
                    )}
                  </figure>
                ))}
              </div>
              {makingLook ? (
                <LookMaker
                  mode={mode}
                  photo={setup.photo}
                  onCancel={() => setMakingLook(false)}
                  onDone={(look) => {
                    setMakingLook(false);
                    onSetup({ ...latest.current, looks: [...(latest.current.looks ?? []), look].slice(-MAX_LOOKS) });
                  }}
                />
              ) : (
                (setup.looks?.length ?? 0) < MAX_LOOKS && (
                  <button className="btn btn-light" onClick={() => setMakingLook(true)} disabled={mode === "locked"}>
                    ＋ New look <span className="muted small">(another place or outfit, up to {MAX_LOOKS})</span>
                  </button>
                )
              )}
            </>
          ) : (
            <PhotoSetup
              mode={mode}
              onDone={(photo) => {
                setRedoPhoto(false);
                // Looks were made from the old photo, so they go with it.
                onSetup({ ...latest.current, photo, looks: [] });
              }}
            />
          )}
        </div>
        {owner && (
          <div className="talk-part">
            <strong><InlineIcon name="talk" /> Your talking clip <span className="muted small">(for the truest mouth, owner test for now)</span></strong>
            {setup.clip && !filming ? (
              <div className="talk-ready">
                <span>✓ Ready</span>
                <video src={setup.clip.url} controls playsInline className="clip-thumb" />
                <button className="link-btn" onClick={() => setFilming(true)}>
                  Film again
                </button>
              </div>
            ) : filming || !setup.clip ? (
              filming ? (
                <ClipSetup
                  mode={mode}
                  onCancel={() => setFilming(false)}
                  onDone={(clip) => {
                    setFilming(false);
                    onSetup({ ...latest.current, clip });
                  }}
                />
              ) : (
                <button className="btn btn-light" onClick={() => setFilming(true)} disabled={mode === "locked"}>
                  Film my talking clip <span className="muted small">(20 to 30 seconds of you talking)</span>
                </button>
              )
            ) : null}
          </div>
        )}
        <p className="muted small g-hint">
          Only your own voice and face. Your avatar is kept with your account and only you can use it.{" "}
          {(setup.voice || setup.photo) && <DeleteAvatar onDeleted={() => onSetup({ quality })} />}
        </p>
      </section>

      <section className="g-step">
        <div className="g-head">
          <span className="g-num">3</span>
          <h2>What should you say?</h2>
        </div>
        <textarea
          id="talk-text"
          className="prompt"
          rows={4}
          maxLength={MAX_TALK_CHARS}
          placeholder="e.g. Hi, I'm Sam from Glow Candles. Our new winter range is here: three cosy scents, hand-poured in small batches. Order by Friday for free delivery."
          value={text}
          onChange={(e) => onText(e.target.value)}
        />
        <div className="talk-meta">
          <label className="sub-label" htmlFor="talk-lang">
            Language
          </label>
          <select id="talk-lang" className="text-input" value={language} onChange={(e) => onLanguage(e.target.value)}>
            {AD_LANGUAGES.map((l) => (
              <option key={l}>{l}</option>
            ))}
          </select>
          {text.trim() && (
            <span className={tooLong ? "notice warn small-notice" : "muted small"}>
              {tooLong
                ? `That's about ${secs} seconds. Please keep it under ${MAX_TALK_SECONDS}.`
                : `About ${secs} seconds of talking${scenes.length > 1 ? `, in ${scenes.length} scenes` : ""}.`}
            </span>
          )}
        </div>
        {!script.ok && <p className="notice warn small-notice">{script.reason}</p>}
        {ready && scenes.length > 1 && !tooLong && (
          <ol className="avatar-scenes">
            {scenes.map((sc, i) => (
              <li key={i} className="avatar-scene">
                <p className="small">{sc}</p>
                <div className="avatar-scene-looks">
                  {looks.map((l) => (
                    <button key={l.url} className={sceneLooks[i] === l.url ? "avatar-pick active" : "avatar-pick"} onClick={() => pick(i, l.url)} title={l.label}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={l.url} alt={l.label} />
                    </button>
                  ))}
                </div>
              </li>
            ))}
          </ol>
        )}
        <SayAsBox list={setup.sayAs ?? []} onChange={(sayAs) => onSetup({ ...latest.current, sayAs })} />
        <p className="muted small g-hint">
          Write it in the language you pick. Your voice speaks it, even if you recorded in English. Longer scripts are split into scenes at sentence ends; pick a look
          for each.
        </p>
      </section>

      <section className="g-step g-go">
        <div className="g-head">
          <span className="g-num">4</span>
          <h2>Generate</h2>
        </div>
        <div className="chip-row avatar-quality">
          {(Object.keys(AVATAR_ENGINES) as AvatarQuality[]).map((q) => (
            <button key={q} className={quality === q ? "chip active" : "chip"} onClick={() => onSetup({ ...setup, quality: q })} title={AVATAR_ENGINES[q].plain}>
              {AVATAR_ENGINES[q].label}
            </button>
          ))}
          <span className="muted small">{AVATAR_ENGINES[quality].plain}</span>
        </div>
        <button
          className="generate"
          onClick={() => onGenerate(sceneLooks)}
          disabled={mode === "locked" || !ready || !text.trim() || tooLong || !script.ok}
        >
          <span>{ready ? "Make my avatar video" : !setup.voice ? "Copy your voice first (step 2)" : "Add your photo first (step 2)"}</span>
          <span className="generate-cost">{mode === "demo" ? "Free" : `est. ${formatCredits(cost)}`}</span>
        </button>
        {waitReason && <p className="muted small avatar-wait">{waitReason}</p>}
        {error && <p className="error">{error}</p>}
        <p className="muted small">
          After you press it, a card with the toaster shows up on this page. It reads your words in your voice first, then makes your photo say them, scene by scene.
          It can take several minutes, so you can leave the page open and come back. If it fails, it uses no credits. {AI_LABEL_NOTE}
        </p>
        {owner && onEngineTest && (
          <div className="avatar-engine-test">
            <button className="btn btn-light" onClick={() => onEngineTest()} disabled={mode === "locked" || !ready || !text.trim() || tooLong || !script.ok || secs > 20}>
              Owner test: make it with all 5 engines · est. {formatCredits(ENGINE_TEST_ORDER.reduce((sum, k) => sum + avatarCost([text || "a few words"], k, language), 0))}
            </button>
            {secs > 20 && <p className="muted small avatar-wait">This test needs a shorter script: up to 20 seconds of talking (yours is about {secs} seconds). Cut it to one or two sentences.</p>}
            <p className="muted small">
              Only you see this. It makes 5 separate videos, one per engine, so you can compare them side by side. Your words are read once in your voice, then your photo says them through {ENGINE_TEST_ORDER.map((k) => engineFor(k).label).join(", ")}.
              Keep it to one short line (up to 20 seconds).
            </p>
            {setup.clip && (
              <>
                <button className="btn btn-light" onClick={() => onEngineTest(true)} disabled={mode === "locked" || !setup.voice || !text.trim() || tooLong || !script.ok || secs > 20}>
                  Owner test: lip-sync over my clip with 3 engines · est. {formatCredits(CLIP_TEST_ORDER.reduce((sum, k) => sum + avatarCost([text || "a few words"], k, language), 0))}
                </button>
                <p className="muted small">
                  Your words in your voice, put on your own talking clip by {CLIP_TEST_ORDER.map((k) => engineFor(k).label).join(", ")}. Only your mouth is changed.
                </p>
              </>
            )}
          </div>
        )}
      </section>
    </>
  );
}

/** Names said right: the user writes how a name sounds, used only while speaking. */
function SayAsBox({ list, onChange }: { list: SayAs[]; onChange: (l: SayAs[]) => void }) {
  const [rows, setRows] = useState<SayAs[]>(() => (list.length ? list : [{ word: "", say: "" }]));
  const set = (next: SayAs[]) => {
    setRows(next);
    onChange(cleanSayAs(next));
  };
  return (
    <details className="fold say-as" open={list.length > 0}>
      <summary>
        <span className="fold-text">
          <strong>Say my name right</strong>
          <span className="muted small">Your name or business name coming out wrong? Write how it sounds, once.</span>
        </span>
        <span className="fold-cta" aria-hidden />
      </summary>
      <div className="fold-body">
        <p className="muted small">
          Type the word as it&apos;s written, then write it the way it sounds, for example <strong>Magnano</strong> → <strong>Man-yah-no</strong>. Your video
          says it that way every time. Your script stays as you typed it.
        </p>
        {rows.map((r, i) => (
          <div key={i} className="say-as-row">
            <input
              className="text-input"
              placeholder="Written (e.g. Magnano)"
              maxLength={40}
              value={r.word}
              onChange={(e) => set(rows.map((x, j) => (j === i ? { ...x, word: e.target.value } : x)))}
            />
            <span aria-hidden>→</span>
            <input
              className="text-input"
              placeholder="Sounds like (e.g. Man-yah-no)"
              maxLength={60}
              value={r.say}
              onChange={(e) => set(rows.map((x, j) => (j === i ? { ...x, say: e.target.value } : x)))}
            />
            <button className="link-btn small" onClick={() => set(rows.length > 1 ? rows.filter((_, j) => j !== i) : [{ word: "", say: "" }])}>
              Remove
            </button>
          </div>
        ))}
        {rows.length < MAX_SAY_AS && (
          <button className="link-btn small" onClick={() => setRows([...rows, { word: "", say: "" }])}>
            ＋ Another word
          </button>
        )}
      </div>
    </details>
  );
}

/** Deletes the whole avatar: the voice copy (for good, from the account), the photo and every look. */
function DeleteAvatar({ onDeleted }: { onDeleted: () => void }) {
  const account = useAccount();
  const [ask, setAsk] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!ask)
    return (
      <button className="link-btn" onClick={() => setAsk(true)}>
        Delete my avatar
      </button>
    );
  return (
    <span className="talk-delete">
      Delete your voice copy, photo and looks for good?{" "}
      <button
        className="link-btn"
        onClick={async () => {
          if (account) {
            const r = await fetch("/api/me/voice", { method: "DELETE" }).catch(() => null);
            if (!r?.ok) return setError("Couldn't delete it. Please try again.");
            account.refresh();
          }
          setAsk(false);
          onDeleted();
        }}
      >
        Yes, delete everything
      </button>{" "}
      ·{" "}
      <button className="link-btn" onClick={() => setAsk(false)}>
        Keep it
      </button>
      {error && <span className="form-error"> {error}</span>}
    </span>
  );
}

/** Deletes the voice copy: from the account (so it can never be used again) when signed in, and from this browser. */
function DeleteVoice({ onDeleted }: { onDeleted: () => void }) {
  const account = useAccount();
  const [ask, setAsk] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!ask)
    return (
      <button className="link-btn" onClick={() => setAsk(true)}>
        Delete my voice copy
      </button>
    );
  return (
    <span className="talk-delete">
      Delete your voice copy for good?{" "}
      <button
        className="link-btn"
        onClick={async () => {
          if (account) {
            const r = await fetch("/api/me/voice", { method: "DELETE" }).catch(() => null);
            if (!r?.ok) return setError("Couldn't delete it. Please try again.");
            account.refresh();
          }
          setAsk(false);
          onDeleted();
        }}
      >
        Yes, delete it
      </button>{" "}
      ·{" "}
      <button className="link-btn" onClick={() => setAsk(false)}>
        Keep it
      </button>
      {error && <span className="form-error"> {error}</span>}
    </span>
  );
}

/** Said before anyone records: how the voice and photo are used, kept and deleted. Matches the privacy page. */
function TalkPrivacy() {
  return (
    <div className="talk-privacy">
      <strong><InlineIcon name="shield" /> Before you record</strong>
      <ul className="small">
        <li><strong>Used for:</strong> your own talking videos, and nothing else. We never use your voice copy to train AI.</li>
        <li><strong>Sent to:</strong> the AI services that check your consent, copy your voice and make your video.</li>
        <li><strong>Kept:</strong> with your account and in this browser. Only your account can use your voice copy.</li>
        <li><strong>Deleted:</strong> press Delete my voice copy here or on your account page, any time. You can change your photo here.</li>
      </ul>
      <a className="small" href="/privacy" target="_blank" rel="noreferrer">
        Read the privacy page
      </a>
    </div>
  );
}
