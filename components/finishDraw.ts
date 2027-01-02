import { FONT_CSS, type BrandFont } from "@/lib/brand";
import { inkFor, wrapWords } from "@/lib/endcard";
import { blockShow, endingLayout, lineShow, shownWebsite, type EndBlock, type Ending, type TimedLine, type WordPlace, type WordStyle } from "@/lib/finish";
import { wordPop } from "@/lib/bling";
import { drawBling, pushed, type Bling } from "./blingDraw";
import type { Ctx2D, Picture } from "./popDraw";

// Draws the lines and the last screen of "Words and ending". The preview and
// the finished video both use this, so what people watch is what they get.

export type FinishLook = {
  src: { w: number; h: number };
  out: { w: number; h: number };
  lines: TimedLine[];
  style: WordStyle;
  place: WordPlace;
  ending: Ending | null;
  logo: HTMLImageElement | null;
  font: BrandFont;
  bling: Bling;
  /** Words pop in one at a time, or just fade in. */
  popWords: boolean;
};
export type FinishScene = FinishLook & { blocks: EndBlock[] };

const WORDS = `"Inter Tight", "Segoe UI", system-ui, sans-serif`;

function endFont(look: FinishLook, kind: EndBlock["kind"], size: number) {
  const face = FONT_CSS[look.font];
  return kind === "offer" || kind === "name" ? `${face.weight ?? 800} ${size}px ${face.family}` : `${kind === "website" ? 700 : 500} ${size}px ${WORDS}`;
}

/** The words are drawn on a canvas, so the lettering has to be there first. */
export async function finishFontsReady(font: BrandFont): Promise<void> {
  const face = FONT_CSS[font];
  const all = Promise.all([...[500, 700, 800].map((w) => document.fonts.load(`${w} 60px ${WORDS}`, "Abc")), document.fonts.load(`${face.weight ?? 800} 60px ${face.family}`, "Abc")]);
  await Promise.race([all, new Promise((r) => setTimeout(r, 4000))]).catch(() => {});
}

export function finishScene(ctx: Ctx2D, look: FinishLook): FinishScene {
  const measure = (t: string, size: number, kind: EndBlock["kind"]) => {
    ctx.font = endFont(look, kind, size);
    return ctx.measureText(t).width;
  };
  const shape = look.logo ? look.logo.naturalWidth / Math.max(1, look.logo.naturalHeight) : null;
  return { ...look, blocks: look.ending ? endingLayout(look.out, look.ending, shape, measure, FONT_CSS[look.font].upper) : [] };
}

/** One frame: the video with its words, or (with no picture) the ending. */
export function drawFinish(ctx: Ctx2D, s: FinishScene, t: number, picture: Picture | null) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  if (!picture) return drawEnding(ctx, s, t);
  const p = pushed(s.bling, t, s.src.w, s.src.h);
  picture(ctx, p.x, p.y, p.w, p.h, s.out.w, s.out.h);
  drawBling(ctx, s.bling, t, p.z, s.out.w, s.out.h);
  for (const l of s.lines) {
    const show = lineShow(l, t);
    if (show > 0.01) drawLine(ctx, s, l, show, t);
  }
}

function drawLine(ctx: Ctx2D, s: FinishScene, line: TimedLine, show: number, t: number) {
  const text = line.text;
  const { w, h } = s.out;
  const unit = Math.min(w, h) / 1080;
  const tall = h > w;
  const bold = s.style === "bold";
  const words = bold ? text.toLocaleUpperCase() : text;
  const room = w * (tall ? 0.8 : 0.7);
  let size = (bold ? 92 : 64) * unit;
  let lines: string[];
  for (; ; size *= 0.93) {
    ctx.font = `800 ${size}px ${WORDS}`;
    lines = wrapWords(words, room, (x) => ctx.measureText(x).width);
    if (size < 20 * unit || (lines.length <= 2 && lines.every((l) => ctx.measureText(l).width <= room))) break;
  }
  const step = size * 1.16;
  const boxH = step * lines.length + size * 0.7;
  const boxW = Math.max(...lines.map((l) => ctx.measureText(l).width)) + size * 1.1;
  // Under the app's top bar, or above the caption and buttons apps put at the bottom.
  const y = s.place === "top" ? h * (tall ? 0.13 : 0.07) + boxH / 2 : h * (tall ? 0.78 : 0.93) - boxH / 2;
  ctx.save();
  ctx.globalAlpha = show;
  ctx.translate(w / 2, y);
  ctx.scale(0.9 + 0.1 * show, 0.9 + 0.1 * show);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  if (!bold) {
    ctx.fillStyle = s.style === "light" ? "#ffffff" : "rgba(10,10,14,0.82)";
    ctx.beginPath();
    ctx.roundRect(-boxW / 2, -boxH / 2, boxW, boxH, size * 0.42);
    ctx.fill();
  }
  let n = 0;
  lines.forEach((l, i) => {
    const ly = (i - (lines.length - 1) / 2) * step + size * 0.04;
    const put = (x: string, at: number) => {
      if (bold) {
        ctx.lineJoin = "round";
        ctx.strokeStyle = "#000000";
        ctx.lineWidth = size * 0.19;
        ctx.strokeText(x, at, 0);
      }
      ctx.fillStyle = s.style === "light" ? "#0b0b10" : "#ffffff";
      ctx.fillText(x, at, 0);
    };
    if (!s.popWords) {
      ctx.save();
      ctx.translate(0, ly);
      put(l, 0);
      return ctx.restore();
    }
    // Outlined words need a little more air between them.
    const space = ctx.measureText(" ").width + (bold ? size * 0.13 : 0);
    const parts = l.split(" ");
    let x = -(parts.reduce((sum, p) => sum + ctx.measureText(p).width, 0) + space * (parts.length - 1)) / 2;
    for (const word of parts) {
      const w = ctx.measureText(word).width;
      const pop = wordPop(line, n++, t);
      if (pop.show > 0) {
        ctx.save();
        ctx.globalAlpha = show * pop.show;
        ctx.translate(x + w / 2, ly);
        ctx.scale(pop.scale, pop.scale);
        put(word, 0);
        ctx.restore();
      }
      x += w + space;
    }
  });
  ctx.restore();
}

function drawEnding(ctx: Ctx2D, s: FinishScene, t: number) {
  const { w, h } = s.out;
  const e = s.ending;
  if (!e) return;
  const ink = inkFor(e.color);
  ctx.fillStyle = e.color;
  ctx.fillRect(0, 0, w, h);
  // A little depth, so a plain colour doesn't look flat.
  const glow = ctx.createRadialGradient(w / 2, h * 0.4, 0, w / 2, h * 0.4, Math.max(w, h) * 0.75);
  glow.addColorStop(0, "rgba(255,255,255,0.12)");
  glow.addColorStop(1, "rgba(0,0,0,0.14)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);
  s.blocks.forEach((b, i) => {
    const show = blockShow(i, t);
    if (show <= 0) return;
    ctx.save();
    ctx.globalAlpha = show;
    const mid = b.y + b.h / 2;
    ctx.translate(w / 2, mid + (1 - show) * h * 0.02);
    if (b.kind === "offer") ctx.scale(0.85 + 0.15 * show, 0.85 + 0.15 * show);
    if (b.kind === "logo" && s.logo) {
      const lw = (b.h * s.logo.naturalWidth) / Math.max(1, s.logo.naturalHeight);
      ctx.beginPath();
      ctx.roundRect(-lw / 2, -b.h / 2, lw, b.h, b.h * 0.08);
      ctx.clip();
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(s.logo, -lw / 2, -b.h / 2, lw, b.h);
    } else {
      ctx.font = endFont(s, b.kind, b.size);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      if (b.kind === "website") {
        const text = shownWebsite(e.website);
        const bw = ctx.measureText(text).width + b.size * 1.7;
        ctx.fillStyle = ink;
        ctx.beginPath();
        ctx.roundRect(-bw / 2, -b.h / 2, bw, b.h, b.h / 2);
        ctx.fill();
        ctx.fillStyle = e.color;
        ctx.fillText(text, 0, b.size * 0.04);
      } else {
        ctx.fillStyle = ink;
        const step = b.size * 1.1;
        b.lines.forEach((l, j) => ctx.fillText(l, 0, (j - (b.lines.length - 1) / 2) * step));
      }
    }
    ctx.restore();
  });
}
