import { captionGroups, FEELS, HOOK_SECONDS, hookScale, layoutFor, spokenIndex, zoomAt, type CaptionGroup, type Feel, type Layout, type Phrase, type PopSwitches, type Zoom } from "@/lib/pop";
import type { ViewBox } from "@/lib/clips";

// Draws one frame of a "Make it pop" video. The preview and the finished video
// both use this, so what the person watches is exactly what they get.

export type Ctx2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
/** Puts part of the video's picture (in the video's own pixels) onto the canvas. */
export type Picture = (ctx: Ctx2D, sx: number, sy: number, sw: number, sh: number, dw: number, dh: number) => void;

export type Look = {
  feel: Feel;
  switches: PopSwitches;
  hook: string;
  phrases: Phrase[];
  zooms: Zoom[];
  src: { w: number; h: number };
  out: { w: number; h: number };
  face: ViewBox | null;
};
export type Scene = Look & { layout: Layout; groups: CaptionGroup[]; unit: number };

const FONT = `"Inter Tight", "Segoe UI", system-ui, sans-serif`;
const font = (size: number) => `800 ${size}px ${FONT}`;

/** The words are drawn on a canvas, so their font has to be there first. */
export async function fontsReady(): Promise<void> {
  await Promise.race([document.fonts.load(font(60), "Make it pop"), new Promise((r) => setTimeout(r, 4000))]).catch(() => {});
}

const shown = (text: string, upper: boolean) => (upper ? text.toLocaleUpperCase().replace(/[.,;:]+$/, "") : text);

/** Everything that stays the same from frame to frame, worked out once. */
export function sceneFor(ctx: Ctx2D, look: Look): Scene {
  const f = FEELS[look.feel];
  const unit = Math.min(look.out.w, look.out.h) / 1080;
  ctx.font = font(f.size * unit);
  const gap = f.size * unit * 0.28;
  const groups = captionGroups(look.phrases, f.maxWords, look.out.w * (look.out.h > look.out.w ? 0.86 : 0.7), (t) => ctx.measureText(shown(t, f.upper)).width + gap);
  return { ...look, unit, groups, layout: layoutFor(look.src.w, look.src.h, look.out, look.face) };
}

export function drawFrame(ctx: Ctx2D, s: Scene, t: number, picture: Picture) {
  const { w, h } = s.out;
  const { crop, focus } = s.layout;
  const z = s.switches.zooms ? zoomAt(t, s.zooms, s.feel) : 1;
  const sw = crop.w / z;
  const sh = crop.h / z;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  picture(ctx, crop.x + (crop.w - sw) * focus.x, crop.y + (crop.h - sh) * focus.y, sw, sh, w, h);
  if (s.switches.captions) drawCaption(ctx, s, t);
  if (s.switches.hook && s.hook && t < HOOK_SECONDS) drawHook(ctx, s, t);
}

function drawCaption(ctx: Ctx2D, s: Scene, t: number) {
  const g = s.groups.find((x) => t >= x.start && t < x.end);
  if (!g) return;
  const f = FEELS[s.feel];
  const on = spokenIndex(g, t);
  const texts = g.words.map((w) => shown(w.text, f.upper));
  let size = f.size * s.unit;
  ctx.font = font(size);
  let gap = size * 0.28;
  const total = () => texts.reduce((n, x) => n + ctx.measureText(x).width, 0) + gap * (texts.length - 1);
  const room = s.out.w * 0.88;
  if (total() > room) {
    size *= room / total();
    ctx.font = font(size);
    gap = size * 0.28;
  }
  const full = total();
  const y = s.layout.captionY * s.out.h;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  if (s.feel === "clean") {
    ctx.fillStyle = "rgba(10,10,14,0.72)";
    ctx.beginPath();
    ctx.roundRect(s.out.w / 2 - full / 2 - size * 0.45, y - size * 0.82, full + size * 0.9, size * 1.64, size * 0.4);
    ctx.fill();
  }
  let x = s.out.w / 2 - full / 2;
  const centres = texts.map((text) => {
    const w = ctx.measureText(text).width;
    const c = x + w / 2;
    x += w + gap;
    return c;
  });
  // The word being said goes on last, so its neighbours never cover it.
  const order = texts.map((_, i) => i).filter((i) => i !== on);
  if (on >= 0) order.push(on);
  for (const i of order) {
    const active = i === on;
    const pop = active && s.feel !== "clean" ? 1 + 0.1 * Math.min(1, Math.max(0, (t - g.words[i].start) / 0.08)) : 1;
    ctx.font = font(size * pop);
    if (s.feel === "clean") ctx.fillStyle = i <= on ? "#ffffff" : "rgba(255,255,255,0.5)";
    else {
      ctx.strokeStyle = "#000";
      ctx.lineWidth = size * 0.19;
      ctx.strokeText(texts[i], centres[i], y);
      ctx.fillStyle = active ? f.spoken : "#ffffff";
    }
    ctx.fillText(texts[i], centres[i], y);
  }
}

/** The opening line in at most two lines, as big as fits. */
function hookLines(ctx: Ctx2D, s: Scene): { lines: string[]; size: number } {
  const words = s.hook.split(" ");
  const room = s.out.w * (s.out.h > s.out.w ? 0.8 : 0.6);
  for (let size = (s.feel === "clean" ? 62 : 74) * s.unit; ; size *= 0.93) {
    ctx.font = font(size);
    const wide = (x: string[]) => ctx.measureText(x.join(" ")).width;
    if (wide(words) <= room) return { lines: [words.join(" ")], size };
    let best = 1;
    for (let i = 1; i < words.length; i++) if (Math.max(wide(words.slice(0, i)), wide(words.slice(i))) < Math.max(wide(words.slice(0, best)), wide(words.slice(best)))) best = i;
    const lines = words.length > 1 ? [words.slice(0, best), words.slice(best)] : [words];
    if (Math.max(...lines.map(wide)) <= room || size < 20 * s.unit) return { lines: lines.map((l) => l.join(" ")), size };
  }
}

function drawHook(ctx: Ctx2D, s: Scene, t: number) {
  const k = hookScale(t);
  if (k <= 0.01) return;
  const { lines, size } = hookLines(ctx, s);
  ctx.font = font(size);
  const w = Math.max(...lines.map((l) => ctx.measureText(l).width)) + size * 1.1;
  const line = size * 1.16;
  const h = line * lines.length + size * 0.7;
  const dark = s.feel === "clean";
  ctx.save();
  ctx.translate(s.out.w / 2, s.layout.hookY * s.out.h);
  ctx.rotate((FEELS[s.feel].tilt * Math.PI) / 180);
  ctx.scale(k, k);
  ctx.fillStyle = dark ? "rgba(10,10,14,0.82)" : "#ffffff";
  ctx.beginPath();
  ctx.roundRect(-w / 2, -h / 2, w, h, size * 0.42);
  ctx.fill();
  ctx.fillStyle = dark ? "#ffffff" : "#0b0b10";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  lines.forEach((l, i) => ctx.fillText(l, 0, (i - (lines.length - 1) / 2) * line + size * 0.04));
  ctx.restore();
}
