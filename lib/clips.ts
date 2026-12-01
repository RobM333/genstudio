// "Clip my video": the person's own long video (a podcast, vlog, talk or
// webinar) becomes several short tall clips with the best moments picked and
// captions burned in, ready for TikTok, Reels and Shorts.
//
// How it works, one short fal job at a time, so nothing hits the hosting limit:
//   1. upload: straight from the browser to storage (free)
//   2. listen: the whole video is transcribed with the time of every word
//   3. find: the AI writer reads the transcript and picks the best moments,
//      each one whole sentences, with a hook title and post words (rules
//      pick by themselves if the writer is down)
//   4. the person ticks the moments they want and watches each one first (free)
//   5. each clip: cut out, made tall, captions burned in
// Every finished clip goes to the gallery and leads into Post Everywhere.

import { TRANSCRIBE_MODEL, TRIM_MODEL, RESIZE_VIDEO_MODEL, CAPTIONS_MODEL, unitPrice } from "./models";
import type { BrandInfo } from "./brand";
import { brandVoiceLine } from "./brand";

export const MAX_LONG_BYTES = 2 * 1024 * 1024 * 1024; // 2 GB: about an hour of 1080p phone video
export const MIN_LONG_SECONDS = 60;
export const MAX_LONG_SECONDS = 90 * 60;
export const MAX_MOMENTS = 10;

export type ClipLength = "short" | "medium" | "long";
export const CLIP_LENGTHS: Record<ClipLength, { label: string; min: number; max: number; aim: number }> = {
  short: { label: "Short, 15 to 30 seconds", min: 15, max: 30, aim: 22 },
  medium: { label: "Medium, 30 to 60 seconds", min: 30, max: 60, aim: 45 },
  long: { label: "Long, 60 to 90 seconds", min: 60, max: 90, aim: 75 },
};

/**
 * How the video sits in the new shape: "fill" crops the middle, "whole" shows the
 * whole picture with bars, "auto" looks first and fills only if nobody gets cut off.
 */
export type ClipFit = "auto" | "fill" | "whole";

/** What the clips are for. Every clip in a batch comes out at the same shape. */
export type ClipFormat = "tall" | "portrait" | "square" | "wide" | "original";
export const CLIP_FORMATS: Record<ClipFormat, { label: string; hint: string; w: number; h: number }> = {
  tall: { label: "TikTok, Reels, Shorts", hint: "tall 9:16", w: 1080, h: 1920 },
  portrait: { label: "Instagram feed", hint: "4:5", w: 1080, h: 1350 },
  square: { label: "Square post", hint: "1:1", w: 1080, h: 1080 },
  wide: { label: "YouTube", hint: "wide 16:9", w: 1920, h: 1080 },
  original: { label: "Keep as is", hint: "same shape as your video", w: 0, h: 0 },
};

/** The part of a frame that must stay in view (0-1), from the quick look. */
export type ViewBox = { x0: number; y0: number; x1: number; y1: number };

/**
 * Auto fit, decided once for the whole batch so every clip matches: the middle
 * crop is used only if it keeps everyone in every frame looked at; otherwise the
 * whole picture with bars. No look (or the same shape) means no cut, so "fill".
 */
export function chooseFit(srcW: number, srcH: number, format: ClipFormat, boxes: (ViewBox | null)[]): "fill" | "whole" {
  if (format === "original" || !srcW || !srcH) return "fill";
  const { w, h } = CLIP_FORMATS[format];
  const want = w / h;
  const have = srcW / srcH;
  if (Math.abs(want - have) < 0.02) return "fill";
  if (boxes.some((b) => !b)) return "whole"; // couldn't look: never risk cutting people off
  // The middle window of the new shape, as fractions of the frame.
  const keepW = have > want ? want / have : 1;
  const keepH = have > want ? 1 : have / want;
  const x0 = (1 - keepW) / 2;
  const y0 = (1 - keepH) / 2;
  const slack = 0.02;
  return boxes.every((b) => b!.x0 >= x0 - slack && b!.x1 <= x0 + keepW + slack && b!.y0 >= y0 - slack && b!.y1 <= y0 + keepH + slack) ? "fill" : "whole";
}

/** Whether the batch needs the quick look before its clips are made. */
export function needsLook(fit: ClipFit, format: ClipFormat, srcW: number, srcH: number): boolean {
  if (fit !== "auto" || format === "original" || !srcW || !srcH) return false;
  const { w, h } = CLIP_FORMATS[format];
  return Math.abs(w / h - srcW / srcH) >= 0.02;
}
export const LOOK_FRAMES = 3;
export const LOOK_USD = 0.01;

export type Word = { text: string; start: number; end: number };
export type Segment = { start: number; end: number; text: string };

export type Moment = {
  id: string;
  start: number;
  end: number;
  title: string; // the hook, a few words
  why: string; // one plain sentence: why this moment works
  caption: string; // post words
  hashtags: string[];
  score: number; // 1-10
  text: string; // what's said, for the card
};

/** Words with their start and end times, from the transcriber's chunks. */
export function wordsFrom(chunks: unknown): Word[] {
  if (!Array.isArray(chunks)) return [];
  const out: Word[] = [];
  for (const c of chunks) {
    const o = (c ?? {}) as Record<string, unknown>;
    const ts = Array.isArray(o.timestamp) ? o.timestamp : [o.start, o.end];
    const text = String(o.text ?? o.word ?? "").trim();
    const start = Number(ts[0]);
    let end = Number(ts[1]);
    if (!text || !Number.isFinite(start)) continue;
    if (!Number.isFinite(end) || end < start) end = start + 0.3;
    out.push({ text, start, end });
  }
  return out.sort((a, b) => a.start - b.start);
}

/** Words grouped into sentences (or breaths): a clip always starts and ends on one of these edges. */
export function segmentsFrom(words: Word[]): Segment[] {
  const out: Segment[] = [];
  let cur: Word[] = [];
  const flush = () => {
    if (!cur.length) return;
    out.push({ start: cur[0].start, end: cur[cur.length - 1].end, text: cur.map((w) => w.text).join(" ").replace(/\s+([,.!?;:])/g, "$1") });
    cur = [];
  };
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    const prev = cur[cur.length - 1];
    if (prev && w.start - prev.end > 1.2) flush(); // a long pause starts a new piece
    cur.push(w);
    const sentenceEnd = /[.!?]["')\]]?$/.test(w.text);
    if (sentenceEnd || cur.length >= 30) flush();
  }
  flush();
  return out;
}

const mmss = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;

/** The transcript as the writer reads it: numbered pieces with their times. */
export function transcriptForWriter(segs: Segment[], maxChars = 90000): string {
  const lines: string[] = [];
  let n = 0;
  for (let i = 0; i < segs.length; i++) {
    const line = `#${i} [${mmss(segs[i].start)}] ${segs[i].text}`;
    n += line.length + 1;
    if (n > maxChars) break;
    lines.push(line);
  }
  return lines.join("\n");
}

/** How many clips to look for: about one for every five minutes, 3 to 10. */
export function momentCount(seconds: number): number {
  return Math.max(3, Math.min(MAX_MOMENTS, Math.round(seconds / 300)));
}

export function pickerInstructions(length: ClipLength, count: number, brand?: BrandInfo): string {
  const L = CLIP_LENGTHS[length];
  const voice = brandVoiceLine(brand);
  return [
    "You are a top short-form video editor. You find the moments in a long video (a podcast, vlog, talk or webinar) that work best on their own as TikTok, Reels and Shorts clips.",
    `Pick the ${count} best moments. Each must be ${L.min} to ${L.max} seconds long (aim for about ${L.aim}), made of whole numbered pieces in a row, and must not overlap another.`,
    "A great moment: opens with a strong first line that hooks in the first 3 seconds (a bold claim, a question, a surprise, a number), makes sense with no context, has one clear idea, a story, tip, strong opinion, funny bit or emotional peak, and ends on a complete thought. Skip greetings, sponsor reads, housekeeping and talk about the video itself.",
    "For each moment write: a hook title of at most 8 words in plain words (it is shown on the clip card and used as the post's opening line), one short sentence on why it works, post words for the caption (1 to 2 sentences, no hashtags in it), 3 to 5 hashtags without the # sign, and a score from 1 to 10.",
    voice ? `Write the hook title and post words in this brand's voice. ${voice}` : "",
    'Reply with JSON only: {"clips":[{"first":12,"last":19,"title":"...","why":"...","caption":"...","hashtags":["..."],"score":8}]} where first and last are the numbers of the first and last pieces.',
  ]
    .filter(Boolean)
    .join("\n");
}

const clean = (s: unknown, max: number) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, max);

/** Reads the writer's reply into moments, fitted to whole pieces and the length asked for. */
export function parsePicks(raw: string, segs: Segment[], length: ClipLength): Moment[] | null {
  const m = raw.match(/\{[\s\S]*\}/);
  if (!m) return null;
  let data: unknown;
  try {
    data = JSON.parse(m[0]);
  } catch {
    return null;
  }
  const list = (data as { clips?: unknown })?.clips;
  if (!Array.isArray(list)) return null;
  const out: Moment[] = [];
  for (const c of list) {
    const o = (c ?? {}) as Record<string, unknown>;
    const first = Math.round(Number(o.first));
    const last = Math.round(Number(o.last));
    if (!Number.isFinite(first) || !Number.isFinite(last) || first < 0 || last < first || last >= segs.length) continue;
    const fitted = fitToLength(segs, first, last, length);
    if (!fitted) continue;
    const moment = momentFrom(segs, fitted[0], fitted[1], {
      title: clean(o.title, 80),
      why: clean(o.why, 200),
      caption: clean(o.caption, 400),
      hashtags: (Array.isArray(o.hashtags) ? o.hashtags : []).map((h) => clean(h, 30).replace(/^#/, "").replace(/\s+/g, "")).filter(Boolean).slice(0, 5),
      score: Math.max(1, Math.min(10, Math.round(Number(o.score) || 5))),
    });
    if (!out.some((x) => overlaps(x, moment))) out.push(moment);
  }
  return out.length ? out.sort((a, b) => a.start - b.start) : null;
}

/** Grows or shrinks a run of pieces until it's the length asked for (a little either side is fine). */
export function fitToLength(segs: Segment[], first: number, last: number, length: ClipLength): [number, number] | null {
  const L = CLIP_LENGTHS[length];
  const dur = (a: number, b: number) => segs[b].end - segs[a].start;
  let a = first;
  let b = last;
  while (dur(a, b) > L.max * 1.1 && b > a) b--;
  while (dur(a, b) < L.min * 0.9 && b < segs.length - 1 && dur(a, b + 1) <= L.max * 1.1) b++;
  while (dur(a, b) < L.min * 0.9 && a > 0 && dur(a - 1, b) <= L.max * 1.1) a--;
  const d = dur(a, b);
  // A single long sentence over the limit can't be cut mid-way; a too-short video just gives a shorter clip.
  if (d > L.max * 1.25 || d < Math.min(L.min * 0.6, 10)) return null;
  return [a, b];
}

function momentFrom(segs: Segment[], a: number, b: number, extra: Pick<Moment, "title" | "why" | "caption" | "hashtags" | "score">): Moment {
  const start = Math.max(0, segs[a].start - 0.15);
  const end = segs[b].end + 0.35;
  const text = segs
    .slice(a, b + 1)
    .map((s) => s.text)
    .join(" ");
  return {
    id: `m${Math.round(start * 10)}`,
    start: Math.round(start * 100) / 100,
    end: Math.round(end * 100) / 100,
    ...extra,
    title: extra.title || firstWords(text, 8),
    text: text.slice(0, 1200),
  };
}

const overlaps = (x: { start: number; end: number }, y: { start: number; end: number }) => x.start < y.end && y.start < x.end;

function firstWords(text: string, n: number): string {
  const w = text.replace(/[.!?,;:]+$/, "").split(/\s+/).slice(0, n).join(" ");
  return w.length < text.length ? `${w}…` : w;
}

const HOOK_WORDS = /\b(secret|mistake|never|always|best|worst|truth|nobody|everyone|how to|why|stop|wish|biggest|crazy|honestly|actually|money|free|first|lesson|learned)\b/i;

/** Without the AI writer: the liveliest stretches of whole sentences, scored by pace and hook words. */
export function picksWithRules(segs: Segment[], length: ClipLength, count: number): Moment[] {
  const L = CLIP_LENGTHS[length];
  const cands: { a: number; b: number; score: number }[] = [];
  for (let a = 0; a < segs.length; a++) {
    let b = a;
    while (b < segs.length - 1 && segs[b].end - segs[a].start < L.aim) b++;
    const d = segs[b].end - segs[a].start;
    if (d < L.min * 0.9 || d > L.max * 1.1) continue;
    const text = segs
      .slice(a, b + 1)
      .map((s) => s.text)
      .join(" ");
    const words = text.split(/\s+/).length;
    const first = segs[a].text;
    let score = words / d; // talking pace
    if (/\?/.test(first)) score += 1;
    if (HOOK_WORDS.test(first)) score += 1;
    if (/\d/.test(first)) score += 0.5;
    score += Math.min(1, (text.match(/[!?]/g) ?? []).length * 0.2);
    if (/^(so|and|but|um|uh|yeah|okay|right)\b/i.test(first)) score -= 0.8; // starts mid-thought
    cands.push({ a, b, score });
  }
  cands.sort((x, y) => y.score - x.score);
  const out: Moment[] = [];
  const top = cands[0]?.score || 1;
  for (const c of cands) {
    if (out.length >= count) break;
    const m = momentFrom(segs, c.a, c.b, { title: "", why: "A lively stretch with a strong opening line.", caption: "", hashtags: [], score: Math.max(1, Math.min(10, Math.round((c.score / top) * 8))) });
    if (!out.some((x) => overlaps(x, m))) out.push(m);
  }
  return out.sort((a, b) => a.start - b.start);
}

// ---------- prices ----------

/** Listening to the whole video, and the AI writer reading it. */
export function findCost(seconds: number): [number, number] {
  const usd = Math.ceil(Math.max(1, seconds) / 60) * unitPrice(TRANSCRIBE_MODEL) + 0.005;
  return [usd, Math.max(usd * 1.3, usd + 0.02)];
}

/** One clip: cut out, made tall, captions burned in. The top end allows for a retry. */
export function clipCost(seconds: number, captions: boolean): number {
  const s = Math.max(1, seconds);
  return unitPrice(TRIM_MODEL) + s * unitPrice(RESIZE_VIDEO_MODEL) + (captions ? Math.ceil(s / 60) * unitPrice(CAPTIONS_MODEL) : 0);
}

export function clipsCost(moments: Pick<Moment, "start" | "end">[], captions: boolean, opts: { look?: boolean; resize?: boolean } = {}): [number, number] {
  const resize = opts.resize ?? true;
  const low =
    moments.reduce((n, m) => n + clipCost(m.end - m.start, captions) - (resize ? 0 : Math.max(1, m.end - m.start) * unitPrice(RESIZE_VIDEO_MODEL)), 0) +
    (opts.look ? Math.min(LOOK_FRAMES, moments.length) * LOOK_USD : 0);
  return [low, Math.max(low * 1.5, low + 0.02)];
}

/** About how long making the clips takes, in minutes (two are made at a time). */
export function clipMinutes(n: number): number {
  return Math.max(2, Math.round(1 + Math.ceil(n / 2) * 1.5));
}

/** The words to paste with the clip. */
export function clipPostText(m: Pick<Moment, "title" | "caption" | "hashtags">): string {
  return [m.title, m.caption, m.hashtags.map((h) => `#${h}`).join(" ")].filter(Boolean).join("\n\n");
}

export function timeLabel(t: number): string {
  const s = Math.max(0, Math.round(t));
  const h = Math.floor(s / 3600);
  const mm = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(mm).padStart(2, "0")}:${ss}` : `${mm}:${ss}`;
}
