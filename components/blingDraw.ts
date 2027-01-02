import { brightSpots, flashAt, glintAt, glintsFrom, glintTimes, pushAt, steadySpots, SWEEP_SECONDS, type Glint, type Mood } from "@/lib/bling";
import type { Ctx2D } from "./popDraw";

// Draws the light effects over a video's picture, and finds the shiny spots to
// put them on. Everything is worked out from the time, so the preview and the
// finished video match exactly.

/** Looks at small copies of the video to find where light would really catch. Free: it never leaves the browser. */
export async function findGlints(src: string, seconds: number): Promise<Glint[]> {
  const v = document.createElement("video");
  try {
    v.muted = true;
    v.preload = "auto";
    v.src = src;
    const wait = (event: string) =>
      new Promise<void>((ok, no) => {
        const t = setTimeout(() => no(new Error(event)), 8000);
        v.addEventListener(event, () => (clearTimeout(t), ok()), { once: true });
      });
    await wait("loadeddata");
    const k = 180 / Math.max(v.videoWidth, v.videoHeight);
    const c = document.createElement("canvas");
    c.width = Math.max(8, Math.round(v.videoWidth * k));
    c.height = Math.max(8, Math.round(v.videoHeight * k));
    const ctx = c.getContext("2d", { willReadFrequently: true })!;
    const looks = [];
    for (const t of glintTimes(seconds)) {
      // As the glint starts to show, and as it fades.
      const seen = [];
      for (const when of [t + 0.15, Math.min(t + 0.6, seconds - 0.02)]) {
        const moved = wait("seeked");
        v.currentTime = when;
        await moved;
        ctx.drawImage(v, 0, 0, c.width, c.height);
        seen.push(brightSpots(ctx.getImageData(0, 0, c.width, c.height).data, c.width, c.height, 6));
      }
      looks.push({ t, spots: steadySpots(seen[0], seen[1]) });
    }
    return glintsFrom(looks);
  } catch {
    return []; // no glints is fine: the sweep still works
  } finally {
    v.removeAttribute("src");
    v.load();
  }
}

export type Bling = { mood: Mood; push: boolean; seconds: number; glints: Glint[]; sweeps: number[]; flashes: number[] };

/** Where a spot in the video is on screen once the picture is pushed in. */
const at = (v: number, z: number, full: number) => ((v - 0.5) * z + 0.5) * full;

/** The part of the source to show, for the push-in. */
export function pushed(b: Bling, t: number, w: number, h: number): { z: number; x: number; y: number; w: number; h: number } {
  const z = pushAt(t, b.seconds, b.flashes, b.push);
  return { z, w: w / z, h: h / z, x: (w - w / z) / 2, y: (h - h / z) / 2 };
}

const sprites = new Map<string, HTMLCanvasElement>();
function sprite(name: string, size: number, paint: (c: CanvasRenderingContext2D, s: number) => void): HTMLCanvasElement {
  const have = sprites.get(name);
  if (have) return have;
  const c = document.createElement("canvas");
  c.width = c.height = size;
  paint(c.getContext("2d")!, size);
  sprites.set(name, c);
  return c;
}

const star = () =>
  sprite("star", 512, (c, s) => {
    const m = s / 2;
    c.globalCompositeOperation = "lighter";
    const halo = c.createRadialGradient(m, m, 0, m, m, m * 0.42);
    halo.addColorStop(0, "rgba(255,255,255,0.95)");
    halo.addColorStop(0.16, "rgba(255,250,235,0.5)");
    halo.addColorStop(1, "rgba(255,240,210,0)");
    c.fillStyle = halo;
    c.fillRect(0, 0, s, s);
    // Four long thin points and four short ones.
    for (let i = 0; i < 8; i++) {
      const long = i % 2 === 0;
      const len = m * (long ? 0.98 : 0.36);
      const wide = m * (long ? 0.03 : 0.022);
      c.save();
      c.translate(m, m);
      c.rotate((i * Math.PI) / 4);
      const g = c.createLinearGradient(0, 0, len, 0);
      g.addColorStop(0, "rgba(255,255,255,1)");
      g.addColorStop(0.35, "rgba(255,252,240,0.75)");
      g.addColorStop(1, "rgba(255,245,225,0)");
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(0, -wide);
      c.quadraticCurveTo(len * 0.2, -wide * 0.5, len, 0);
      c.quadraticCurveTo(len * 0.2, wide * 0.5, 0, wide);
      c.fill();
      c.restore();
    }
  });
const speck = () =>
  sprite("speck", 64, (c, s) => {
    const g = c.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    g.addColorStop(0, "rgba(255,236,190,1)");
    g.addColorStop(0.3, "rgba(255,214,140,0.55)");
    g.addColorStop(1, "rgba(255,190,100,0)");
    c.fillStyle = g;
    c.fillRect(0, 0, s, s);
  });

/** The same "random" number every time, so every frame agrees. */
const rnd = (i: number, k: number) => {
  const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return x - Math.floor(x);
};

/** The light, over the picture and under the words. */
export function drawBling(ctx: Ctx2D, b: Bling, t: number, z: number, w: number, h: number) {
  if (b.mood === "none") return;
  const unit = Math.min(w, h);
  ctx.save();
  ctx.globalCompositeOperation = "screen";
  for (const s of b.sweeps) {
    const x = (t - s) / SWEEP_SECONDS;
    if (x <= 0 || x >= 1) continue;
    // A slanted band of light that crosses from left to right.
    const eased = x * x * (3 - 2 * x);
    const band = unit * 0.5;
    const reach = w / 2 + band + h * 0.18;
    ctx.save();
    ctx.translate(w / 2 + (eased * 2 - 1) * reach, h / 2);
    ctx.rotate(0.32);
    const g = ctx.createLinearGradient(-band, 0, band, 0);
    g.addColorStop(0, "rgba(255,255,255,0)");
    g.addColorStop(0.38, "rgba(255,252,245,0.24)");
    g.addColorStop(0.5, "rgba(255,255,255,0.72)");
    g.addColorStop(0.62, "rgba(255,252,245,0.24)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(-band, -h, band * 2, h * 2);
    ctx.restore();
  }
  if (b.mood === "glow") {
    const breathe = 0.5 + 0.5 * Math.sin(t * 1.1);
    for (const [gx, gy, r, a] of [
      [1.02 - 0.06 * Math.sin(t * 0.4), 0.06, 1.25, 0.82 + 0.16 * breathe],
      [-0.05 + 0.05 * Math.sin(t * 0.3), 0.82, 0.95, 0.5 + 0.14 * (1 - breathe)],
    ]) {
      const g = ctx.createRadialGradient(gx * w, gy * h, 0, gx * w, gy * h, r * unit);
      g.addColorStop(0, `rgba(255,178,84,${a})`);
      g.addColorStop(0.5, `rgba(255,128,48,${a * 0.35})`);
      g.addColorStop(1, "rgba(255,100,30,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }
    const dot = speck();
    for (let i = 0; i < 60; i++) {
      const size = unit * (0.014 + 0.055 * rnd(i, 1) ** 3);
      const y = (((rnd(i, 2) - t * (0.025 + 0.04 * rnd(i, 3))) % 1) + 1) % 1;
      const x = rnd(i, 4) + 0.03 * Math.sin(t * (0.5 + rnd(i, 5)) + i);
      ctx.globalAlpha = (0.35 + 0.55 * (0.5 + 0.5 * Math.sin(t * (1.5 + 2 * rnd(i, 6)) + i * 2))) * Math.min(1, Math.min(y, 1 - y) * 8);
      ctx.drawImage(dot, x * w - size, y * h - size, size * 2, size * 2);
    }
    ctx.globalAlpha = 1;
  }
  if (b.mood === "sparkle")
    for (const g of b.glints) {
      const a = glintAt(g, t);
      if (a <= 0) continue;
      const size = unit * 0.8 * g.size * (0.45 + 0.55 * a);
      ctx.save();
      ctx.globalAlpha = Math.min(1, a * 1.15);
      ctx.translate(at(g.x, z, w), at(g.y, z, h));
      ctx.rotate(0.12 + (t - g.t) * 0.35);
      ctx.drawImage(star(), -size / 2, -size / 2, size, size);
      ctx.restore();
      // A puff of tiny glitter drifting out from it.
      const from = Math.round(g.t * 100);
      for (let i = 0; i < 12; i++) {
        const way = rnd(i + from, 11) * Math.PI * 2;
        const far = unit * (0.05 + 0.17 * rnd(i + from, 12)) * (0.4 + (t - g.t) * 1.1) * g.size;
        const bit = unit * (0.02 + 0.045 * rnd(i + from, 13));
        ctx.globalAlpha = a * (0.45 + 0.55 * Math.abs(Math.sin(t * 9 + i * 1.7)));
        ctx.drawImage(star(), at(g.x, z, w) + Math.cos(way) * far - bit / 2, at(g.y, z, h) + Math.sin(way) * far - bit / 2, bit, bit);
      }
      ctx.globalAlpha = 1;
    }
  if (b.mood === "energy") {
    b.flashes.forEach((f, n) => {
      const x = (t - f) / 0.75;
      if (x <= 0 || x >= 1) return;
      // Light streaks that race across as the flash fades.
      for (let i = 0; i < 14; i++) {
        const y = (0.08 + 0.84 * rnd(i + n * 14, 7)) * h;
        const len = w * (0.5 + 0.7 * rnd(i, 8));
        const dir = i % 2 ? 1 : -1;
        const sx = w / 2 + dir * (x * 2 - 0.8 + 0.5 * (rnd(i, 9) - 0.5)) * w;
        const thick = unit * (0.007 + 0.024 * rnd(i, 10) ** 2);
        const g = ctx.createLinearGradient(sx - len / 2, 0, sx + len / 2, 0);
        g.addColorStop(0, "rgba(120,220,255,0)");
        g.addColorStop(0.5, `rgba(225,248,255,${1 - x * x})`);
        g.addColorStop(1, "rgba(150,140,255,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(sx, y, len / 2, thick / 2, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    });
    const flash = flashAt(t, b.flashes);
    if (flash) {
      ctx.fillStyle = `rgba(255,255,255,${flash})`;
      ctx.fillRect(0, 0, w, h);
    }
  }
  ctx.restore();
}
