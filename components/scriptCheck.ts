// The final quality check for Script to Video. It runs in the browser, so it
// costs nothing: it reads the video files' lengths and sizes, listens to the
// finished sound line by line, and looks at one frame from every shot.
//
// What it catches, before the person sees the video:
//   - a shot or the finished video that is the wrong length (voice and picture drift apart)
//   - a shot in the wrong shape (a tall stock video in a wide film, which would be stretched)
//   - a line with no sound, or sound far louder in one place than the rest
//   - a picture that freezes (the same frame across shots that should differ)
// The runner fixes what is cheap to fix (cut again, join again, quieter music)
// and the studio gives the credits back for anything still wrong.

export type MediaInfo = { seconds: number; width: number; height: number };

/** Length and size of a video, read by the browser. Null if it can't be read. */
export function probeVideo(url: string): Promise<MediaInfo | null> {
  if (typeof document === "undefined" || !url || url.startsWith("data:")) return Promise.resolve(null);
  return new Promise((ok) => {
    const v = document.createElement("video");
    const done = (r: MediaInfo | null) => {
      clearTimeout(t);
      v.removeAttribute("src");
      ok(r);
    };
    const t = setTimeout(() => done(null), 20000);
    v.preload = "metadata";
    v.muted = true;
    v.onloadedmetadata = () => done(Number.isFinite(v.duration) && v.duration > 0 ? { seconds: v.duration, width: v.videoWidth, height: v.videoHeight } : null);
    v.onerror = () => done(null);
    v.src = url;
  });
}

const RATIOS: Record<string, number> = { "16:9": 16 / 9, "9:16": 9 / 16, "1:1": 1 };

/** Whether a video's shape is close enough to the film's shape to be scaled without looking stretched. */
export function shapeFits(info: { width: number; height: number }, aspectRatio: string, slack = 0.08): boolean {
  if (!info.width || !info.height) return true; // unknown: don't block on it
  const want = RATIOS[aspectRatio] ?? 16 / 9;
  return Math.abs(info.width / info.height / want - 1) <= slack;
}

/** A cut shot's length is right when it is within a third of a second of its line. */
export function lengthFits(seconds: number, want: number, slack = 0.35): boolean {
  return Math.abs(seconds - want) <= slack;
}

/** Loudness (RMS) of the sound in windows of `step` seconds. Null if the sound can't be read. */
export async function soundLevels(url: string, step = 0.5): Promise<number[] | null> {
  if (typeof window === "undefined" || typeof OfflineAudioContext === "undefined" || !url || url.startsWith("data:")) return null;
  try {
    const data = await fetch(url).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error("can't read"))));
    // A low sample rate keeps a 10-minute video small in memory; loudness doesn't need more.
    const ctx = new OfflineAudioContext(1, 8000, 8000);
    const buf = await ctx.decodeAudioData(data);
    const ch = buf.getChannelData(0);
    const per = Math.max(1, Math.round(step * buf.sampleRate));
    const out: number[] = [];
    for (let at = 0; at < ch.length; at += per) {
      let sum = 0;
      const end = Math.min(ch.length, at + per);
      for (let i = at; i < end; i++) sum += ch[i] * ch[i];
      out.push(Math.sqrt(sum / Math.max(1, end - at)));
    }
    return out;
  } catch {
    return null;
  }
}

export type SoundProblem = { kind: "silent" | "loud"; line: number };

/**
 * Listens line by line. A line meant to have a voice must not be silent, and no
 * line may be far louder than the others (music swelling over the voice).
 */
export function checkSound(levels: number[], starts: number[], lengths: number[], voiced: boolean[], step = 0.5): SoundProblem[] {
  const problems: SoundProblem[] = [];
  const perLine = starts.map((s, i) => {
    const a = Math.floor(s / step);
    const b = Math.max(a + 1, Math.floor((s + lengths[i]) / step));
    const w = levels.slice(a, b);
    return w.length ? w.reduce((x, y) => x + y, 0) / w.length : 0;
  });
  const heard = perLine.filter((v, i) => voiced[i] && v > 0).sort((x, y) => x - y);
  const median = heard.length ? heard[Math.floor(heard.length / 2)] : 0;
  perLine.forEach((v, i) => {
    if (voiced[i] && v < 0.004) problems.push({ kind: "silent", line: i });
    else if (median > 0 && v > median * 3.5) problems.push({ kind: "loud", line: i });
  });
  return problems;
}

/** A small grey picture of the frame at each time, for comparing shots. Null if frames can't be read. */
export async function frameSigns(url: string, times: number[]): Promise<number[][] | null> {
  if (typeof document === "undefined" || !url || url.startsWith("data:")) return null;
  const v = document.createElement("video");
  v.crossOrigin = "anonymous";
  v.muted = true;
  v.preload = "auto";
  v.src = url;
  const ready = await new Promise<boolean>((ok) => {
    const t = setTimeout(() => ok(false), 20000);
    v.oncanplay = () => (clearTimeout(t), ok(true));
    v.onerror = () => (clearTimeout(t), ok(false));
  });
  if (!ready) return null;
  const c = document.createElement("canvas");
  c.width = 16;
  c.height = 9;
  const g = c.getContext("2d", { willReadFrequently: true });
  if (!g) return null;
  const out: number[][] = [];
  try {
    for (const t of times) {
      v.currentTime = Math.max(0, t);
      await new Promise<void>((ok) => {
        const to = setTimeout(ok, 5000);
        v.onseeked = () => (clearTimeout(to), ok());
      });
      g.drawImage(v, 0, 0, 16, 9);
      const d = g.getImageData(0, 0, 16, 9).data;
      const sign: number[] = [];
      for (let i = 0; i < d.length; i += 4) sign.push((d[i] + d[i + 1] + d[i + 2]) / 3);
      out.push(sign);
    }
  } catch {
    return null; // the video host didn't allow reading frames
  } finally {
    v.removeAttribute("src");
  }
  return out;
}

/** Shots (by index) whose frame is the same as the shot before, though they come from different clips. */
export function frozenShots(signs: number[][], sameSource: (i: number) => boolean): number[] {
  const out: number[] = [];
  for (let i = 1; i < signs.length; i++) {
    if (sameSource(i)) continue;
    const a = signs[i - 1];
    const b = signs[i];
    const diff = a.reduce((t, x, k) => t + Math.abs(x - b[k]), 0) / a.length;
    if (diff < 1.5) out.push(i);
  }
  return out;
}
