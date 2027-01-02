// The bling in "Words and ending": words that pop in, light effects and small
// sounds, picked to suit what is in the video or photo. All drawn and mixed in
// the person's own browser (components/blingDraw.ts), so it is free.
//
// This file has no browser code, so all of it can be tested.

import type { TimedLine } from "./finish";

export type Mood = "sparkle" | "glow" | "energy" | "clean" | "none";
export const MOODS: Record<Mood, { label: string; hint: string }> = {
  sparkle: { label: "Sparkle", hint: "Glints and a sweep of light" },
  glow: { label: "Warm glow", hint: "Soft golden light and drifting specks" },
  energy: { label: "Energy", hint: "Flashes, light streaks and a punch" },
  clean: { label: "Clean shine", hint: "One smooth sweep of light" },
  none: { label: "No light", hint: "Leave the picture as it is" },
};
export const isMood = (v: unknown): v is Mood => typeof v === "string" && Object.hasOwn(MOODS, v);

const MOOD_WORDS: [Mood, RegExp][] = [
  ["energy", /\b(cars?|supercar|sneakers?|trainers|shoes?|sports?|gym|fitness|runn(er|ing)|bikes?|gam(e|es|ing)|headphones?|speakers?|energy|dance|party|racing|motorbike|skate\w*)\b/i],
  ["glow", /\b(candles?|food|coffee|tea|cake|bread|toast|honey|pizza|chocolate|bak(ed|ery|ing)|restaurant|home|cosy|cozy|wood(en)?|autumn|sunset|wedding|pets?|dogs?|cats?|blanket|soap)\b/i],
  ["sparkle", /\b(perfumes?|jewel\w*|rings?|earrings?|necklaces?|bracelets?|diamonds?|gold|silver|watch(es)?|glass|bottles?|crystal|makeup|lipstick|nails?|beauty|luxury|champagne|wine)\b/i],
];
/** Without the AI looking: picked from the words describing it. */
export function moodFor(about: string): Mood {
  return MOOD_WORDS.find(([, re]) => re.test(about))?.[0] ?? "clean";
}

// ---------- when things happen ----------

/** When to look for shiny spots: every second or so, at most 21 in a long video. */
export function glintTimes(seconds: number): number[] {
  const gap = Math.max(1, seconds / 20);
  const out: number[] = [];
  for (let t = 0.4; t + 0.6 <= seconds; t += gap) out.push(Math.round(t * 100) / 100);
  return out;
}

export type Glint = { t: number; x: number; y: number; size: number };
export const GLINT_SECONDS = 0.75;

/**
 * The shiniest spots in a small copy of a frame: bright, and much brighter than
 * what is around them (a highlight on glass or metal, not a white wall).
 * Returns places as fractions of the picture, best first.
 */
export function brightSpots(px: Uint8ClampedArray | number[], w: number, h: number, most = 2): { x: number; y: number; score: number }[] {
  const lum = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) lum[i] = 0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2];
  // Running totals, so the average round each spot is quick.
  const sum = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) sum[(y + 1) * (w + 1) + x + 1] = lum[y * w + x] + sum[y * (w + 1) + x + 1] + sum[(y + 1) * (w + 1) + x] - sum[y * (w + 1) + x];
  const r = Math.max(2, Math.round(Math.min(w, h) * 0.07));
  const found: { x: number; y: number; score: number }[] = [];
  // Not at the very edges, where a glint would be cut off.
  for (let y = Math.ceil(h * 0.08); y < h * 0.92; y++)
    for (let x = Math.ceil(w * 0.08); x < w * 0.92; x++) {
      const l = lum[y * w + x];
      if (l < 130) continue;
      const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1), y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
      const around = (sum[y1 * (w + 1) + x1] - sum[y0 * (w + 1) + x1] - sum[y1 * (w + 1) + x0] + sum[y0 * (w + 1) + x0]) / ((x1 - x0) * (y1 - y0));
      const stands = l - around;
      if (stands < 28) continue;
      // What is being sold is usually near the middle.
      const off = Math.hypot(x / w - 0.5, (y / h - 0.52) * 0.8);
      found.push({ x: (x + 0.5) / w, y: (y + 0.5) / h, score: stands * (1 - off * 0.9) });
    }
  found.sort((a, b) => b.score - a.score);
  const out: typeof found = [];
  for (const f of found) {
    if (out.length >= most) break;
    if (out.every((o) => Math.hypot(o.x - f.x, o.y - f.y) > 0.16)) out.push(f);
  }
  return out;
}

/** Keeps only the spots that are still shiny a moment later, so a glint never hangs where something has moved away. */
export function steadySpots<T extends { x: number; y: number }>(now: T[], later: { x: number; y: number }[], most = 2): T[] {
  return now.filter((a) => later.some((b) => Math.hypot(a.x - b.x, a.y - b.y) < 0.045)).slice(0, most);
}

/** Turns the spots at each moment into glints, choosing a different spot from the last one where it can. */
export function glintsFrom(looks: { t: number; spots: { x: number; y: number; score: number }[] }[]): Glint[] {
  const out: Glint[] = [];
  let last = { x: -1, y: -1 };
  for (const { t, spots } of looks) {
    const far = spots.find((s) => Math.hypot(s.x - last.x, s.y - last.y) > 0.12) ?? spots[0];
    if (!far) continue;
    out.push({ t, x: far.x, y: far.y, size: out.length % 2 ? 0.75 : 1 });
    const second = spots.find((s) => s !== far);
    if (second) out.push({ t: Math.round((t + 0.22) * 100) / 100, x: second.x, y: second.y, size: 0.55 });
    last = far;
  }
  return out;
}

/** When the sweep of light crosses the picture. */
export function sweepTimes(mood: Mood, seconds: number): number[] {
  if (mood !== "sparkle" && mood !== "clean") return [];
  const gap = Math.max(mood === "clean" ? 3.2 : 4, seconds / 10);
  const out: number[] = [];
  for (let t = 0.35; t + SWEEP_SECONDS <= seconds; t += gap) out.push(Math.round(t * 100) / 100);
  return out;
}
export const SWEEP_SECONDS = 1;

/** Energy's flashes: as each line arrives, or every few seconds when there are no words. Never on the first frame. */
export function flashTimes(mood: Mood, lines: TimedLine[], seconds: number): number[] {
  if (mood !== "energy") return [];
  const at = lines.map((l) => l.start).filter((t) => t > 0.3);
  if (at.length) return at;
  const out: number[] = [];
  for (let t = Math.min(1.5, seconds / 2); t < seconds - 0.4; t += Math.max(2.5, seconds / 8)) out.push(Math.round(t * 100) / 100);
  return out;
}

/** How bright a flash is. Soft and far apart, so it is safe for people sensitive to flashing. */
export function flashAt(t: number, flashes: number[]): number {
  let v = 0;
  for (const f of flashes) if (t >= f && t < f + 0.4) v = Math.max(v, 0.38 * (1 - (t - f) / 0.4) ** 2);
  return v;
}

/** How far the picture is pushed in: a slow move all the way through, and a small punch on Energy's flashes. */
export function pushAt(t: number, seconds: number, flashes: number[], on: boolean): number {
  if (!on) return 1;
  let z = 1.005 + 0.1 * Math.min(1, t / Math.max(1, seconds));
  for (const f of flashes) if (t >= f && t < f + 0.45) z += 0.09 * (1 - (t - f) / 0.45) ** 2;
  return z;
}

/** How big a glint is as it flares and fades, 0 to 1. */
export function glintAt(g: Glint, t: number): number {
  const x = (t - g.t) / GLINT_SECONDS;
  return x <= 0 || x >= 1 ? 0 : Math.sin(Math.PI * x) ** 1.5;
}

/** Each word of a line pops in a moment after the one before. The first line is already there, so the cover has words on it. */
export function wordPop(line: TimedLine, i: number, t: number): { show: number; scale: number } {
  const x = line.start === 0 ? (t - i * 0.08) / 0.28 + 1 : (t - line.start - i * 0.09) / 0.2;
  if (x <= 0) return { show: 0, scale: 0.5 };
  // Past full size, then back: the "pop".
  const bounce = line.start === 0 ? (x < 1 || x > 2 ? 1 : 1 + 0.06 * Math.sin(Math.PI * (x - 1))) : x >= 1.8 ? 1 : x < 1 ? 0.4 + 0.72 * x : 1.12 - 0.12 * ((x - 1) / 0.8);
  return { show: Math.min(1, line.start === 0 ? 1 : x * 1.6), scale: bounce };
}

// ---------- sounds ----------

export type BlingCue = { at: number; kind: "whoosh" | "pop" | "ding" | "shimmer"; level: number };

/** Small sounds that go with what is on screen, and never more than one every third of a second. */
export function blingCues(mood: Mood, lines: TimedLine[], glints: Glint[], sweeps: number[], seconds: number, tail: number): BlingCue[] {
  const cues: BlingCue[] = lines.map((l) => ({ at: l.start + 0.02, kind: mood === "energy" && l.start > 0 ? "whoosh" : "pop", level: mood === "energy" ? 1 : 0.7 }));
  if (mood === "sparkle") glints.filter((g) => g.size > 0.6).forEach((g) => cues.push({ at: g.t, kind: "shimmer", level: 0.7 + 0.3 * g.size }));
  if (mood === "clean") sweeps.forEach((t) => cues.push({ at: t, kind: "whoosh", level: 0.45 }));
  if (tail) cues.push({ at: seconds + 0.3, kind: mood === "sparkle" ? "shimmer" : "ding", level: 1 });
  cues.sort((a, b) => a.at - b.at);
  return cues.filter((c, i) => !i || c.at - cues[i - 1].at > 0.3 || c.at > seconds);
}
