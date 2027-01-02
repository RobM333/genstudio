"use client";

import { useEffect, useRef, useState } from "react";
import type { AppMode } from "@/lib/config";
import type { BrandInfo } from "@/lib/brand";
import type { AspectRatio } from "@/lib/models";
import { AD_LANGUAGES } from "@/lib/adplan";
import { formatCreditRange } from "@/lib/pricing";
import {
  CLIP_FORMATS,
  CLIP_LENGTHS,
  chooseFit,
  LOOK_FRAMES,
  needsLook,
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
  type ClipFormat,
  type ClipLength,
  type ViewBox,
  type Moment,
  type Segment,
  type Word,
} from "@/lib/clips";
import { CAPTIONS_MODEL, RESIZE_VIDEO_MODEL, TRANSCRIBE_MODEL, TRIM_MODEL } from "@/lib/models";
import { post, waitFor } from "./storyRunner";
import { mediaSeconds } from "./scriptRunner";
import { GlassIcon, InlineIcon, IconText } from "./GlassIcon";
import PostPack from "./PostPack";

// "Clip my video" in the studio's menu: the person's own long video becomes
// short tall clips of its best moments, captions burned in (lib/clips.ts).
// Everything is kept in this browser, so a closed page shows the clips again.

export const CLIPS_NAME = "Clip My Video";
const KEY = "toastyfly.clips.v1";
const VIDEO_TYPES = ["video/mp4", "video/quicktime", "video/webm"];

// parts: what each finished step made, so a clip that stopped (page closed, or a failure) carries on from there and nothing is paid twice.
type ClipState = { status: "making" | "done" | "failed" | "stopped"; step?: string; url?: string; error?: string; n?: number; total?: number; parts?: { cut?: string; sized?: string } };

/** About how long one step of one clip takes, in seconds (from the first real tests). */
const STEP_SECONDS = 40;
type Job = {
  name: string;
  sourceUrl: string;
  seconds: number;
  length: ClipLength;
  fit: ClipFit;
  format?: ClipFormat; // older saved jobs were all tall
  srcW?: number;
  srcH?: number;
  decided?: "fill" | "whole"; // auto fit, decided once so every clip in the batch matches
  captions: boolean;
  language: string;
  moments: Moment[];
  picked: string[];
  clips: Record<string, ClipState>;
  by?: "ai" | "rules";
};

export type MadeClip = { url: string; title: string; seconds: number; ratio?: AspectRatio };

function load(): Job | null {
  try {
    const j = JSON.parse(localStorage.getItem(KEY) ?? "null") as Job | null;
    if (!j || !j.sourceUrl || !Array.isArray(j.moments) || j.sourceUrl.startsWith("blob:")) return null;
    // A clip that was being made when the page closed can be made again.
    for (const id of Object.keys(j.clips ?? {})) if (j.clips[id].status === "making") j.clips[id] = { status: "stopped", parts: j.clips[id].parts };
    return j;
  } catch {
    return null;
  }
}

/** Sends the file straight to storage with a progress bar (our server only hands out the upload address). */
export async function uploadLong(file: Blob, onProgress: (p: number) => void, kind: "long" | "clip" | "recording" | "picture" = "long"): Promise<{ url: string; demo: boolean }> {
  const res = await fetch("/api/upload", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind, type: file.type, size: file.size }) });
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
export async function tool(body: Record<string, unknown>, model: string): Promise<string> {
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

/** Listens to the whole video, as sentences. */
async function listen(url: string, seconds: number, language: string): Promise<Segment[]> {
  return segmentsFrom(await listenWords(url, seconds, language));
}

/** Every word with its time. */
export async function listenWords(url: string, seconds: number, language: string): Promise<Word[]> {
  const res = await post("/api/tool", { tool: "transcribe", audioUrl: url, seconds, language });
  if (!res.requestId) return [];
  const started = Date.now();
  while (Date.now() - started < 30 * 60 * 1000) {
    await new Promise((r) => setTimeout(r, 5000));
    const r = await fetch(`/api/status?modelId=${encodeURIComponent(TRANSCRIBE_MODEL.id)}&requestId=${encodeURIComponent(res.requestId)}`);
    const data = (await r.json().catch(() => ({}))) as { status?: string; chunks?: unknown; error?: string };
    if (data.status === "COMPLETED") return wordsFrom(data.chunks);
    if (data.status === "FAILED" || !r.ok) throw new Error(data.error ?? "We couldn't hear your video. Please try again.");
  }
  throw new Error("Listening to your video took too long. Please try again.");
}

/** A video's width and height, read by the browser (free). */
function videoSize(url: string): Promise<{ w: number; h: number }> {
  return new Promise((ok) => {
    const v = document.createElement("video");
    const t = setTimeout(() => ok({ w: 0, h: 0 }), 15000);
    v.preload = "metadata";
    v.onloadedmetadata = () => (clearTimeout(t), ok({ w: v.videoWidth, h: v.videoHeight }));
    v.onerror = () => (clearTimeout(t), ok({ w: 0, h: 0 }));
    v.src = url;
  });
}

/** One frame of the video as a small JPEG, grabbed in the browser (free). Null if the browser can't. */
export async function grabFrame(url: string, at: number): Promise<Blob | null> {
  try {
    const v = document.createElement("video");
    v.crossOrigin = "anonymous";
    v.muted = true;
    v.preload = "auto";
    v.src = url;
    await new Promise<void>((ok, fail) => {
      v.onloadeddata = () => ok();
      v.onerror = () => fail(new Error("load"));
      setTimeout(() => fail(new Error("load timeout")), 20000);
    });
    v.currentTime = at;
    await new Promise<void>((ok, fail) => {
      v.onseeked = () => ok();
      setTimeout(() => fail(new Error("seek timeout")), 20000);
    });
    const scale = Math.min(1, 960 / Math.max(v.videoWidth, v.videoHeight));
    const c = document.createElement("canvas");
    c.width = Math.round(v.videoWidth * scale);
    c.height = Math.round(v.videoHeight * scale);
    c.getContext("2d")!.drawImage(v, 0, 0, c.width, c.height);
    v.removeAttribute("src");
    return await new Promise((ok) => c.toBlob((b) => ok(b), "image/jpeg", 0.85));
  } catch {
    return null;
  }
}

/** Where the people are in one frame: uploads the frame (free) and takes the quick look (about a cent). */
export async function whoIsWhere(url: string, at: number): Promise<ViewBox | null> {
  const frame = await grabFrame(url, at);
  if (!frame) return null;
  try {
    const res = await fetch("/api/upload", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind: "picture", type: "image/jpeg", size: frame.size }) });
    const up = await res.json().catch(() => ({}));
    if (!res.ok || !up.uploadUrl) return null;
    const put = await fetch(up.uploadUrl, { method: "PUT", body: frame, headers: { "Content-Type": "image/jpeg" } });
    if (!put.ok) return null;
    const prompt = "One frame from a talking video (a podcast, vlog or interview). Everyone talking must stay in view: every person's whole head and face.";
    const r = await fetch("/api/postpack", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url: up.fileUrl, prompt, kind: "video", find: "people" }) });
    let data = (await r.json().catch(() => ({}))) as { status?: string; requestId?: string; look?: { box: ViewBox } | null; unread?: string };
    const started = Date.now();
    while (data.status !== "COMPLETED" && data.requestId && Date.now() - started < 90000) {
      await new Promise((ok) => setTimeout(ok, 2500));
      const r2 = await fetch(`/api/postpack?requestId=${encodeURIComponent(data.requestId)}`);
      data = { ...(await r2.json().catch(() => ({}))), requestId: data.requestId };
      if (!r2.ok) return null;
    }
    // An answer we couldn't read counts as no look, so the whole picture is used (nobody gets cut off).
    return data.status === "COMPLETED" && data.look?.box && !data.unread ? data.look.box : null;
  } catch {
    return null;
  }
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
  const [fit, setFit] = useState<ClipFit>("auto");
  const [format, setFormat] = useState<ClipFormat>("tall");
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

  // Closing or refreshing the page pauses the work, so the browser asks first while anything is running.
  const running = !!busy || Object.values(job?.clips ?? {}).some((c) => c.status === "making");
  useEffect(() => {
    if (!running) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [running]);
  const [busySince, setBusySince] = useState(0);
  const [, tick] = useState(0);
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, [running]);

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
        setBusySince(Date.now());
        setBusy(`Listening to your video…`);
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
      const size = preview ? await videoSize(preview) : { w: 0, h: 0 };
      save({ name: file.name, sourceUrl: up.url, seconds, length, fit, format, srcW: size.w, srcH: size.h, captions, language: lang, moments, picked: best, clips: {}, by });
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
    const format = j.format ?? "tall";
    const size = CLIP_FORMATS[format];
    const whole = j.fit === "whole" || (j.fit === "auto" && j.decided === "whole");
    const total = 1 + (format !== "original" ? 1 : 0) + (j.captions ? 1 : 0);
    const parts = { ...(jobRef.current?.clips[m.id]?.parts ?? {}) };
    let n = 0;
    const step = (label: string) => setClip(m.id, { status: "making", step: label, n: n++, total, parts: { ...parts } });
    try {
      step("Cutting out the moment");
      let url = parts.cut ?? (await tool({ tool: "script-trim", url: j.sourceUrl, at: m.start, seconds: secs }, TRIM_MODEL.id));
      parts.cut = url;
      if (format !== "original") {
        step(`Making it ${size.hint}`);
        url = parts.sized ?? (await tool({ tool: "resize-video", url, width: size.w, height: size.h, seconds: secs, position: whole ? "whole" : undefined }, RESIZE_VIDEO_MODEL.id));
        parts.sized = url;
      }
      if (j.captions) {
        step("Adding captions");
        // Tall and 4:5 posts have app buttons over the bottom, so their captions sit just under the middle.
        const tallish = format === "tall" || format === "portrait" || (format === "original" && (j.srcH ?? 0) > (j.srcW ?? 0));
        url = await tool({ tool: "captions", videoUrl: url, seconds: secs, position: tallish ? "tall" : undefined, language: j.language }, CAPTIONS_MODEL.id);
      }
      setClip(m.id, { status: "done", url });
      onSaved({ url, title: m.title, seconds: secs });
    } catch (e) {
      setClip(m.id, { status: "failed", error: e instanceof Error ? e.message : "Something went wrong.", parts });
    }
  }

  async function make(ids: string[]) {
    const j = jobRef.current;
    if (!j) return;
    const list = j.moments.filter((m) => ids.includes(m.id));
    // Auto fit: look at a few of the moments first, once for the batch, so nobody is cut off and every clip matches.
    if (needsLook(j.fit, j.format ?? "tall", j.srcW ?? 0, j.srcH ?? 0) && !j.decided) {
      for (const m of list) setClip(m.id, { status: "making", step: "Checking who's in the picture" });
      const boxes = demo ? [{ x0: 0.1, y0: 0.15, x1: 0.9, y1: 0.85 }] : await Promise.all(list.slice(0, LOOK_FRAMES).map((m) => whoIsWhere(j.sourceUrl, (m.start + m.end) / 2)));
      const decided = chooseFit(j.srcW ?? 0, j.srcH ?? 0, j.format ?? "tall", boxes);
      patch((x) => ({ ...x, decided }));
    }
    const ready = jobRef.current ?? j;
    // Two at a time.
    let next = 0;
    const worker = async () => {
      while (next < list.length) await makeOne(list[next++], ready);
    };
    await Promise.all([worker(), worker()]);
  }

  const demo = mode === "demo";
  const price = (r: [number, number]) => (demo ? `Free in demo · live est. ${formatCreditRange(r)}` : `est. ${formatCreditRange(r)}`);

  // ---------- step 1: pick the video ----------
  if (!job) {
    return (
      <div className="guided clips-set" aria-label={CLIPS_NAME}>
        <div className="guided-head">
          <span className="film-badge"><InlineIcon name="clips" /> {CLIPS_NAME}</span>
          <h1>
            One long video, <em>lots of short clips</em>
          </h1>
          <p className="muted">Drop in a podcast, vlog, talk or webinar. We find the best moments, make each one the right shape for where you'll post it, and add captions. You watch every moment and see the price before anything is made.</p>
        </div>

        <section className="g-step">
          <div className="g-head">
            <span className="g-num">1</span>
            <h2>Your video</h2>
            <span className="step-opt">{file ? `${file.name} · ${timeLabel(fileSecs)}` : ""}</span>
          </div>
          <input ref={fileRef} type="file" accept={VIDEO_TYPES.join(",")} hidden onChange={(e) => onFile(e.target.files?.[0])} />
          <button className="btn btn-light" onClick={() => fileRef.current?.click()} disabled={!!busy || mode === "locked"}>
            <IconText text={file ? "Pick a different video" : "⬆️ Upload your video"} />
          </button>
          <p className="muted small clips-limits">MP4, MOV or WebM · up to 2 GB · 1 to 90 minutes long</p>
          {file && preview && (
            <div className="clips-check">
              <video src={preview} controls playsInline preload="metadata" />
              <p className="muted small">Check it&apos;s the right video: play it or drag along the bar. Nothing is uploaded until you press Find the best moments.</p>
            </div>
          )}
          <p className="muted small g-hint">Uploading is free. Only use videos you own or have the right to use.</p>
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
          <div className="sub-label">What are the clips for?</div>
          <div className="pills">
            {(Object.keys(CLIP_FORMATS) as ClipFormat[]).map((f) => (
              <button key={f} className={format === f ? "pill active" : "pill"} onClick={() => setFormat(f)}>
                {CLIP_FORMATS[f].label} · {CLIP_FORMATS[f].hint}
              </button>
            ))}
          </div>
          {format !== "original" && (
            <>
              <div className="sub-label">Fitting your video into that shape</div>
              <FitPills fit={fit} onFit={setFit} />
            </>
          )}
          <p className="muted small g-hint">Every clip comes out at the same shape. {FIT_HINT}</p>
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
            <span className="generate-label"><IconText text={busy || "🔎 Find the best moments"} /></span>
            <span className="generate-cost">{file ? `${price(findCost(fileSecs || 600))}` : "Upload a video first"}</span>
          </button>
        </div>
        {busy.startsWith("Uploading") && (
          <div className="progress clips-progress">
            <div className="progress-fill" style={{ width: `${Math.round(progress * 100)}%` }} />
          </div>
        )}
        {busy.startsWith("Listening") && busySince > 0 && (
          <div className="progress clips-progress">
            <div className="progress-fill" style={{ width: `${Math.min(95, Math.round(((Date.now() - busySince) / 1000 / listenSeconds(fileSecs || 600)) * 100))}%` }} />
          </div>
        )}
        {busy && <KeepOpen what="Finding the moments" left={busy.startsWith("Listening") && busySince ? Math.max(10, listenSeconds(fileSecs || 600) - (Date.now() - busySince) / 1000) : 0} />}
        {file && !busy && <p className="muted small">This listens to the whole video and picks about {momentCount(fileSecs || 600)} moments. Making the clips is priced next, once you&apos;ve picked them.</p>}
        {error && <p className="notice warn">{error}</p>}
      </div>
    );
  }

  // ---------- step 2: the moments, then the clips ----------
  const picked = job.moments.filter((m) => job.picked.includes(m.id));
  const toMake = picked.filter((m) => job.clips[m.id]?.status !== "done" && job.clips[m.id]?.status !== "making");
  const making = Object.values(job.clips).some((c) => c.status === "making");
  // Once a clip is made, the batch's shape and fit stay put so every clip matches.
  const locked = Object.values(job.clips).some((c) => c.status === "done");
  const jobFormat: ClipFormat = job.format ?? "tall";
  const fmt = CLIP_FORMATS[jobFormat];
  const sameShape = jobFormat === "original" || (!!job.srcW && !!job.srcH && Math.abs(fmt.w / fmt.h - job.srcW / job.srcH) < 0.02);
  const shownWhole = jobFormat === "original" || job.fit === "whole" || (job.fit === "auto" && job.decided !== "fill");
  const frameRatio = jobFormat === "original" ? (job.srcW && job.srcH ? `${job.srcW} / ${job.srcH}` : "16 / 9") : `${fmt.w} / ${fmt.h}`;
  const fitNote = sameShape
    ? "Your video is already this shape, so nothing is cut."
    : job.fit === "fill"
      ? "The middle fills the frame and the edges are cut."
      : job.fit === "whole"
        ? "The whole picture shows, with bars where it doesn't fill the frame."
        : job.decided === "fill"
          ? "Auto checked: everyone fits, so the middle fills the frame."
          : job.decided === "whole"
            ? "Auto checked: a crop would cut people off, so the whole picture shows, with bars."
            : "Auto checks who's in the picture first (about 1 credit a look). It fills the frame only if nobody gets cut off; otherwise the whole picture shows, with bars.";
  const runningClips = Object.values(job.clips).filter((c) => c.status === "making");
  const stepsAll = runningClips.reduce((a, c) => a + (c.total ?? 3), 0);
  const stepsDone = runningClips.reduce((a, c) => a + (c.n ?? 0), 0);
  const batchDone = stepsAll ? Math.max(0.03, stepsDone / stepsAll) : 0;
  const batchLeft = Math.max(20, ((stepsAll - stepsDone) * STEP_SECONDS) / 2);
  const stopped = job.moments.filter((m) => job.clips[m.id]?.status === "stopped");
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
        <span className="film-badge"><InlineIcon name="clips" /> {CLIPS_NAME}</span>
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
          <div className="clips-watch">
          <div className={shownWhole ? "clips-frame whole" : "clips-frame"} style={{ aspectRatio: frameRatio }}>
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
            <p className="muted small clips-tip">Drag the bar to move through your video. The coloured marks are the moments we found.</p>
          </div>
          <details className="fold clips-settings">
          <summary>
            <span className="fold-text">
              <strong>Shape and captions</strong>
              <span className="muted small">
                {CLIP_FORMATS[jobFormat].label} · {job.captions ? "Captions on" : "No captions"}
              </span>
            </span>
            <span className="fold-cta" aria-hidden />
          </summary>
          <div className="fold-body">
          <p className="muted small">
            <strong>{CLIP_FORMATS[jobFormat].label}</strong> ({CLIP_FORMATS[jobFormat].hint}). {fitNote}
          </p>
          {locked ? (
            <p className="muted small">Every clip in this batch is made the same way, so they match. To use another shape, press &quot;Clip a different video&quot; below.</p>
          ) : (
            <>
              <div className="pills">
                {(Object.keys(CLIP_FORMATS) as ClipFormat[]).map((f) => (
                  <button key={f} className={jobFormat === f ? "pill active" : "pill"} onClick={() => patch((j) => ({ ...j, format: f, decided: undefined }))} disabled={making}>
                    {CLIP_FORMATS[f].label}
                  </button>
                ))}
              </div>
              {jobFormat !== "original" && <FitPills fit={job.fit} onFit={(f) => patch((j) => ({ ...j, fit: f, decided: undefined }))} disabled={making} />}
              <div className="pills">
                <button className={job.captions ? "pill active" : "pill"} onClick={() => patch((j) => ({ ...j, captions: !j.captions }))} disabled={making}>
                  {job.captions ? "✓ Captions" : "No captions"}
                </button>
              </div>
            </>
          )}
          </div>
          </details>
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
                    {timeLabel(m.start)}–{timeLabel(m.end)} · {Math.round(m.end - m.start)}s{m.score >= 8 ? <IconText text=" · ⭐ top pick" /> : ""}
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
                        <GlassIcon name="download" size={15} /> Download
                      </a>
                      <button className="btn btn-small" onClick={() => copy(m)}>
                        {copied === m.id ? <><GlassIcon name="check" size={15} /> Copied</> : <><GlassIcon name="script" size={15} /> Copy post words</>}
                      </button>
                      <button className="btn btn-small" onClick={() => setOpenPack(openPack === m.id ? "" : m.id)}>
                        <GlassIcon name="sizes" size={15} /> Post everywhere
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

      {making && (
        <div className="clips-running">
          <div className="progress clips-progress">
            <div className="progress-fill" style={{ width: `${Math.round(batchDone * 100)}%` }} />
          </div>
          <KeepOpen what="Making your clips" left={batchLeft} />
        </div>
      )}
      {!making && stopped.length > 0 && (
        <div className="notice warn">
          {stopped.length === 1 ? "A clip" : `${stopped.length} clips`} paused because the page was closed or refreshed. Steps already done are kept and won&apos;t be paid for again.{" "}
          <button className="btn btn-small" onClick={() => make(stopped.map((m) => m.id))}>
            Carry on making {stopped.length === 1 ? "it" : "them"}
          </button>
        </div>
      )}
      <div className="generate-bar">
        <button className="generate" onClick={() => make(toMake.map((m) => m.id))} disabled={!toMake.length || mode === "locked"}>
          <span className="generate-label"><IconText text={making ? "Making your clips…" : toMake.length ? `✂️ Make ${toMake.length} clip${toMake.length === 1 ? "" : "s"}` : picked.length ? "✓ Your clips are made" : "Tick the moments you want"} /></span>
          <span className="generate-cost">{toMake.length ? `${price(clipsCost(toMake, job.captions, { look: needsLook(job.fit, jobFormat, job.srcW ?? 0, job.srcH ?? 0) && !job.decided, resize: jobFormat !== "original" }))} total · about ${clipMinutes(toMake.length)} min` : ""}</span>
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

const FIT_HINT = "Auto looks at who's in the picture first and only fills the frame if nobody gets cut off.";

function FitPills({ fit, onFit, disabled }: { fit: ClipFit; onFit: (f: ClipFit) => void; disabled?: boolean }) {
  const opts: [ClipFit, string][] = [
    ["auto", "Auto: keep everyone in view (recommended)"],
    ["fill", "Fill the frame (edges are cut)"],
    ["whole", "Whole picture (with bars)"],
  ];
  return (
    <div className="pills">
      {opts.map(([f, label]) => (
        <button key={f} className={fit === f ? "pill active" : "pill"} onClick={() => onFit(f)} disabled={disabled}>
          {label}
        </button>
      ))}
    </div>
  );
}

/** About how long listening to a video takes, in seconds (a 5-minute video took about a minute). */
function listenSeconds(videoSeconds: number): number {
  return Math.max(45, Math.round(videoSeconds / 5));
}

/** While work runs in this page: what's happening, about how long is left, and to keep the page open. */
function KeepOpen({ what, left }: { what: string; left: number }) {
  const mins = Math.round(left / 60);
  return (
    <p className="clips-keep small">
      <InlineIcon name="clock" /> <strong>{what}</strong>
      {left > 0 ? ` · about ${mins >= 1 ? `${mins} min` : "under a minute"} left` : ""}. This takes a few minutes. Please keep this page open (you can use other tabs). If it&apos;s closed or refreshed, the work pauses, and you can carry on from where it stopped.
    </p>
  );
}
