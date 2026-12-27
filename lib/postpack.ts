// "One post becomes ten": one finished picture or video, remade at the exact
// size and length each place wants (TikTok, Reels, Stories, feeds, YouTube,
// X, LinkedIn, Pinterest), with nothing important cut off.
//
// How each version is made, cheapest first:
//   1. A quick look (about a cent) finds the part that must stay in view: the
//      people, the product, any words or logo.
//   2. If that part fits inside a plain crop, the version is cropped. Pictures
//      are cropped in the browser for free, around that part. Videos are cropped
//      from the middle by a fal tool for a fraction of a cent.
//   3. If a crop would cut it off, AI fills in the extra space instead (about 4
//      cents a picture, about 8 cents a second of video), unless the person
//      picked "crop only".
// Versions that share a size share one file, so ten places are usually five
// or six files. Everything is priced before anything is made.

export type PlaceId = "tiktok" | "reels" | "story" | "igfeed" | "shorts" | "youtube" | "facebook" | "x" | "linkedin" | "pinterest";

export type Place = {
  id: PlaceId;
  name: string;
  /** The name beside the app's logo on the size cards. */
  short: string;
  w: number;
  h: number;
  /** The longest video the place takes, in seconds (longer ones are cut to this). */
  maxSeconds: number;
  /** Tall places cover the bottom with buttons and the caption, so burned-in captions sit higher. */
  tall: boolean;
  tip: string;
};

export const PLACES: Place[] = [
  { id: "tiktok", name: "TikTok", short: "TikTok", w: 1080, h: 1920, maxSeconds: 600, tall: true, tip: "Upload in the TikTok app with +." },
  { id: "reels", name: "Instagram Reels", short: "Instagram Reels", w: 1080, h: 1920, maxSeconds: 180, tall: true, tip: "Instagram app, +, then Reel." },
  { id: "story", name: "Instagram & Facebook Story", short: "Stories", w: 1080, h: 1920, maxSeconds: 60, tall: true, tip: "Instagram app, +, then Story." },
  { id: "igfeed", name: "Instagram feed", short: "Instagram feed", w: 1080, h: 1350, maxSeconds: 180, tall: false, tip: "Instagram app, +, then Post." },
  { id: "shorts", name: "YouTube Shorts", short: "YouTube Shorts", w: 1080, h: 1920, maxSeconds: 180, tall: true, tip: "YouTube app, +, then Create a Short." },
  { id: "youtube", name: "YouTube (wide)", short: "YouTube", w: 1920, h: 1080, maxSeconds: 3600, tall: false, tip: "Upload at studio.youtube.com. A picture works as a thumbnail." },
  { id: "facebook", name: "Facebook feed", short: "Facebook feed", w: 1080, h: 1350, maxSeconds: 240, tall: false, tip: "Facebook, What's on your mind, then Photo/video." },
  { id: "x", name: "X (Twitter)", short: "X", w: 1920, h: 1080, maxSeconds: 140, tall: false, tip: "Attach it to a new post on X." },
  { id: "linkedin", name: "LinkedIn", short: "LinkedIn", w: 1080, h: 1080, maxSeconds: 600, tall: false, tip: "LinkedIn, Start a post, then Media." },
  { id: "pinterest", name: "Pinterest", short: "Pinterest", w: 1000, h: 1500, maxSeconds: 300, tall: false, tip: "Pinterest, +, then Pin." },
];

/** A size everyone shares: one checkbox (and one file) covers every place that uses it. */
export type SizeGroup = { key: string; label: string; w: number; h: number; places: PlaceId[] };

/** The name of a shape, e.g. "Tall 9:16". */
export function shapeLabel(w: number, h: number): string {
  const r = w / h;
  if (Math.abs(r - 9 / 16) < 0.02) return "Tall 9:16";
  if (Math.abs(r - 4 / 5) < 0.02) return "Portrait 4:5";
  if (Math.abs(r - 16 / 9) < 0.02) return "Wide 16:9";
  if (Math.abs(r - 1) < 0.02) return "Square 1:1";
  if (Math.abs(r - 2 / 3) < 0.02) return "Pin 2:3";
  return `${w}×${h}`;
}

/** The places grouped by size, in the order they first appear. */
export const SIZE_GROUPS: SizeGroup[] = PLACES.reduce<SizeGroup[]>((out, p) => {
  const key = `${p.w}x${p.h}`;
  const g = out.find((x) => x.key === key);
  if (g) g.places.push(p.id);
  else out.push({ key, label: shapeLabel(p.w, p.h), w: p.w, h: p.h, places: [p.id] });
  return out;
}, []);

export function getPlace(id: string): Place | undefined {
  return PLACES.find((p) => p.id === id);
}

/** The part of the picture that must stay in view, as fractions of the width and height (0 to 1). */
export type Box = { x0: number; y0: number; x1: number; y1: number };

export const WHOLE: Box = { x0: 0, y0: 0, x1: 1, y1: 1 };

/** Cleans a box from the checker: in range, in order, and never tiny (a tiny box is usually a guess). */
export function cleanBox(raw: unknown): Box {
  let a: number[] = [];
  if (typeof raw === "string") a = (raw.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);
  else if (Array.isArray(raw)) a = raw.flat().map(Number);
  else if (raw && typeof raw === "object") {
    const o = raw as Record<string, unknown>;
    const pick = (...ks: string[]) => Number(ks.map((k) => o[k]).find((v) => v !== undefined && v !== null));
    const x0 = pick("left", "x0", "xmin", "x_min", "x");
    const y0 = pick("top", "y0", "ymin", "y_min", "y");
    let x1 = pick("right", "x1", "xmax", "x_max");
    let y1 = pick("bottom", "y1", "ymax", "y_max");
    if (!Number.isFinite(x1) && Number.isFinite(Number(o.width))) x1 = x0 + Number(o.width);
    if (!Number.isFinite(y1) && Number.isFinite(Number(o.height))) y1 = y0 + Number(o.height);
    a = [x0, y0, x1, y1];
  }
  if (a.length !== 4 || a.some((n) => !Number.isFinite(n))) return { x0: 0.2, y0: 0.15, x1: 0.8, y1: 0.85 };
  // Some checkers answer in 0-1000 or percent: bring them back to 0-1.
  const scale = Math.max(...a) > 100 ? 1000 : Math.max(...a) > 1.5 ? 100 : 1;
  let [x0, y0, x1, y1] = a.map((n) => Math.max(0, Math.min(1, n / scale)));
  if (x1 < x0) [x0, x1] = [x1, x0];
  if (y1 < y0) [y0, y1] = [y1, y0];
  if (x1 - x0 < 0.1) [x0, x1] = [Math.max(0, (x0 + x1) / 2 - 0.05), Math.min(1, (x0 + x1) / 2 + 0.05)];
  if (y1 - y0 < 0.1) [y0, y1] = [Math.max(0, (y0 + y1) / 2 - 0.05), Math.min(1, (y0 + y1) / 2 + 0.05)];
  return { x0, y0, x1, y1 };
}

/** A crop window, in source pixels. */
export type Crop = { sx: number; sy: number; sw: number; sh: number };

/** The biggest window of the target's shape that fits in the source. */
function windowSize(srcW: number, srcH: number, w: number, h: number): { sw: number; sh: number } {
  const want = w / h;
  return srcW / srcH > want ? { sw: srcH * want, sh: srcH } : { sw: srcW, sh: srcW / want };
}

/** The middle crop of the target's shape (what the video tool does). */
export function centreCrop(srcW: number, srcH: number, w: number, h: number): Crop {
  const { sw, sh } = windowSize(srcW, srcH, w, h);
  return { sx: (srcW - sw) / 2, sy: (srcH - sh) / 2, sw, sh };
}

/** Whether a crop keeps the whole box in view (a sliver of slack, since boxes are rough). */
export function cropKeeps(c: Crop, srcW: number, srcH: number, box: Box, slack = 0.02): boolean {
  return (
    c.sx <= (box.x0 + slack) * srcW &&
    c.sy <= (box.y0 + slack) * srcH &&
    c.sx + c.sw >= (box.x1 - slack) * srcW &&
    c.sy + c.sh >= (box.y1 - slack) * srcH
  );
}

/**
 * A crop around the box: as centred on it as the picture allows. Null when the
 * box is bigger than any crop of that shape, so a crop would cut it off.
 */
export function cropAround(srcW: number, srcH: number, w: number, h: number, box: Box): Crop | null {
  const { sw, sh } = windowSize(srcW, srcH, w, h);
  const cx = ((box.x0 + box.x1) / 2) * srcW;
  const cy = ((box.y0 + box.y1) / 2) * srcH;
  const sx = Math.max(0, Math.min(srcW - sw, cx - sw / 2));
  const sy = Math.max(0, Math.min(srcH - sh, cy - sh / 2));
  const c = { sx, sy, sw, sh };
  return cropKeeps(c, srcW, srcH, box) ? c : null;
}

/** Two shapes are the same for our purposes when they are within 3% of each other. */
export function sameShape(aW: number, aH: number, bW: number, bH: number): boolean {
  return Math.abs(aW / aH / (bW / bH) - 1) < 0.03;
}

/**
 * How far the video filler must add to the edges for a set of target shapes.
 * One fill per direction serves every shape that way: the most extreme shape
 * decides how much is added (at most 100% per side), and the others are
 * cropped from it, which only trims AI-made space.
 */
export function videoExpand(srcW: number, srcH: number, targets: { w: number; h: number }[]): { dir: "tall" | "wide"; ratio: number } | null {
  const src = srcW / srcH;
  const tall = targets.filter((t) => t.w / t.h < src * 0.97);
  const wide = targets.filter((t) => t.w / t.h > src * 1.03);
  const pick = tall.length >= wide.length ? tall : wide;
  if (!pick.length) return null;
  if (pick === tall) {
    const want = Math.min(...tall.map((t) => t.w / t.h));
    return { dir: "tall", ratio: Math.round(Math.min(1, (src / want - 1) / 2) * 100) / 100 };
  }
  const want = Math.max(...wide.map((t) => t.w / t.h));
  return { dir: "wide", ratio: Math.round(Math.min(1, (want / src - 1) / 2) * 100) / 100 };
}

/** Which way a target shape needs the video's edges filled. */
export function fillDir(srcW: number, srcH: number, w: number, h: number): "tall" | "wide" {
  return w / h < srcW / srcH ? "tall" : "wide";
}

/** One file to make: every place that wants the same size and length shares it. */
export type PackFile = {
  key: string;
  w: number;
  h: number;
  /** Video only: the length this file is cut to (the whole video when it fits). */
  seconds?: number;
  places: PlaceId[];
};

/** Groups the chosen places into files: same size and same length, one file. */
export function packFiles(places: PlaceId[], kind: "image" | "video", videoSeconds = 0): PackFile[] {
  const out: PackFile[] = [];
  for (const id of places) {
    const p = getPlace(id);
    if (!p) continue;
    const seconds = kind === "video" ? Math.round(Math.min(videoSeconds || p.maxSeconds, p.maxSeconds) * 100) / 100 : undefined;
    const key = `${p.w}x${p.h}${seconds ? `-${seconds}s` : ""}`;
    const f = out.find((x) => x.key === key);
    if (f) f.places.push(id);
    else out.push({ key, w: p.w, h: p.h, seconds, places: [id] });
  }
  return out;
}

/** How a file is made. */
export type Method = "crop" | "fill" | "fit";

/**
 * How each file will be made: crop where the box survives, AI fill where it
 * wouldn't (if allowed and possible), otherwise crop anyway and say so.
 */
export function chooseMethod(
  kind: "image" | "video",
  srcW: number,
  srcH: number,
  f: Pick<PackFile, "w" | "h">,
  box: Box,
  allowFill: boolean,
  videoSeconds = 0,
): { method: Method; warn?: string } {
  if (sameShape(srcW, srcH, f.w, f.h)) return { method: "crop" };
  const keeps = kind === "image" ? cropAround(srcW, srcH, f.w, f.h, box) !== null : cropKeeps(centreCrop(srcW, srcH, f.w, f.h), srcW, srcH, box);
  if (keeps) return { method: "crop" };
  if (!allowFill) return { method: "crop", warn: "A crop cuts off some of the main subject here." };
  if (kind === "video" && !canFillVideo(videoSeconds)) return { method: "crop", warn: "Too long for AI to fill in the edges, so it's cropped from the middle." };
  return { method: "fill" };
}

/** The video filler makes 5 to 15 seconds. */
export function canFillVideo(seconds: number): boolean {
  return VIDEO_FILL_READY && seconds >= 4.5 && seconds <= 15;
}

/**
 * AI fill for videos is switched off for now: in the paid test (2026-11-28) the
 * filler gave back the video at its old shape instead of adding to its edges.
 * Videos are cropped (with a warning where a crop cuts something) until it's fixed.
 */
export const VIDEO_FILL_READY = false;

/** Prices checked on fal.ai 2026-11-28. */
export const PACK_PRICES = {
  look: 0.01, // the quick look that finds what must stay in view
  frame: 0.001, // a frame from the video for that look
  fillImage: 0.04, // fal-ai/bria/expand
  fillVideoPerSecond: 0.08, // fal-ai/wan-vace-14b/outpainting at 720p
  resizeVideoPerSecond: 0.002, // fal-ai/workflow-utilities/scale-video (about 2 compute seconds per video second)
  trim: 0.001, // also the 16 frames-a-second copy the video filler needs
  soundBack: 0.002, // putting the original sound back on an AI-filled video
  captionsPerMinute: 0.03,
};

/**
 * The estimated cost before anything is made, as a low and high: low if every
 * version can be cropped, high if every version that changes shape needs AI fill.
 */
export function packCost(
  kind: "image" | "video",
  srcW: number,
  srcH: number,
  files: PackFile[],
  opts: { allowFill: boolean; captions: boolean; videoSeconds?: number },
): [number, number] {
  const secs = opts.videoSeconds ?? 0;
  let low = PACK_PRICES.look + (kind === "video" ? PACK_PRICES.frame : 0);
  let high = low;
  if (kind === "image") {
    // Crops are made in the browser for free. A fill is made at each file's exact size.
    const fills = files.filter((f) => !sameShape(srcW, srcH, f.w, f.h)).length;
    if (opts.allowFill) high += fills * PACK_PRICES.fillImage;
    return withMargin(low, high);
  }
  for (const f of files) {
    const s = f.seconds ?? secs;
    const each = s * PACK_PRICES.resizeVideoPerSecond + (s < secs ? PACK_PRICES.trim : 0) + (opts.captions ? Math.ceil(s / 60) * PACK_PRICES.captionsPerMinute : 0);
    low += each;
    // A version that comes out the wrong size or length is made once more.
    high += each * 1.5;
  }
  if (opts.allowFill && canFillVideo(secs)) {
    // One fill per direction (taller or wider), shared by every shape that way.
    const dirs = new Set(files.filter((f) => !sameShape(srcW, srcH, f.w, f.h)).map((f) => fillDir(srcW, srcH, f.w, f.h)));
    high += dirs.size * (secs * PACK_PRICES.fillVideoPerSecond + PACK_PRICES.soundBack + PACK_PRICES.trim);
  }
  return withMargin(low, high);
}

/** Prices are always a range: the top end allows for a retry or two (at least a quarter more, or 2 cents). */
function withMargin(low: number, high: number): [number, number] {
  return [low, Math.max(high, low * 1.25, low + 0.02)];
}

/** What the quick look writes for posting: one set, shaped per place below. */
export type PostWords = { hook: string; caption: string; hashtags: string[]; title: string };

/** The words to paste with each place's post, cut to what the place allows. */
export function postText(place: PlaceId, w: PostWords | null | undefined): string {
  if (!w) return "";
  const tags = (n: number) => w.hashtags.slice(0, n).map((t) => `#${t.replace(/^#/, "")}`).join(" ");
  const join = (...parts: string[]) => parts.filter(Boolean).join("\n\n");
  switch (place) {
    case "tiktok":
    case "reels":
    case "shorts":
      return join(w.hook, tags(5));
    case "story":
      return w.hook;
    case "igfeed":
    case "facebook":
      return join(w.caption, tags(place === "facebook" ? 3 : 8));
    case "youtube":
      return join(w.title, w.caption, tags(3));
    case "x": {
      const t = tags(2);
      const room = 270 - t.length;
      return join(w.caption.length > room ? `${w.caption.slice(0, room - 1).trimEnd()}…` : w.caption, t);
    }
    case "linkedin":
      return join(w.caption, tags(3));
    case "pinterest":
      return join(w.title, w.caption, tags(5));
  }
}

/** Cleans the quick look's words. */
export function cleanWords(raw: unknown): PostWords | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const s = (v: unknown, n: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, n) : "");
  const hashtags = Array.isArray(r.hashtags)
    ? r.hashtags
        .map((t) => String(t).replace(/[^\p{L}\p{N}_]/gu, ""))
        .filter((t) => t.length > 1)
        .slice(0, 10)
    : [];
  const words = { hook: s(r.hook, 120), caption: s(r.caption, 600), hashtags, title: s(r.title, 100) };
  return words.hook || words.caption ? words : null;
}

/** The quick look's instructions: what must stay in view, and the words to post with it. */
export function lookInstructions(userPrompt: string, kind: "image" | "video"): string {
  return `You are helping a small business post one ${kind} on TikTok, Instagram, YouTube, Facebook, X, LinkedIn and Pinterest. The ${kind === "video" ? "picture is one frame from the video" : "picture is the post"}. It was made from this request:
"""${userPrompt.slice(0, 1200)}"""

1. Find the smallest box that holds everything that must stay in view when the picture is cropped to other shapes: the main people (whole heads and faces), the product, and any words, prices or logo. Ignore empty background.
2. Write the words to post with it, in the language of the request: a short hook (under 12 words), a caption (1 to 3 friendly sentences, no hashtags), up to 8 hashtags without the # sign, and a title (under 70 characters). No real brand, team or famous names unless the request uses them. Don't promise anything about prices or results that the request doesn't say.

The box is four numbers: left edge, top edge, right edge, bottom edge, each a fraction of the picture's width or height from 0 to 1. For example a person filling the left third of the picture is [0.02, 0.1, 0.33, 1].

Reply with JSON only:
{"box": [left, top, right, bottom], "hook": "...", "caption": "...", "hashtags": ["...", ...], "title": "..."}`;
}

/** Reads the quick look's answer. */
export function parseLook(raw: string): { box: Box; words: PostWords | null } | null {
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start === -1 || end <= start) return null;
  try {
    const j = JSON.parse(raw.slice(start, end + 1)) as Record<string, unknown>;
    // Gemini often answers in its own habit: "box_2d" as [top, left, bottom, right] out of 1000.
    const g = Array.isArray(j.box_2d) ? (j.box_2d as unknown[]).flat().map(Number) : null;
    const anyBox = Object.keys(j).find((k) => /box/i.test(k));
    const boxRaw = j.box ?? j.bbox ?? j.bounding_box ?? (g && g.length === 4 ? [g[1], g[0], g[3], g[2]] : anyBox ? j[anyBox] : undefined);
    return { box: cleanBox(boxRaw), words: cleanWords(j) };
  } catch {
    return null;
  }
}

/** A plain file name for a download, e.g. toastyfly-tiktok-1080x1920.mp4 */
export function fileName(f: Pick<PackFile, "w" | "h" | "places">, kind: "image" | "video"): string {
  const who = f.places.length > 2 ? `${f.places[0]}-and-more` : f.places.join("-");
  return `toastyfly-${who}-${f.w}x${f.h}.${kind === "video" ? "mp4" : "jpg"}`;
}

/** Clip My Video: only where the people's heads and faces are, so a crop never cuts anyone off. */
export function peopleInstructions(): string {
  return `The picture is one frame from a talking video (a podcast, vlog, interview or talk).
Find one bounding box that holds the whole head and face of every person in it who is part of the conversation (ignore people far in the background, objects, text and empty space). If nobody is in it, box the middle third of the picture.

Give the box as box_2d: [ymin, xmin, ymax, xmax], each from 0 to 1000 (fractions of the picture's height and width times 1000). For example one person in the middle is about [100, 400, 600, 600], and two people at a table, one on each side, is about [150, 100, 600, 850].

Reply with JSON only, exactly four numbers: {"box_2d": [ymin, xmin, ymax, xmax]}`;
}
