// Small colour helpers for the Brand kit colour picker (no browser needed, so they can be tested).

export type Hsv = { h: number; s: number; v: number }; // h 0-360, s and v 0-1

/** "#ABC", "abc123", " #aabbcc " -> "#aabbcc". Anything else -> "". */
export function cleanHex(input: string): string {
  const t = input.trim().replace(/^#/, "").toLowerCase();
  if (/^[0-9a-f]{3}$/.test(t)) return `#${t.split("").map((c) => c + c).join("")}`;
  if (/^[0-9a-f]{6}$/.test(t)) return `#${t}`;
  return "";
}

export function rgbToHex(r: number, g: number, b: number): string {
  const x = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0");
  return `#${x(r)}${x(g)}${x(b)}`;
}

export function hexToRgb(hex: string): [number, number, number] {
  const h = cleanHex(hex) || "#000000";
  const n = parseInt(h.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
}

export function hexToHsv(hex: string): Hsv {
  const [r, g, b] = hexToRgb(hex).map((x) => x / 255);
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  let h = 0;
  if (d) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return { h, s: max ? d / max : 0, v: max };
}

export function hsvToHex({ h, s, v }: Hsv): string {
  const c = v * s;
  const hh = (((h % 360) + 360) % 360) / 60;
  const x = c * (1 - Math.abs((hh % 2) - 1));
  const [r, g, b] =
    hh < 1 ? [c, x, 0] : hh < 2 ? [x, c, 0] : hh < 3 ? [0, c, x] : hh < 4 ? [0, x, c] : hh < 5 ? [x, 0, c] : [c, 0, x];
  const m = v - c;
  return rgbToHex((r + m) * 255, (g + m) * 255, (b + m) * 255);
}

/** Ready-made colours that work well for small brands, shown as one-tap swatches. */
export const QUICK_COLOURS = [
  "#e53935", "#ff6f61", "#ff3ea5", "#f5a623", "#ffd23f", "#8bc34a",
  "#2e7d32", "#00a39a", "#5ce1e6", "#1f6feb", "#1f3a7a", "#8b3dff",
  "#6d4c41", "#d7b899", "#f4efe6", "#ffffff", "#9e9e9e", "#111111",
];

/** Add a colour to the kit (max 3, no repeats). Editing replaces the one at `at`. */
export function placeColour(colors: string[], hex: string, at?: number, max = 3): string[] {
  const c = cleanHex(hex);
  if (!c) return colors;
  if (at !== undefined && at >= 0 && at < colors.length) return colors.map((x, i) => (i === at ? c : x));
  if (colors.includes(c) || colors.length >= max) return colors;
  return [...colors, c];
}
