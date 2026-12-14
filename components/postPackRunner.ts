// Runs "One post becomes ten" in the browser, one short job at a time (see
// lib/postpack.ts for how each version is chosen). Progress is saved after
// every step, so a closed page carries on and nothing made is paid for twice.

import { announceMission } from "@/lib/missions";
import { post, waitFor } from "./storyRunner";
import { frameSigns, probeVideo } from "./scriptCheck";
import {
  centreCrop,
  chooseMethod,
  cropAround,
  packFiles,
  videoExpand,
  fillDir,
  cleanBox,
  type Box,
  type Crop,
  type Method,
  type PlaceId,
  type PostWords,
} from "@/lib/postpack";
import { CAPTIONS_MODEL, COMPOSE_MODEL, MERGE_VIDEOS_MODEL, FILL_IMAGE_MODEL, FILL_VIDEO_MODEL, LAST_FRAME_MODEL, RESIZE_VIDEO_MODEL, TRIM_MODEL } from "@/lib/models";

export type PackVersion = {
  key: string;
  w: number;
  h: number;
  seconds?: number;
  places: PlaceId[];
  method?: Method;
  warn?: string;
  status: "waiting" | "working" | "done" | "failed";
  /** Video: the finished file. Picture: the picture it is cropped from (the original, or the AI-filled one). */
  url?: string;
  /** Picture: the crop, made in the browser when shown or downloaded. */
  crop?: Crop;
  note?: string;
  error?: string;
  /** Why an AI fill wasn't used (kept for checking, not shown). */
  fillError?: string;
};

export type Pack = {
  itemId: string;
  kind: "image" | "video";
  srcUrl: string;
  srcW: number;
  srcH: number;
  srcSeconds?: number;
  hasAudio: boolean;
  prompt: string;
  places: PlaceId[];
  allowFill: boolean;
  captions: boolean;
  /** The person brings their own caption: no post words are written. */
  ownWords?: boolean;
  estimate: [number, number];
  look?: { box: Box; words: PostWords | null } | null;
  frameUrl?: string;
  /** AI-filled sources, by shape, shared by every version of that shape. */
  fills?: Record<string, string>;
  /** Cut-to-length sources, by length. */
  trims?: Record<string, string>;
  versions: PackVersion[];
  step?: string;
  done?: boolean;
  startedAt: number;
};

const KEY = "toastyfly.postpacks.v1";

export function loadPacks(): Record<string, Pack> {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Record<string, Pack>) : {};
  } catch {
    return {};
  }
}

/** The person's own changes to the post words, per app, for one post. */
export type WordEdits = Partial<Record<PlaceId, string>>;
const EDITS_KEY = "toastyfly.postwords.v1";

export function loadWordEdits(itemId: string): WordEdits {
  try {
    const raw = localStorage.getItem(EDITS_KEY);
    const all = raw ? (JSON.parse(raw) as Record<string, WordEdits>) : {};
    return all[itemId] ?? {};
  } catch {
    return {};
  }
}

export function saveWordEdits(itemId: string, edits: WordEdits) {
  try {
    const raw = localStorage.getItem(EDITS_KEY);
    const all = raw ? (JSON.parse(raw) as Record<string, WordEdits>) : {};
    if (Object.keys(edits).length) all[itemId] = edits;
    else delete all[itemId];
    // Only keep edits for posts that still have a pack, so storage stays small.
    const packs = loadPacks();
    for (const k of Object.keys(all)) if (!packs[k] && k !== itemId) delete all[k];
    localStorage.setItem(EDITS_KEY, JSON.stringify(all));
  } catch {
    /* storage can be full or blocked: the edit still shows until the page is closed */
  }
}

export function savePack(p: Pack | null, itemId: string) {
  try {
    const all = loadPacks();
    if (p) all[itemId] = p;
    else delete all[itemId];
    // Keep the newest 30 packs, so storage never fills up.
    const keep = Object.values(all)
      .sort((a, b) => b.startedAt - a.startedAt)
      .slice(0, 30);
    localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(keep.map((x) => [x.itemId, x]))));
  } catch {
    /* storage can be full or blocked: the pack still runs, it just won't be remembered */
  }
}

/** The size of a picture, read by the browser. */
export async function probeImage(url: string): Promise<{ width: number; height: number } | null> {
  try {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.src = url;
    await img.decode();
    return img.naturalWidth ? { width: img.naturalWidth, height: img.naturalHeight } : null;
  } catch {
    return null;
  }
}

/** Starts a new pack for a finished post. */
export function newPack(a: Omit<Pack, "versions" | "startedAt">): Pack {
  const versions: PackVersion[] = packFiles(a.places, a.kind, a.srcSeconds).map((f) => ({ ...f, status: "waiting" }));
  return { ...a, versions, startedAt: Date.now() };
}

async function tool(body: Record<string, unknown>, fallbackModel: string, tries = 2): Promise<string> {
  for (let t = 1; ; t++) {
    try {
      const res = await post("/api/tool", body);
      if (res.status === "COMPLETED") return res.url ?? "";
      return await waitFor(res.modelId ?? fallbackModel, res);
    } catch (e) {
      if (t >= tries) throw e;
      await new Promise((r) => setTimeout(r, t * 6000));
    }
  }
}

/** The quick look: what must stay in view, and the words to post. A failed look never stops the pack. */
async function quickLook(url: string, prompt: string, kind: "image" | "video"): Promise<{ box: Box; words: PostWords | null } | null> {
  try {
    const res = await fetch("/api/postpack", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url, prompt, kind }) });
    let data = (await res.json().catch(() => ({}))) as { status?: string; requestId?: string; look?: { box: Box; words: PostWords | null } | null };
    if (!res.ok) return null;
    const started = Date.now();
    while (data.status !== "COMPLETED" && data.requestId && Date.now() - started < 120000) {
      await new Promise((r) => setTimeout(r, 2500));
      const r2 = await fetch(`/api/postpack?requestId=${encodeURIComponent(data.requestId)}`);
      const d2 = (await r2.json().catch(() => ({}))) as typeof data;
      if (!r2.ok) return null;
      data = { ...d2, requestId: data.requestId };
    }
    return data.status === "COMPLETED" && data.look ? { box: cleanBox([data.look.box.x0, data.look.box.y0, data.look.box.x1, data.look.box.y1]), words: data.look.words } : null;
  } catch {
    return null;
  }
}

/**
 * Black or empty strips along the edges: the frame's border is far darker than
 * its middle. Signs are 16x9 grey frames from scriptCheck.frameSigns.
 */
export function hasBars(sign: number[], w = 16, h = 9): boolean {
  if (sign.length !== w * h) return false;
  const at = (x: number, y: number) => sign[y * w + x];
  const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
  const col = (x: number) => avg(Array.from({ length: h }, (_, y) => at(x, y)));
  const row = (y: number) => avg(Array.from({ length: w }, (_, x) => at(x, y)));
  const mid = avg(Array.from({ length: (w - 4) * (h - 4) }, (_, i) => at(2 + (i % (w - 4)), 2 + Math.floor(i / (w - 4)))));
  const edges = [col(0), col(w - 1), row(0), row(h - 1)];
  return mid > 40 && edges.some((e) => e < 12);
}

/** A grey 16x9 sign of a picture, for the same bars check. */
async function pictureSign(url: string): Promise<number[] | null> {
  try {
    const src = await blobUrl(url);
    const img = new Image();
    img.src = src.url;
    await img.decode();
    const c = document.createElement("canvas");
    c.width = 16;
    c.height = 9;
    const g = c.getContext("2d", { willReadFrequently: true })!;
    g.drawImage(img, 0, 0, 16, 9);
    src.done();
    const d = g.getImageData(0, 0, 16, 9).data;
    const out: number[] = [];
    for (let i = 0; i < d.length; i += 4) out.push((d[i] + d[i + 1] + d[i + 2]) / 3);
    return out;
  } catch {
    return null;
  }
}

async function blobUrl(url: string): Promise<{ url: string; done: () => void }> {
  if (url.startsWith("data:") || url.startsWith("blob:")) return { url, done: () => {} };
  const u = URL.createObjectURL(await (await fetch(url)).blob());
  return { url: u, done: () => URL.revokeObjectURL(u) };
}

/** Draws a picture version at its exact size, as a JPEG file. */
export async function renderPicture(v: Pick<PackVersion, "url" | "crop" | "w" | "h">): Promise<Blob> {
  if (!v.url) throw new Error("Not made yet.");
  const src = await blobUrl(v.url);
  try {
    const img = new Image();
    img.src = src.url;
    await img.decode();
    const W = img.naturalWidth || v.w;
    const H = img.naturalHeight || v.h;
    const c = v.crop ?? centreCrop(W, H, v.w, v.h);
    const canvas = document.createElement("canvas");
    canvas.width = v.w;
    canvas.height = v.h;
    const g = canvas.getContext("2d")!;
    g.imageSmoothingQuality = "high";
    g.fillStyle = "#fff";
    g.fillRect(0, 0, v.w, v.h);
    g.drawImage(img, c.sx, c.sy, c.sw, c.sh, 0, 0, v.w, v.h);
    const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/jpeg", 0.92));
    if (!blob) throw new Error("Couldn't make the picture.");
    return blob;
  } finally {
    src.done();
  }
}

type Opts = { live: boolean; language?: string };

/** Makes every version of the pack. `save` is called after each step. */
export async function runPack(pack: Pack, save: (p: Pack) => void, opts: Opts): Promise<Pack> {
  let p: Pack = { ...pack, fills: { ...(pack.fills ?? {}) }, trims: { ...(pack.trims ?? {}) }, versions: pack.versions.map((v) => ({ ...v })) };
  const put = (changes: Partial<Pack>) => {
    p = { ...p, ...changes };
    save(p);
  };
  const putVersion = (key: string, changes: Partial<PackVersion>) => {
    p = { ...p, versions: p.versions.map((v) => (v.key === key ? { ...v, ...changes } : v)) };
    save(p);
  };

  // 1. The quick look.
  if (p.look === undefined) {
    put({ step: "Taking a quick look at what must stay in view" });
    let lookAt = p.srcUrl;
    if (p.kind === "video") {
      try {
        lookAt = p.frameUrl ?? (await tool({ tool: "frame", urls: [p.srcUrl] }, LAST_FRAME_MODEL.id));
        put({ frameUrl: lookAt });
      } catch {
        lookAt = "";
      }
    }
    const look = lookAt ? await quickLook(lookAt, p.prompt, p.kind) : null;
    put({ look: look && p.ownWords ? { ...look, words: null } : look });
  }
  // Without a look, the main subject is taken to be the middle of the picture.
  const box = p.look?.box ?? cleanBox(undefined);

  // 2. How each version is made.
  p = {
    ...p,
    versions: p.versions.map((v) => (v.method ? v : { ...v, ...chooseMethod(p.kind, p.srcW, p.srcH, v, box, p.allowFill, p.srcSeconds) })),
  };
  save(p);

  // 3. The versions, two at a time.
  put({ step: "Making the versions" });
  // Quick crops go first, so they're ready while the slower AI fills are made.
  const todo = p.versions.filter((v) => v.status !== "done").sort((a, b) => Number(a.method === "fill") - Number(b.method === "fill"));
  let next = 0;
  const worker = async () => {
    while (next < todo.length) {
      const want = todo[next++].key;
      const v = p.versions.find((x) => x.key === want)!;
      putVersion(v.key, { status: "working", error: undefined });
      try {
        const made = p.kind === "image" ? await makePicture(v) : await makeVideo(v);
        putVersion(v.key, { ...made, status: "done" });
      } catch (e) {
        putVersion(v.key, { status: "failed", error: e instanceof Error ? e.message : "Something went wrong." });
      }
    }
  };

  // Shared steps (one AI fill per shape, one cut per length) run once, even with two workers.
  const shared = new Map<string, Promise<string>>();
  const once = (key: string, store: "fills" | "trims", make: () => Promise<string>): Promise<string> => {
    const have = p[store]?.[key];
    if (have) return Promise.resolve(have);
    if (!shared.has(key))
      shared.set(
        key,
        make().then((url) => {
          put({ [store]: { ...(p[store] ?? {}), [key]: url } } as Partial<Pack>);
          return url;
        }),
      );
    return shared.get(key)!;
  };

  async function makePicture(v: PackVersion): Promise<Partial<PackVersion>> {
    if (v.method !== "fill") {
      const crop = cropAround(p.srcW, p.srcH, v.w, v.h, box) ?? cropAround(p.srcW, p.srcH, v.w, v.h, { ...box, x0: (box.x0 + box.x1) / 2, x1: (box.x0 + box.x1) / 2, y0: (box.y0 + box.y1) / 2, y1: (box.y0 + box.y1) / 2 }) ?? centreCrop(p.srcW, p.srcH, v.w, v.h);
      return { url: p.srcUrl, crop };
    }
    try {
      // Made at the exact size, with the whole original in the middle, so nothing needs cropping after.
      const filled = await once(`img-${v.w}x${v.h}`, "fills", () => tool({ tool: "fill-image", imageUrl: p.srcUrl, width: v.w, height: v.h, srcWidth: p.srcW, srcHeight: p.srcH }, FILL_IMAGE_MODEL.id));
      const size = (await probeImage(filled)) ?? { width: v.w, height: v.h };
      // The quality check: AI fill that left plain strips along an edge isn't kept.
      const sign = opts.live ? await pictureSign(filled) : null;
      if (sign && hasBars(sign)) throw new Error("bars");
      return { url: filled, crop: centreCrop(size.width, size.height, v.w, v.h), note: "AI filled in the edges so nothing is cut off." };
    } catch {
      return { url: p.srcUrl, crop: centreCrop(p.srcW, p.srcH, v.w, v.h), method: "crop", warn: "AI couldn't fill in the edges cleanly, so this one is cropped from the middle." };
    }
  }

  async function makeVideo(v: PackVersion): Promise<Partial<PackVersion>> {
    const full = p.srcSeconds ?? v.seconds ?? 10;
    const secs = v.seconds ?? full;
    let base = p.srcUrl;
    const extra: Partial<PackVersion> = {};
    if (secs < full - 0.2) {
      base = await once(`trim-${secs}`, "trims", () => tool({ tool: "script-trim", url: p.srcUrl, seconds: secs }, TRIM_MODEL.id, 3));
      extra.note = `Cut to ${Math.round(secs)} seconds, the longest this place takes.`;
    }
    if (v.method === "fill") {
      const dir = fillDir(p.srcW, p.srcH, v.w, v.h);
      const fillTargets = p.versions.filter((x) => x.method === "fill" && fillDir(p.srcW, p.srcH, x.w, x.h) === dir);
      const expand = videoExpand(p.srcW, p.srcH, fillTargets.length ? fillTargets : [v]);
      try {
        if (!expand) throw new Error("no fill needed");
        let filled = await once(`vid-${dir}`, "fills", async () => {
          const half = Math.round((secs / 2) * 100) / 100;
          const [a, b] = await Promise.all([
            tool({ tool: "script-trim", url: base, seconds: half }, TRIM_MODEL.id, 3),
            tool({ tool: "script-trim", url: base, at: half, seconds: Math.round((secs - half) * 100) / 100 }, TRIM_MODEL.id, 3),
          ]);
          const f16 = await tool({ tool: "to-16fps", urls: [a, b] }, MERGE_VIDEOS_MODEL.id, 3);
          const made = await tool({ tool: "fill-video", videoUrl: f16, level: expand.ratio, position: dir, seconds: secs, prompt: p.prompt.slice(0, 500) }, FILL_VIDEO_MODEL.id, 1);
          return p.hasAudio && opts.live ? tool({ tool: "sound-back", videoUrl: made, audioUrl: base, seconds: secs }, COMPOSE_MODEL.id, 3) : made;
        });
        if (opts.live) {
          const signs = await frameSigns(filled, [secs / 2]);
          if (signs?.[0] && hasBars(signs[0])) throw new Error("bars");
        }
        filled = await resize(filled, v, secs);
        return { ...extra, url: await withCaptions(filled, v, secs), note: [extra.note, "AI filled in the edges so nothing is cut off."].filter(Boolean).join(" ") };
      } catch (e) {
        extra.warn = "AI couldn't fill in the edges cleanly, so this one is cropped from the middle.";
        extra.fillError = e instanceof Error ? e.message.slice(0, 200) : "unknown";
        extra.method = "crop";
      }
    }
    const sized = await resize(base, v, secs);
    return { ...extra, url: await withCaptions(sized, v, secs) };
  }

  /** Crops to the exact size, then checks the size and length came out right (free), redoing it once if not. */
  async function resize(url: string, v: PackVersion, secs: number): Promise<string> {
    for (let t = 1; ; t++) {
      const out = await tool({ tool: "resize-video", url, width: v.w, height: v.h, seconds: secs }, RESIZE_VIDEO_MODEL.id, 3);
      if (!opts.live) return out;
      const info = await probeVideo(out);
      const sizeOk = !info || (Math.abs(info.width - v.w) <= 2 && Math.abs(info.height - v.h) <= 2);
      const lengthOk = !info || Math.abs(info.seconds - secs) <= Math.max(0.6, secs * 0.05);
      if ((sizeOk && lengthOk) || t >= 2) {
        if (!sizeOk || !lengthOk) throw new Error("This version came out the wrong size or length. Please try again.");
        return out;
      }
    }
  }

  async function withCaptions(url: string, v: PackVersion, secs: number): Promise<string> {
    if (!p.captions) return url;
    try {
      return await tool({ tool: "captions", videoUrl: url, seconds: secs, language: opts.language, position: v.h > v.w ? "tall" : "wide" }, CAPTIONS_MODEL.id, 2);
    } catch {
      return url; // the version is still good without captions
    }
  }

  await Promise.all([worker(), worker()]);
  put({ step: undefined, done: true });
  // First missions: a Post Everywhere set with at least one finished size.
  if (p.versions.some((v) => v.status === "done")) announceMission("post");
  return p;
}
