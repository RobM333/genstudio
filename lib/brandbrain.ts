// The Brand brain: one memory of each user's brand, used by every feature.
//
// It builds on the Brand kit (name, colours, style, voice, pictures) and adds:
// - Learning the brand from the user's website (free to read; an optional
//   tiny AI step suggests the style, tone and audience).
// - Picking the brand colours from the user's logo, in the browser, for free.
// - Remembering standing wishes. Saying "remember: always on a wooden table"
//   in the chat saves it. And when someone asks for the same kind of change on
//   two different results (say "brighter" twice), it offers to remember it.
//   Nothing is remembered without a yes, and every note can be removed.
//
// This file is plain logic with no storage or network, so it can be tested.

import { checkPrompt } from "./safety";
import { MAX_NOTES } from "./brand";

export type BrainNote = { id: string; text: string; from: "you" | "learned"; at: number; taste?: TasteCode };
/** What the brain has noticed: which results each kind of change was asked for on, and offers turned down. */
export type Brain = { notes: BrainNote[]; tally: Partial<Record<TasteCode, string[]>>; skipped: TasteCode[] };
export const EMPTY_BRAIN: Brain = { notes: [], tally: {}, skipped: [] };

export type TasteCode =
  | "brighter"
  | "moodier"
  | "warmer"
  | "cooler"
  | "simpler"
  | "vibrant"
  | "muted"
  | "closer"
  | "wider"
  | "natural"
  | "calmer"
  | "livelier"
  | "logo";

type Taste = { code: TasteCode; label: string; note: string; match: RegExp; opposite?: TasteCode; videoOnly?: boolean };

/** Kinds of change that are about taste (not one-off mistakes), so they're worth remembering. */
export const TASTES: Taste[] = [
  { code: "brighter", label: "a brighter look", note: "bright, well-lit look", match: /\b(brighter|lighter|more light|too dark|less dark|lighten)\b/i, opposite: "moodier" },
  { code: "moodier", label: "a darker, moodier look", note: "darker, moodier light", match: /\b(darker|moodier|more moody|more dramatic light|too bright)\b/i, opposite: "brighter" },
  { code: "warmer", label: "warmer colours", note: "warm, golden colours and light", match: /\b(warmer|more golden|golden light|too cold|too blue)\b/i, opposite: "cooler" },
  { code: "cooler", label: "cooler colours", note: "cool, crisp colours", match: /\b(cooler (colou?rs?|tones?|light)|colder|too warm|too orange|too yellow)\b/i, opposite: "warmer" },
  { code: "simpler", label: "simpler, less busy scenes", note: "simple, uncluttered scenes with lots of space", match: /\b(simpler|cleaner|less busy|too busy|too cluttered|less clutter|more minimal|minimalist|more space)\b/i },
  { code: "vibrant", label: "bolder colours", note: "bold, vibrant colours", match: /\b(more colou?rful|more vibrant|bolder colou?rs?|brighter colou?rs?|more saturated|too dull|too plain|more pop)\b/i, opposite: "muted" },
  { code: "muted", label: "softer colours", note: "soft, muted colours", match: /\b(more muted|less saturated|softer colou?rs?|too saturated|too garish|too loud)\b/i, opposite: "vibrant" },
  { code: "closer", label: "closer framing", note: "the subject close up, filling the frame", match: /\b(closer|zoom in|tighter shot|bigger in (the )?frame|too far away)\b/i, opposite: "wider" },
  { code: "wider", label: "wider framing", note: "wider framing that shows the setting", match: /\b(wider|zoom out|further away|pull back|too close)\b/i, opposite: "closer" },
  { code: "natural", label: "a more natural, real look", note: "a natural, true-to-life look, never glossy or plastic", match: /\b(more real(istic)?|less fake|too fake|looks? (fake|plastic|too ai)|more natural|less glossy|too glossy|too polished)\b/i },
  { code: "calmer", label: "slower, calmer movement", note: "slow, calm camera moves", match: /\b(slower|calmer|too fast|less (camera )?movement|less shaky)\b/i, opposite: "livelier", videoOnly: true },
  { code: "livelier", label: "a livelier pace", note: "a lively, energetic pace", match: /\b(faster|more energy|more energetic|too slow|more dynamic|livelier)\b/i, opposite: "calmer", videoOnly: true },
  { code: "logo", label: "the logo easier to see", note: "the logo clearly visible", match: /\b(logo (bigger|larger|more visible|easier to see|too small)|bigger logo|larger logo|show (the |my )?logo)\b/i },
];

export const tasteByCode = (c: TasteCode) => TASTES.find((t) => t.code === c)!;

/** The kinds of taste a change request is about. */
export function tastesIn(text: string): TasteCode[] {
  const t = text.slice(0, 500);
  return TASTES.filter((x) => x.match.test(t)).map((x) => x.code);
}

/** How many different results need the same kind of change before we offer to remember it. */
export const OFFER_AFTER = 2;

/**
 * Notes one change request. Returns the updated brain, and a taste worth
 * offering to remember when it has now come up on enough different results.
 */
export function noteChange(brain: Brain, text: string, resultId: string): { brain: Brain; offer?: TasteCode } {
  const codes = tastesIn(text);
  if (!codes.length) return { brain };
  const tally = { ...brain.tally };
  let offer: TasteCode | undefined;
  for (const c of codes) {
    const seen = [...new Set([...(tally[c] ?? []), resultId])].slice(-6);
    tally[c] = seen;
    const known = brain.notes.some((n) => n.taste === c);
    if (!offer && seen.length >= OFFER_AFTER && !known && !brain.skipped.includes(c)) offer = c;
  }
  return { brain: { ...brain, tally }, offer };
}

/** Adds a note, replacing an opposite taste ("brighter" replaces "moodier") and any same note. */
export function addNote(brain: Brain, text: string, from: BrainNote["from"], taste?: TasteCode, now = Date.now()): Brain {
  const clean = text.replace(/\s+/g, " ").trim().slice(0, 120);
  if (!clean) return brain;
  const opposite = taste ? tasteByCode(taste).opposite : undefined;
  const keep = brain.notes.filter((n) => n.text.toLowerCase() !== clean.toLowerCase() && (!taste || (n.taste !== taste && n.taste !== opposite)));
  const note: BrainNote = { id: `${now.toString(36)}-${Math.random().toString(36).slice(2, 7)}`, text: clean, from, at: now, taste };
  const tally = { ...brain.tally };
  if (taste) delete tally[taste];
  return { ...brain, tally, notes: [...keep, note].slice(-MAX_NOTES) };
}

export function removeNote(brain: Brain, id: string): Brain {
  return { ...brain, notes: brain.notes.filter((n) => n.id !== id) };
}

export function skipTaste(brain: Brain, taste: TasteCode): Brain {
  const tally = { ...brain.tally };
  delete tally[taste];
  return { ...brain, tally, skipped: [...new Set([...brain.skipped, taste])] };
}

/** A brain read back from storage, cleaned. */
export function cleanBrain(b: unknown): Brain {
  if (!b || typeof b !== "object") return EMPTY_BRAIN;
  const o = b as Partial<Brain>;
  const codes = new Set(TASTES.map((t) => t.code));
  const notes = (Array.isArray(o.notes) ? o.notes : [])
    .filter((n) => n && typeof n.text === "string" && n.text.trim() && typeof n.id === "string")
    .map((n) => ({ id: n.id, text: n.text.slice(0, 120), from: n.from === "learned" ? ("learned" as const) : ("you" as const), at: Number(n.at) || 0, taste: n.taste && codes.has(n.taste) ? n.taste : undefined }))
    .slice(-MAX_NOTES);
  const tally: Brain["tally"] = {};
  for (const [k, v] of Object.entries(o.tally ?? {})) if (codes.has(k as TasteCode) && Array.isArray(v)) tally[k as TasteCode] = v.map(String).slice(-6);
  const skipped = (Array.isArray(o.skipped) ? o.skipped : []).filter((c) => codes.has(c));
  return { notes, tally, skipped };
}

/**
 * "Remember: always on a wooden table", "From now on, use warm light",
 * "Always keep the logo top left". Returns the wish in plain words, or null
 * when the message isn't asking us to remember something.
 */
export function rememberWish(text: string): { note: string; ok: boolean; reason?: string } | null {
  const t = text.trim();
  const m = /^(?:please\s+)?(?:can you\s+|could you\s+)?(remember\s*:|remember\s+(?:that|this)\s*:?|remember(?=\s+(?:to|i|we|my|always)\b)|from now on|going forward|in (?:the )?future|always)\s*[,:\-–]?\s*(.*)$/is.exec(t);
  if (!m) return null;
  let rest = m[2].trim();
  // "remember that I always want warm light" -> "warm light"; "always use warm light" -> "use warm light".
  rest = rest.replace(/^(?:i|we)\s+(?:always\s+)?(?:want|like|prefer|need)\s+(?:it\s+)?(?:to\s+be\s+)?/i, "");
  rest = rest.replace(/^(?:to\s+)?(?:always\s+)?/i, "");
  rest = rest.replace(/[.!\s]+$/, "");
  if (/^always$/i.test(m[1]) && rest.split(/\s+/).length < 2) return null;
  if (rest.length < 3) return { note: "", ok: false, reason: "Tell me what to remember, like “remember: always show the product on a wooden table”." };
  const note = rest.charAt(0).toLowerCase() + rest.slice(1, 120);
  const safe = checkPrompt(note);
  if (!safe.ok) return { note, ok: false, reason: safe.reason };
  return { note, ok: true };
}

// ---------- Learning the brand from a website (no AI) ----------

export type SiteBrand = { name?: string; description?: string; colors: string[]; text: string; logo?: string };

const decode = (s: string) =>
  s
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/\s+/g, " ")
    .trim();

function meta(html: string, key: string): string {
  const re = new RegExp(`<meta[^>]+(?:name|property)=["']${key}["'][^>]*>`, "i");
  const tag = re.exec(html)?.[0];
  const content = tag ? /content=["']([^"']*)["']/i.exec(tag)?.[1] : undefined;
  return content ? decode(content) : "";
}

const hex6 = (h: string): string | null => {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(h.trim());
  if (!m) return null;
  const v = m[1].length === 3 ? m[1].split("").map((c) => c + c).join("") : m[1];
  return `#${v.toLowerCase()}`;
};

const rgbOf = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255] as const;
};

/** How colourful a colour is (0 grey to 1 full colour). Greys, near-white and near-black aren't brand colours. */
function chroma(r: number, g: number, b: number): number {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  return max === 0 ? 0 : (max - min) / 255;
}

const near = (a: readonly number[], b: readonly number[]) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) < 90;

/** The most used, clearly different, colourful colours from a list of [colour, weight]. */
function topColors(counts: Map<string, number>, first: string[] = [], max = 3): string[] {
  const out: string[] = [];
  const push = (hex: string) => {
    const rgb = rgbOf(hex);
    if (chroma(...rgb) < 0.25) return;
    if (out.some((o) => near(rgbOf(o), rgb))) return;
    out.push(hex);
  };
  for (const f of first) push(f);
  for (const [hex] of [...counts.entries()].sort((a, b) => b[1] - a[1])) {
    if (out.length >= max) break;
    push(hex);
  }
  return out.slice(0, max);
}

/** Reads a brand's name, description, colours and some words from its home page. */
export function readBrandPage(html: string, pageUrl: string): SiteBrand {
  const head = html.slice(0, 400_000);
  const title = decode(/<title[^>]*>([^<]*)<\/title>/i.exec(head)?.[1] ?? "");
  const site = meta(head, "og:site_name") || meta(head, "application-name");
  const name = (site || title.split(/\s[|\-–—:·]\s/)[0] || "").slice(0, 60).trim() || undefined;
  const description = (meta(head, "description") || meta(head, "og:description")).slice(0, 400) || undefined;

  const theme = [meta(head, "theme-color"), meta(head, "msapplication-TileColor")].map((c) => hex6(c)).filter((c): c is string => Boolean(c));
  const counts = new Map<string, number>();
  const styles = [...head.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]).join("\n") + [...head.matchAll(/style=["']([^"']*)["']/gi)].map((m) => m[1]).join("\n");
  for (const m of styles.matchAll(/#([0-9a-f]{6}|[0-9a-f]{3})\b/gi)) {
    const h = hex6(m[1]);
    if (h) counts.set(h, (counts.get(h) ?? 0) + 1);
  }
  for (const m of styles.matchAll(/rgba?\(\s*(\d{1,3})[,\s]+(\d{1,3})[,\s]+(\d{1,3})/gi)) {
    const [r, g, b] = [m[1], m[2], m[3]].map((x) => Math.min(255, Number(x)));
    const h = `#${[r, g, b].map((x) => x.toString(16).padStart(2, "0")).join("")}`;
    counts.set(h, (counts.get(h) ?? 0) + 1);
  }
  const colors = topColors(counts, theme);

  const body = head
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<(nav|footer|header)[\s\S]*?<\/\1>/gi, " ");
  const bits = [...body.matchAll(/<(h1|h2|h3|p|li)[^>]*>([\s\S]*?)<\/\1>/gi)]
    .map((m) => decode(m[2].replace(/<[^>]+>/g, " ")))
    .filter((x) => x.length > 3);
  const text = [title, description, ...bits].filter(Boolean).join("\n").slice(0, 2500);

  let logo: string | undefined;
  const icon = /<link[^>]+rel=["'][^"']*(apple-touch-icon|icon)[^"']*["'][^>]*>/i.exec(head)?.[0];
  const href = icon ? /href=["']([^"']+)["']/i.exec(icon)?.[1] : undefined;
  const og = meta(head, "og:image");
  for (const cand of [og, href]) {
    if (!cand) continue;
    try {
      const u = new URL(decode(cand), pageUrl);
      if (u.protocol === "https:") {
        logo = u.toString();
        break;
      }
    } catch {
      // skip a bad address
    }
  }
  return { name, description, colors, text, logo };
}

/** Instructions for the small AI step that reads the website's words. */
export function brandReadInstructions(): string {
  return `You read a small business's or creator's website text and describe their brand for an AI picture and video app.
Reply with JSON only: {"business":"...","style":"...","tone":"...","audience":"...","music":"..."}
- "business": what they sell or make, in at most 15 plain words.
- "style": the visual style their pictures and videos should have, at most 20 words (light, colours, setting, mood). Only describe a look, never name other brands or real people.
- "tone": how they talk, at most 12 words (for example "warm, friendly and a bit cheeky").
- "audience": who it is for, at most 12 words.
- "music": a fitting instrumental music feel for their ads, at most 8 words.
If the text says too little for a field, give "" for it. Never invent prices, claims or awards.`;
}

export type BrandGuess = { business?: string; style?: string; tone?: string; audience?: string; music?: string };

/** Reads the AI's reply, keeping only short, safe fields. */
export function parseBrandGuess(raw: string): BrandGuess | null {
  const m = /\{[\s\S]*\}/.exec(raw);
  if (!m) return null;
  try {
    const j = JSON.parse(m[0]) as Record<string, unknown>;
    const out: BrandGuess = {};
    const lim: Record<keyof BrandGuess, number> = { business: 160, style: 160, tone: 120, audience: 120, music: 80 };
    for (const k of Object.keys(lim) as (keyof BrandGuess)[]) {
      const v = typeof j[k] === "string" ? (j[k] as string).replace(/\s+/g, " ").trim().slice(0, lim[k]) : "";
      if (v && checkPrompt(v).ok) out[k] = v;
    }
    return Object.keys(out).length ? out : null;
  } catch {
    return null;
  }
}

// ---------- Colours from a logo picture (runs in the browser) ----------

/** The main brand colours in a picture's pixels (RGBA), skipping see-through, grey, near-white and near-black. */
export function colorsFromPixels(px: ArrayLike<number>, max = 3): string[] {
  const counts = new Map<string, number>();
  for (let i = 0; i + 3 < px.length; i += 4) {
    if (px[i + 3] < 200) continue;
    // Round to steps of 32 so similar shades count together.
    const q = (v: number) => Math.min(255, Math.round(v / 32) * 32);
    const r = q(px[i]),
      g = q(px[i + 1]),
      b = q(px[i + 2]);
    const h = `#${[r, g, b].map((x) => Math.min(255, x).toString(16).padStart(2, "0")).join("")}`;
    counts.set(h, (counts.get(h) ?? 0) + 1);
  }
  return topColors(counts, [], max);
}
