// The brand kit: a brand name, up to three colours, a few style words, a
// preferred voice and a small library of the user's own pictures (product,
// logo, people who agreed, style). Saved once in the browser and reused in
// every project, so ads and pictures stay on brand without re-uploading.

import { checkPrompt } from "./safety";

/**
 * What the Brand brain knows about a brand, as words. The look parts (name,
 * colours, style, things to avoid, remembered notes) go into picture and video
 * prompts; the writing parts (who it's for, how the brand talks) go to the
 * planners that write voiceovers, captions and end cards.
 */
export type BrandInfo = {
  name?: string;
  colors?: string[];
  style?: string;
  website?: string;
  audience?: string; // who the brand is for
  tone?: string; // how the brand talks
  avoid?: string; // never show or say
  music?: string; // the music feel for ads
  font?: BrandFont; // the lettering on end cards
  notes?: string[]; // things the Brand brain remembers ("always on a wooden table")
};

export const BRAND_FONTS = ["modern", "bold", "elegant", "friendly"] as const;
export type BrandFont = (typeof BRAND_FONTS)[number];
export const FONT_LABELS: Record<BrandFont, string> = { modern: "Modern", bold: "Bold", elegant: "Elegant", friendly: "Friendly" };
/** The CSS font for each choice (all loaded in globals.css). Weight is fixed for one-weight fonts. */
export const FONT_CSS: Record<BrandFont, { family: string; weight?: number; upper?: boolean }> = {
  modern: { family: '"Inter Tight", ui-sans-serif, system-ui, sans-serif' },
  bold: { family: '"Anton", "Inter Tight", ui-sans-serif, sans-serif', weight: 400, upper: true },
  elegant: { family: '"DM Serif Display", Georgia, serif', weight: 400 },
  friendly: { family: '"Fredoka", "Inter Tight", ui-rounded, sans-serif', weight: 600 },
};
export const MAX_NOTES = 8;

const NAMED: [string, number, number, number][] = [
  ["black", 0, 0, 0], ["charcoal", 54, 54, 54], ["grey", 128, 128, 128], ["silver", 192, 192, 192], ["white", 255, 255, 255],
  ["cream", 245, 238, 220], ["beige", 222, 205, 170], ["brown", 120, 72, 40], ["tan", 196, 154, 108],
  ["red", 210, 35, 40], ["burgundy", 120, 20, 40], ["coral", 250, 120, 95], ["pink", 245, 160, 190], ["hot pink", 235, 50, 140],
  ["orange", 245, 130, 30], ["peach", 250, 200, 160], ["gold", 212, 175, 55], ["yellow", 250, 215, 40], ["mustard", 200, 160, 40],
  ["lime green", 160, 210, 60], ["green", 40, 150, 70], ["forest green", 30, 85, 50], ["olive", 120, 125, 60], ["mint", 170, 230, 200], ["sage", 160, 180, 145],
  ["teal", 0, 128, 128], ["turquoise", 60, 205, 200], ["sky blue", 120, 190, 235], ["blue", 40, 100, 220], ["royal blue", 50, 70, 190], ["navy", 20, 35, 80],
  ["lavender", 190, 170, 230], ["purple", 120, 60, 170], ["plum", 100, 40, 90],
];

/** The nearest plain colour name for a hex colour, so image models understand it. */
export function colorName(hex: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return "";
  const n = parseInt(m[1], 16);
  const r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  let best = NAMED[0][0];
  let dist = Infinity;
  for (const [name, R, G, B] of NAMED) {
    const d = (r - R) ** 2 * 0.3 + (g - G) ** 2 * 0.59 + (b - B) ** 2 * 0.11;
    if (d < dist) {
      dist = d;
      best = name;
    }
  }
  return best;
}

/** Plain, safe text from a user's field: one line, cut to length, dropped if it fails the safety check. */
function field(v: unknown, max: number): string {
  const t = typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "";
  return t && checkPrompt(t).ok ? t : "";
}

export function cleanBrand(b: unknown): BrandInfo | undefined {
  if (!b || typeof b !== "object") return undefined;
  const o = b as Record<string, unknown>;
  const name = typeof o.name === "string" ? o.name.replace(/\s+/g, " ").trim().slice(0, 60) : "";
  const colors = Array.isArray(o.colors) ? o.colors.map(String).filter((c) => /^#[0-9a-f]{6}$/i.test(c)).slice(0, 3) : [];
  const style = typeof o.style === "string" ? o.style.replace(/\s+/g, " ").trim().slice(0, 160) : "";
  const audience = field(o.audience, 120);
  const tone = field(o.tone, 120);
  const avoid = field(o.avoid, 120);
  const music = field(o.music, 80);
  const font = BRAND_FONTS.find((f) => f === o.font);
  const notes = (Array.isArray(o.notes) ? o.notes : []).map((n) => field(n, 120)).filter(Boolean).slice(0, MAX_NOTES);
  if (!name && !colors.length && !style && !audience && !tone && !avoid && !music && !notes.length) return undefined;
  const out: BrandInfo = { name: name || undefined, colors: colors.length ? colors : undefined, style: style || undefined };
  // The Brand brain's extras, only when given.
  if (audience) out.audience = audience;
  if (tone) out.tone = tone;
  if (avoid) out.avoid = avoid;
  if (music) out.music = music;
  if (font) out.font = font;
  if (notes.length) out.notes = notes;
  return out;
}

/** One line describing the brand, for planners and picture prompts. */
export function brandLine(b?: BrandInfo): string {
  if (!b) return "";
  const parts: string[] = [];
  if (b.name) parts.push(`Brand name: ${b.name}`);
  const names = [...new Set((b.colors ?? []).map(colorName).filter(Boolean))];
  if (names.length) parts.push(`brand colours: ${names.join(", ")}`);
  if (b.style) parts.push(`brand style: ${b.style}`);
  const notes = (b.notes ?? []).filter(Boolean).slice(0, MAX_NOTES);
  if (notes.length) parts.push(`always: ${notes.join("; ")}`);
  // "Never show" is left out here on purpose: picture models often draw a thing they're told not to.
  // It goes to the AI planners instead (brandVoiceLine), which handle "never".
  return parts.join("; ");
}

/** How the brand talks and who it talks to, for the planners that write voiceovers, captions and end cards. */
export function brandVoiceLine(b?: BrandInfo): string {
  if (!b) return "";
  const parts: string[] = [];
  if (b.audience) parts.push(`it is for ${b.audience}`);
  if (b.tone) parts.push(`it talks like this: ${b.tone}`);
  if (b.avoid) parts.push(`never say or show: ${b.avoid}`);
  return parts.join("; ");
}
