"use client";

import { useEffect, useRef, useState } from "react";
import type { AppMode } from "@/lib/config";
import type { BrandInfo } from "@/lib/brand";
import { AD_LANGUAGES } from "@/lib/adplan";
import { formatRange } from "@/lib/script";
import {
  CLIP_LENGTHS,
  CLIP_SIZE,
  clipMinutes,
  clipPostText,
  clipsCost,
  findCost,
  MAX_LONG_BYTES,
  MAX_LONG_SECONDS,
  MIN_LONG_SECONDS,
  momentCount,
  picksWithRules,
  segmentsFrom,
  timeLabel,
  wordsFrom,
  type ClipFit,
  type ClipLength,
  type Moment,
  type Segment,
} from "@/lib/clips";
import { CAPTIONS_MODEL, RESIZE_VIDEO_MODEL, TRANSCRIBE_MODEL, TRIM_MODEL } from "@/lib/models";
import { post, waitFor } from "./storyRunner";
import { mediaSeconds } from "./scriptRunner";
import PostPack from "./PostPack";

// "Clip my video" in the studio's menu: the person's own long video becomes
// short tall clips of its best moments, captions burned in (lib/clips.ts).
// Everything is kept in this browser, so a closed page shows the clips again.

export const CLIPS_NAME = "Clip My Video";
const KEY = "toastyfly.clips.v1";
const VIDEO_TYPES = ["video/mp4", "video/quicktime", "video/webm"];

type ClipState = { status: "making" | "done" | "failed" | "stopped"; step?: string; url?: string; error?: string };
type Job = {
  name: string;
  sourceUrl: string;
  seconds: number;
  length: ClipLength;
  fit: ClipFit;
  captions: boolean;
  language: string;
  moments: Moment[];
  picked: string[];
  clips: Record<string, ClipState>;
  by?: "ai" | "rules";
};

export type MadeClip = { url: string; title: string; seconds: number };

function load(): Job | null {
  try {
    const j = JSON.parse(localStorage.getItem(KEY) ?? "null") as Job | null;
    if (!j || !j.sourceUrl || !Array.isArray(j.moments) || j.sourceUrl.startsWith("blob:")) return null;
    // A clip that was being made when the page closed can be made again.
    for (const id of Object.keys(j.clips ?? {})) if (j.clips[id].status === "making") j.clips[id] = { status: "stopped" };
    return j;
  } catch {
    return null;
  }
}

/** Sends the file straight to storage with a progress bar (our server only hands out the upload address). */
async function uploadLong(file: File, onProgress: (p: number) => void): Promise<{ url: string; demo: boolean }> {
  const res = await fetch("/api/upload", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind: "long", type: file.type, size: file.size }) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "We couldn't upload that video.");
  if (data.demo) return { url: URL.createObjectURL(file), demo: true };
  await new Promise<void>((ok, fail) => {
    const x = new XMLHttpRequest();
    x.open("PUT", data.uploadUrl);
    x.setRequestHeader("Content-Type", file.type);
    x.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    x.onload = () => (x.status >= 200 && x.status < 300 ? ok() : fail(new Error("The upload didn't finish. Please try again.")));
    x.onerror = () => fail(new Error("The upload didn't finish. Please check your connection and try again."));
    x.send(file);
  });
  return { url: String(data.fileUrl), demo: false };
}

/** Joining and cutting cost almost nothing and a failed one is free, so they get two more tries. */
async function tool(body: Record<string, unknown>, model: string): Promise<string> {
  for (let t = 1; ; t++) {
    try {
      const res = await post("/api/tool", body);
      if (res.status === "COMPLETED") return res.url ?? "";
      return await waitFor(res.modelId ?? model, res);
    } catch (e) {
      if (t >= 3 || (e instanceof Error && /credits/i.test(e.message))) throw e;
      await new Promise((r) => setTimeout(r, t * 8000));
    }
  }
}

/** Listens to the whole video: every word with its time. */
async function listen(url: string, seconds: number, language: string): Promise<Segment[]> {
  const res = await post("/api/tool", { tool: "transcribe", audioUrl: url, seconds, language });
  if (!res.requestId) return [];
  const started = Date.now();
  while (Date.now() - started < 30 * 60 * 1000) {
    await new Promise((r) => setTimeout(r, 5000));
    const r = await fetch(`/api/status?modelId=${encodeURIComponent(TRANSCRIBE_MODEL.id)}&requestId=${encodeURIComponent(res.requestId)}`);
    const data = (await r.json().catch(() => ({}))) as { status?: string; chunks?: unknown; error?: string };
    if (data.status === "COMPLETED") return segmentsFrom(wordsFrom(data.chunks));
    if (data.status === "FAILED" || !r.ok) throw new Error(data.error ?? "We couldn't hear your video. Please try again.");
  }
  throw new Error("Listening to your video took too long. Please try again.");
}

/** Demo mode has no AI: sample moments spread through the video so the page can be tried. */
function demoSegments(seconds: number): Segment[] {
  const lines = ["Here's the one mistake almost everyone makes.", "Nobody tells you this when you start.", "So what actually works?", "The secret is simpler than you think.", "I learned this the hard way.", "Let me show you exactly how."];
  const out: Segment[] = [];
  for (let t = 0, i = 0; t + 6 < seconds; t += 6, i++) out.push({ start: t, end: t + 5.6, text: lines[i % lines.length] });
  return out;
}

export default function ClipMyVideo({
  mode,
  brand,
  language,
  onSaved,
}: {
  mode: AppMode;
  brand?: BrandInfo;
  language: string;
  onSaved: (clip: MadeClip) => void;
}) {
  const [job, setJob] = useState<Job | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [fileSecs, setFileSecs] = useState(0);
  const [length, setLength] = useState<ClipLength>("medium");
  const [fit, setFit] = useState<ClipFit>("fill");
  const [captions, setCaptions] = useState(true);
  const [lang, setLang] = useState(language);
  const [busy, setBusy] = useState("");
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const [openPack, setOpenPack] = useState("");
  const [copied, setCopied] = useState("");
  const [sure, setSure] = useState(false);
  const [pos, setPos] = useState(0); // where the main video is, for our own scrub bar
  const [preview, setPreview] = useState(""); // the picked file, playable here before it's uploaded
  const fileRef = useRef<HTMLInputElement>(null);
  const player = useRef<HTMLVideoElement>(null);
  const stopAt = useRef(0);
  const jobRef = useRef<Job | null>(null);

  useEffect(() => {
    const j = load();
    if (j) {
      jobRef.current = j;
      setJob(j);
    }
  }, []);

  function save(next: Job | null) {
    jobRef.current = next;
    setJob(next);
    try {
      if (next && !next.sourceUrl.startsWith("blob:")) localStorage.setItem(KEY, JSON.stringify(next));
      else localStorage.removeItem(KEY);
    } catch {
      // storage full: the clips just won't be remembered
    }
  }
  const patch = (fn: (j: Job) => Job) => jobRef.current && save(fn(jobRef.current));
  const setClip = (id: string, c: ClipState) => patch((j) => ({ ...j, clips: { ...j.clips, [id]: c } }));

  async function onFile(f: File | undefined) {
    if (fileRef.current) fileRef.current.value = "";
    if (!f) return;
    setError("");
    if (!VIDEO_TYPES.includes(f.type)) return setError("Please use an MP4, MOV or WebM video.");
    if (f.size > MAX_LONG_BYTES) return setError("That video is over 2 GB. Please export it at 1080p or 720p and try again.");
    const local = URL.createObjectURL(f);
    const secs = (await mediaSeconds(local, "video")) ?? 0;
    const fail = (msg: string) => (URL.revokeObjectURL(local), setError(msg));
    if (secs && secs < MIN_LONG_SECONDS) return fail("That video is under a minute. Clip My Video is for longer videos, like a podcast, vlog or talk.");
    if (secs > MAX_LONG_SECONDS) return fail("That video is over 90 minutes. Please cut it into parts first.");
    if (preview) URL.revokeObjectURL(preview);
    setPreview(local);
    setFile(f);
    setFileSecs(secs);
  }

  async function find() {
    if (!file) return;
    setError("");
    setProgress(0);
    try {
      setBusy("Uploading your video…");
      const up = await uploadLong(file, setProgress);
      const seconds = fileSecs || 600;
      let segs: Segment[];
      if (up.demo || mode === "demo") segs = demoSegments(seconds);
      else {
        // The listener takes MP4 and WebM; a MOV is copied to MP4 first (about a tenth of a cent).
        let heard = up.url;
        if (file.type === "video/quicktime") {
          setBusy("Getting your video ready…");
          heard = await tool({ tool: "script-trim", url: up.url, at: 0, seconds }, TRIM_MODEL.id);
        }
        setBusy(`Listening to your video… (about ${Math.max(1, Math.round(seconds / 600))} min)`);
        segs = await listen(heard, seconds, lang);
      }
      if (segs.length < 2) throw new Error("We couldn't hear enough talking in this video to pick moments. Clip My Video works best with people talking, like a podcast, vlog or talk.");
      setBusy("Finding the best moments…");
      let moments: Moment[];
      let by: "ai" | "rules" = "rules";
      if (up.demo || mode === "demo") moments = picksWithRules(segs, length, momentCount(seconds));
      else {
        const res = await fetch("/api/clips", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ segments: segs, length, seconds, brand }) });
        const data = (await res.json().catch(() => ({}))) as { moments?: Moment[]; by?: "ai" | "rules"; error?: string };
        if (!res.ok || !data.moments) throw new Error(data.error ?? "We couldn't pick moments. Please try again.");
        moments = data.moments;
        by = data.by ?? "rules";
      }
      if (!moments.length) throw new Error(`We couldn't find whole moments of that length. Try ${length === "long" ? "Medium" : "Short"} clips.`);
      const best = [...moments].sort((a, b) => b.score - a.score).slice(0, 3).map((m) => m.id);
      save({ name: file.name, sourceUrl: up.url, seconds, length, fit, captions, language: lang, moments, picked: best, clips: {}, by });
      setFile(null);
      if (preview) URL.revokeObjectURL(preview);
      setPreview("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy("");
    }
  }

  function watch(m: Moment) {
    const v = player.current;
    if (!v) return;
    stopAt.current = m.end;
    v.currentTime = m.start;
    v.play().catch(() => {});
    v.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  async function makeOne(m: Moment, j: Job) {
    const secs = Math.round((m.end - m.start) * 100) / 100;
    try {
      setClip(m.id, { status: "making", step: "Cutting out the moment" });
      let url = await tool({ tool: "script-trim", url: j.sourceUrl, at: m.start, seconds: secs }, TRIM_MODEL.id);
      setClip(m.id, { status: "making", step: "Making it tall for phones" });
      url = await tool({ tool: "resize-video", url, width: CLIP_SIZE.w, height: CLIP_SIZE.h, seconds: secs, position: j.fit === "whole" ? "whole" : undefined }, RESIZE_VIDEO_MODEL.id);
      if (j.captions) {
        setClip(m.id, { status: "making", step: "Adding captions" });
        url = await tool({ tool: "captions", videoUrl: url, seconds: secs, position: "tall", language: j.language }, CAPTIONS_MODEL.id);
      }
      setClip(m.id, { status: "done", url });
      onSaved({ url, title: m.title, seconds: secs });
    } catch (e) {
      setClip(m.id, { status: "failed", error: e instanceof Error ? e.message : "Something went wrong." });
    }
  }

  async function make(ids: string[]) {
    const j = jobRef.current;
    if (!j) return;
    const list = j.moments.filter((m) => ids.includes(m.id));
    // Two at a time.
    let next = 0;
    const worker = async () => {
      while (next < list.length) await makeOne(list[next++], j);
    };
    await Promise.all([worker(), worker()]);
  }

  const demo = mode === "demo";
  const price = (r: [number, number]) => (demo ? `Free in demo · live est. ${formatRange(r)}` : `est. ${formatRange(r)}`);

  // ---------- step 1: pick the video ----------
  if (!job) {
    return (
      <div className="guided clips-set" aria-label={CLIPS_NAME}>
        <div className="guided-head">
          <span className="film-badge">✂️ {CLIPS_NAME}</span>
          <h1>
            One long video, <em>lots of short clips</em>
          </h1>
          <p className="muted">Drop in a podcast, vlog, talk or webinar. We find the best moments, make each one tall for TikTok, Reels and Shorts, and add captions. You watch every moment and see the price before anything is made.</p>
        </div>

        <section className="g-step">
          <div className="g-head">
            <span className="g-num">1</span>
            <h2>Your video</h2>
            <span className="step-opt">{file ? `${file.name} · ${timeLabel(fileSecs)}` : "1 to 90 minutes"}</span>
          </div>
          <input ref={fileRef} type="file" accept={VIDEO_TYPES.join(",")} hidden onChange={(e) => onFile(e.target.files?.[0])} />
          <button className="btn btn-light" onClick={() => fileRef.current?.click()} disabled={!!busy || mode === "locked"}>
            {file ? "Pick a different video" : "⬆️ Upload your video"}
          </button>
          {file && preview && (
            <div className="clips-check">
              <video src={preview} controls playsInline preload="metadata" />
              <p className="muted small">Check it&apos;s the right video: play it or drag along the bar. Nothing is uploaded until you press Find the best moments.</p>
            </div>
          )}
          <p className="muted small g-hint">MP4, MOV or WebM, up to 2 GB. Uploading is free. Only use videos you own or have the right to use.</p>
        </section>

        <section className="g-step">
          <div className="g-head">
            <span className="g-num">2</span>
            <h2>Your clips</h2>
          </div>
          <div className="sub-label">Clip length</div>
          <div className="pills">
            {(Object.keys(CLIP_LENGTHS) as ClipLength[]).map((l) => (
              <button key={l} className={length === l ? "pill active" : "pill"} onClick={() => setLength(l)}>
                {CLIP_LENGTHS[l].label}
              </button>
            ))}
          </div>
          <div className="sub-label">Fit on a tall phone screen</div>
          <div className="pills">
            <button className={fit === "fill" ? "pill active" : "pill"} onClick={() => setFit("fill")}>
              Fill the screen (sides are cut)
            </button>
            <button className={fit === "whole" ? "pill active" : "pill"} onClick={() => setFit("whole")}>
              Show the whole picture (bars above and below)
            </button>
          </div>
          <p className="muted small g-hint">Fill the screen suits one person in the middle. Pick the whole picture for two people side by side, or slides.</p>
          <div className="sub-label">Captions</div>
          <div className="pills">
            <button className={captions ? "pill active" : "pill"} onClick={() => setCaptions(true)}>
              Add captions
            </button>
            <button className={!captions ? "pill active" : "pill"} onClick={() => setCaptions(false)}>
              No captions
            </button>
            <select className="text-input small clips-lang" value={lang} onChange={(e) => setLang(e.target.value)} aria-label="Language spoken in the video">
              {AD_LANGUAGES.map((l) => (
                <option key={l} value={l}>
                  Spoken in {l}
                </option>
              ))}
            </select>
          </div>
        </section>

        <div className="generate-bar">
          <button className="generate" onClick={find} disabled={!file || !!busy || mode === "locked"}>
            <span className="generate-label">{busy || "🔎 Find the best moments"}</span>
            <span className="generate-cost">{file ? `${price(findCost(fileSecs || 600))}` : "Upload a video first"}</span>
          </button>
        </div>
        {busy.startsWith("Uploading") && (
          <div className="progress clips-progress">
            <div className="progress-fill" style={{ width: `${Math.round(progress * 100)}%` }} />
          </div>
        )}
        {file && !busy && <p className="muted small">This listens to the whole video and picks about {momentCount(fileSecs || 600)} moments. Making the clips is priced next, once you&apos;ve picked them.</p>}
        {error && <p className="notice warn">{error}</p>}
      </div>
    );
  }

  // ---------- step 2: the moments, then the clips ----------
  const picked = job.moments.filter((m) => job.picked.includes(m.id));
  const toMake = picked.filter((m) => job.clips[m.id]?.status !== "done" && job.clips[m.id]?.status !== "making");
  const making = Object.values(job.clips).some((c) => c.status === "making");
  const toggle = (id: string) => patch((j) => ({ ...j, picked: j.picked.includes(id) ? j.picked.filter((x) => x !== id) : [...j.picked, id] }));

  async function copy(m: Moment) {
    try {
      await navigator.clipboard.writeText(clipPostText(m));
      setCopied(m.id);
      setTimeout(() => setCopied(""), 2000);
    } catch {
      // the words are on the card to copy by hand
    }
  }

  return (
    <div className="guided clips-set" aria-label={CLIPS_NAME}>
      <div className="guided-head">
        <span className="film-badge">✂️ {CLIPS_NAME}</span>
        <h1>
          The best moments, <em>ready to clip</em>
        </h1>
        <p className="muted">
          We found {job.moments.length} moments in {job.name} ({timeLabel(job.seconds)}). Press ▶ to watch one, tick the ones you want, then make them.
          {demo ? " Demo mode: these are sample moments, and the clips are the video as it is." : job.by === "rules" && " Our AI picker was busy, so these were picked by talking pace and strong opening lines."}
        </p>
      </div>

      <div className="clips-layout">
        <div className="clips-player">
          <div className={job.fit === "whole" ? "clips-frame whole" : "clips-frame"}>
            <video
              ref={player}
              src={job.sourceUrl}
              controls
              playsInline
              preload="metadata"
              onTimeUpdate={(e) => {
                setPos(e.currentTarget.currentTime);
                if (stopAt.current && e.currentTarget.currentTime >= stopAt.current) {
                  e.currentTarget.pause();
                  stopAt.current = 0;
                }
              }}
            />
          </div>
          <div className="clips-scrub">
            <div className="clips-scrub-track">
              {job.moments.map((m) => (
                <button
                  key={m.id}
                  className={job.picked.includes(m.id) ? "clips-mark on" : "clips-mark"}
                  style={{ left: `${(m.start / job.seconds) * 100}%`, width: `${Math.max(1, ((m.end - m.start) / job.seconds) * 100)}%` }}
                  title={`${m.title} (${timeLabel(m.start)})`}
                  aria-label={`Watch: ${m.title}`}
                  onClick={() => watch(m)}
                />
              ))}
              <input
                type="range"
                min={0}
                max={job.seconds}
                step={0.5}
                value={Math.min(pos, job.seconds)}
                aria-label="Move through your video"
                onChange={(e) => {
                  const t = Number(e.target.value);
                  stopAt.current = 0;
                  setPos(t);
                  if (player.current) player.current.currentTime = t;
                }}
              />
            </div>
            <div className="clips-scrub-times muted small">
              <span>{timeLabel(pos)}</span>
              <span>{timeLabel(job.seconds)}</span>
            </div>
          </div>
          <p className="muted small">Drag the bar to move through your video. The coloured marks are the moments we found. This is how the clip sits on a phone. {job.fit === "whole" ? "The whole picture shows, with bars above and below." : "The middle fills the screen and the sides are cut."}</p>
          <div className="pills">
            <button className={job.fit === "fill" ? "pill active" : "pill"} onClick={() => patch((j) => ({ ...j, fit: "fill" }))} disabled={making}>
              Fill the screen
            </button>
            <button className={job.fit === "whole" ? "pill active" : "pill"} onClick={() => patch((j) => ({ ...j, fit: "whole" }))} disabled={making}>
              Whole picture
            </button>
            <button className={job.captions ? "pill active" : "pill"} onClick={() => patch((j) => ({ ...j, captions: !j.captions }))} disabled={making}>
              {job.captions ? "✓ Captions" : "No captions"}
            </button>
          </div>
        </div>

        <div className="clips-list">
          {job.moments.map((m) => {
            const c = job.clips[m.id];
            const on = job.picked.includes(m.id);
            return (
              <div key={m.id} className={on ? "clip-card on" : "clip-card"}>
                <div className="clip-top">
                  <label className="clip-pick">
                    <input type="checkbox" checked={on} onChange={() => toggle(m.id)} disabled={c?.status === "making"} />
                    <strong>{m.title}</strong>
                  </label>
                  <span className="muted small">
                    {timeLabel(m.start)}–{timeLabel(m.end)} · {Math.round(m.end - m.start)}s{m.score >= 8 ? " · ⭐ top pick" : ""}
                  </span>
                </div>
                {m.why && <p className="muted small clip-why">{m.why}</p>}
                <p className="clip-quote">“{m.text.length > 220 ? `${m.text.slice(0, 220)}…` : m.text}”</p>
                <div className="clip-actions">
                  <button className="btn btn-small" onClick={() => watch(m)}>
                    ▶ Watch this moment
                  </button>
                  {c?.status === "making" && (
                    <span className="muted small">
                      <span className="spinner tiny" /> {c.step}…
                    </span>
                  )}
                  {(c?.status === "failed" || c?.status === "stopped") && (
                    <>
                      <span className="error small">{c.status === "stopped" ? "This clip stopped when the page closed." : `${c.error} It didn't use your credits.`}</span>
                      <button className="btn btn-small" onClick={() => make([m.id])}>
                        Try again
                      </button>
                    </>
                  )}
                </div>
                {c?.status === "done" && c.url && (
                  <div className="clip-done">
                    <video src={c.url} controls playsInline preload="metadata" />
                    <div className="clip-done-side">
                      <a className="btn btn-small" href={c.url} download target="_blank" rel="noreferrer">
                        ⬇️ Download
                      </a>
                      <button className="btn btn-small" onClick={() => copy(m)}>
                        {copied === m.id ? "Copied ✓" : "📋 Copy post words"}
                      </button>
                      <button className="btn btn-small" onClick={() => setOpenPack(openPack === m.id ? "" : m.id)}>
                        📣 Post everywhere
                      </button>
                      <p className="muted small clip-words">{clipPostText(m)}</p>
                    </div>
                  </div>
                )}
                {c?.status === "done" && c.url && openPack === m.id && (
                  <PostPack item={{ id: `clip-${m.id}-${job.sourceUrl.slice(-12)}`, kind: "video", url: c.url, prompt: `${m.title}. ${m.caption}`, hasAudio: true, voiced: false }} mode={mode} startOpen />
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div className="generate-bar">
        <button className="generate" onClick={() => make(toMake.map((m) => m.id))} disabled={!toMake.length || mode === "locked"}>
          <span className="generate-label">{making ? "Making your clips…" : toMake.length ? `✂️ Make ${toMake.length} clip${toMake.length === 1 ? "" : "s"}` : picked.length ? "✓ Your clips are made" : "Tick the moments you want"}</span>
          <span className="generate-cost">{toMake.length ? `${price(clipsCost(toMake, job.captions))} total · about ${clipMinutes(toMake.length)} min` : ""}</span>
        </button>
      </div>
      <p className="muted small">Finished clips also go to your Gallery. Failed steps never use your credits.</p>
      {sure ? (
        <p className="muted small">
          Start over with a different video? Your finished clips stay in your Gallery.{" "}
          <button className="link-btn" onClick={() => (setSure(false), save(null))}>
            Yes, start over
          </button>{" "}
          <button className="link-btn" onClick={() => setSure(false)}>
            Keep these
          </button>
        </p>
      ) : (
        <button className="link-btn" onClick={() => setSure(true)} disabled={making}>
          Clip a different video
        </button>
      )}
      {error && <p className="notice warn">{error}</p>}
    </div>
  );
}

