"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { AppMode } from "@/lib/config";
import { COST_NOTE } from "@/lib/models";
import { languageFromLocale } from "@/lib/adplan";
import { formatRange } from "@/lib/script";
import { canFillVideo, fileName, getPlace, packCost, packFiles, PLACES, postText, shapeLabel, SIZE_GROUPS, type PlaceId } from "@/lib/postpack";
import { probeVideo } from "./scriptCheck";
import { GlassIcon } from "./GlassIcon";
import TikTokPost from "./TikTokPost";
import YouTubePost from "./YouTubePost";
import { loadPacks, newPack, probeImage, renderPicture, runPack, savePack, type Pack, type PackVersion } from "./postPackRunner";

// One post becomes ten: under a finished picture or video, one button makes it
// the right size and length for every place it will be posted. Each version
// shows as a preview with its own Download button, plus Download all. The
// price is shown as a range before anything is made.

type Post = { id: string; kind: "image" | "video"; url: string; prompt: string; hasAudio?: boolean; voiced?: boolean };

export default function PostPack({ item, mode, startOpen = false }: { item: Post; mode: AppMode; startOpen?: boolean }) {
  const [open, setOpen] = useState(false);
  const [pack, setPack] = useState<Pack | null>(null);
  const [size, setSize] = useState<{ w: number; h: number; seconds?: number } | null>(null);
  const [sizeFailed, setSizeFailed] = useState(false);
  const [places, setPlaces] = useState<PlaceId[]>(PLACES.map((p) => p.id));
  const [allowFill, setAllowFill] = useState(true);
  const [captions, setCaptions] = useState(false);
  const [error, setError] = useState("");
  const [about, setAbout] = useState("");
  const [ownWords, setOwnWords] = useState(false);
  const running = useRef<string | null>(null);

  // A pack already made (or half made) for this post comes back when it's opened again.
  useEffect(() => {
    const saved = loadPacks()[item.id] ?? null;
    setPack(saved);
    setOpen(Boolean(saved) || startOpen);
    setSize(null);
    setSizeFailed(false);
    setError("");
    setCaptions(Boolean(item.voiced));
    setAbout("");
    setOwnWords(false);
  }, [item.id, item.voiced, startOpen]);

  // The post's own size (and length) is read in the browser, for free, to price the versions.
  useEffect(() => {
    if (!open || size) return;
    let gone = false;
    (async () => {
      if (item.kind === "video") {
        const info = await probeVideo(item.url);
        if (gone) return;
        if (info) setSize({ w: info.width, h: info.height, seconds: info.seconds });
        else setSizeFailed(true);
      } else {
        const info = await probeImage(item.url);
        if (gone) return;
        if (info) setSize({ w: info.width, h: info.height });
        else setSizeFailed(true);
      }
    })();
    return () => {
      gone = true;
    };
  }, [open, size, item.kind, item.url]);

  // A pack that stopped part way (the page was closed) carries on by itself.
  useEffect(() => {
    if (pack && !pack.done && running.current !== pack.itemId) start(pack);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pack?.itemId]);

  const files = useMemo(() => packFiles(places, item.kind, size?.seconds), [places, item.kind, size?.seconds]);
  const cost = size ? packCost(item.kind, size.w, size.h, files, { allowFill, captions, videoSeconds: size.seconds }) : null;
  const fillPossible = item.kind === "image" || canFillVideo(size?.seconds ?? 0);
  const price = (c: [number, number]) => (mode === "demo" ? "Free in demo mode" : `est. ${formatRange(c)} total`);

  function start(p: Pack) {
    running.current = p.itemId;
    runPack(p, (np) => {
      savePack(np, np.itemId);
      setPack((cur) => (cur && cur.itemId === np.itemId ? np : cur));
    }, { live: mode === "live", language: languageFromLocale(navigator.language) })
      .catch((e) => setError(e instanceof Error ? e.message : "Something went wrong."))
      .finally(() => {
        if (running.current === p.itemId) running.current = null;
      });
  }

  function make() {
    if (!size || !cost || places.length === 0) return;
    setError("");
    const p = newPack({
      itemId: item.id,
      kind: item.kind,
      srcUrl: item.url,
      srcW: size.w,
      srcH: size.h,
      srcSeconds: size.seconds,
      hasAudio: Boolean(item.hasAudio),
      prompt: !ownWords && about.trim() ? `${about.trim()}${item.prompt ? `\n(${item.prompt})` : ""}`.slice(0, 2000) : item.prompt,
      places,
      allowFill: allowFill && fillPossible,
      captions: item.kind === "video" && captions,
      ownWords,
      estimate: cost,
    });
    setPack(p);
    savePack(p, item.id);
    start(p);
  }

  function startOver() {
    savePack(null, item.id);
    running.current = null;
    setPack(null);
  }

  function retryFailed() {
    if (!pack) return;
    const p = { ...pack, done: false, versions: pack.versions.map((v) => (v.status === "failed" ? { ...v, status: "waiting" as const, error: undefined } : v)) };
    setPack(p);
    savePack(p, item.id);
    start(p);
  }

  if (!open)
    return (
      <div className="postpack-closed">
        <button className="btn" onClick={() => setOpen(true)}>
          <GlassIcon name="sizes" size={18} /> Post everywhere
        </button>
        <span className="muted small">TikTok, Reels, Stories, YouTube and more, from this {item.kind === "video" ? "video" : "picture"}</span>
      </div>
    );

  if (!pack)
    return (
      <div className="postpack">
        <div className="postpack-head">
          <h4>Post Everywhere</h4>
          {!startOpen && (
            <button className="btn btn-small" onClick={() => setOpen(false)}>
              Close
            </button>
          )}
        </div>
        <p className="muted small">
          Pick the sizes you need. Each one comes out at that exact size{item.kind === "video" ? " and length" : ""}, with the people, product and words kept in view. Apps that use the same size share one file.
        </p>
        <div className="postpack-places">
          {SIZE_GROUPS.map((g) => {
            const on = g.places.every((id) => places.includes(id));
            return (
              <label key={g.key} className="postpack-place">
                <input type="checkbox" checked={on} onChange={(e) => setPlaces((cur) => PLACES.map((x) => x.id).filter((id) => (g.places.includes(id) ? e.target.checked : cur.includes(id))))} />
                <span className="postpack-place-text">
                  <strong>{g.label}</strong>
                  <span className="muted small">{g.places.map((id) => getPlace(id)?.name).join(", ")}</span>
                </span>
                <span className="muted small">
                  {g.w}×{g.h}
                </span>
              </label>
            );
          })}
        </div>
        <div className="postpack-caption" role="radiogroup" aria-label="Caption">
          <span className="small">
            <strong>Caption</strong>
          </span>
          <label className="postpack-option">
            <input type="radio" name={`cap-${item.id}`} checked={!ownWords} onChange={() => setOwnWords(false)} />
            <span>Write a caption for me (with hashtags, made to fit each app)</span>
          </label>
          <label className="postpack-option">
            <input type="radio" name={`cap-${item.id}`} checked={ownWords} onChange={() => setOwnWords(true)} />
            <span>I&apos;ll use my own caption</span>
          </label>
        </div>
        {!ownWords && (
          <label className="postpack-about">
            <span className="small">What&apos;s the post about? (optional, helps write the caption)</span>
            <textarea rows={2} maxLength={500} value={about} onChange={(e) => setAbout(e.target.value)} placeholder="e.g. Our new summer menu is out. Book a table this weekend." />
          </label>
        )}
        {fillPossible && (
          <label className="postpack-option">
            <input type="checkbox" checked={allowFill && fillPossible} disabled={!fillPossible} onChange={(e) => setAllowFill(e.target.checked)} />
            <span>
              If a crop would cut something off, let AI fill in the edges instead
            </span>
          </label>
        )}
        {item.kind === "video" && (
          <label className="postpack-option">
            <input type="checkbox" checked={captions} onChange={(e) => setCaptions(e.target.checked)} />
            <span>Add captions of what&apos;s said (most people watch with the sound off)</span>
          </label>
        )}
        {sizeFailed && <p className="error small">Couldn&apos;t read this {item.kind}&apos;s size. Try again in a moment.</p>}
        <button className="generate" onClick={make} disabled={!cost || places.length === 0 || mode === "locked"}>
          <span>
            Make {files.length} {item.kind === "video" ? "version" : "size"}{files.length === 1 ? "" : "s"}
          </span>
          <span className="generate-cost">{cost ? price(cost) : "…"}</span>
        </button>
        {cost && (
          <p className="muted small">
            The price is for all {files.length} size{files.length === 1 ? "" : "s"} together, not each, covering {places.length} app{places.length === 1 ? "" : "s"}.{" "}
            {mode !== "demo" && cost[1] > cost[0] + 0.01 ? (allowFill && fillPossible ? `The low end is if every version can be cropped; the high end is if AI has to fill in the edges for every new shape. ` : `The high end allows for a version being made again if it comes out wrong. `) : ""}
            {COST_NOTE}
          </p>
        )}
      </div>
    );

  const done = pack.versions.filter((v) => v.status === "done");
  const failed = pack.versions.filter((v) => v.status === "failed");
  return (
    <div className="postpack">
      <div className="postpack-head">
        <h4>Post Everywhere</h4>
        <div className="postpack-head-actions">
          {done.length > 1 && (
            <button className="btn btn-light btn-small" onClick={() => downloadAll(pack, done)}>
              Download all
            </button>
          )}
          {pack.done && (
            <button className="btn btn-small" onClick={startOver}>
              Start over
            </button>
          )}
        </div>
      </div>
      {!pack.done && (
        <p className="muted small glass-line">
          <GlassIcon name="clock" size={15} /> {pack.step ?? "Starting"}… {done.length} of {pack.versions.length} done. You can keep working; this carries on.
        </p>
      )}
      {error && <p className="error small">{error}</p>}
      {failed.length > 0 && pack.done && (
        <p className="small">
          {failed.length} didn&apos;t work. Failed steps don&apos;t use your credits.{" "}
          <button className="btn btn-small" onClick={retryFailed}>
            Try those again
          </button>
        </p>
      )}
      <div className="postpack-grid">
        {pack.versions.map((v) => (
          <VersionCard key={v.key} pack={pack} v={v} />
        ))}
      </div>
    </div>
  );
}

function VersionCard({ pack, v }: { pack: Pack; v: PackVersion }) {
  const [preview, setPreview] = useState("");
  const [copied, setCopied] = useState<string>("");
  const names = v.places.map((id) => getPlace(id)?.name ?? id);

  // Pictures are cropped in the browser, so the preview is drawn here.
  useEffect(() => {
    if (pack.kind !== "image" || v.status !== "done") return;
    let url = "";
    let gone = false;
    renderPicture(v)
      .then((b) => {
        if (gone) return;
        url = URL.createObjectURL(b);
        setPreview(url);
      })
      .catch(() => setPreview(v.url ?? ""));
    return () => {
      gone = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [pack.kind, v]);

  const shown = pack.kind === "image" ? preview : v.url;
  async function copy(id: PlaceId) {
    try {
      await navigator.clipboard.writeText(postText(id, pack.look?.words));
      setCopied(id);
      setTimeout(() => setCopied(""), 1500);
    } catch {
      /* the text is on screen to copy by hand */
    }
  }

  return (
    <div className="postpack-card">
      <div className="postpack-frame" style={{ aspectRatio: `${v.w} / ${v.h}`, width: v.w >= v.h ? "100%" : `${Math.round((160 * v.w) / v.h)}px` }}>
        {v.status === "done" && shown ? (
          pack.kind === "video" ? (
            <video src={shown} controls playsInline preload="metadata" />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={shown} alt={`${names.join(", ")} version`} />
          )
        ) : (
          <span className="muted small">{v.status === "failed" ? "Didn't work" : v.status === "working" ? "Making…" : "Waiting…"}</span>
        )}
      </div>
      <div className="postpack-card-body">
        <strong className="small">{shapeLabel(v.w, v.h)}</strong>
        <span className="small">For {names.join(", ")}</span>
        <span className="muted small">
          {v.w}×{v.h}
          {v.seconds ? `, ${Math.round(v.seconds)}s` : ""}
        </span>
        {v.note && (
          <span className="muted small glass-line">
            <GlassIcon name="spark" size={14} /> {v.note}
          </span>
        )}
        {v.warn && (
          <span className="small postpack-warn glass-line">
            <GlassIcon name="warn" size={14} /> {v.warn}
          </span>
        )}
        {v.error && <span className="error small">{v.error}</span>}
        {v.status === "done" && (
          <button className="btn btn-light btn-small" onClick={() => downloadOne(pack, v)}>
            Download
          </button>
        )}
        {v.status === "done" && pack.kind === "video" && v.url && (
          <YouTubePost url={v.url} w={v.w} h={v.h} seconds={v.seconds} words={pack.look?.words ? postText(v.places.find((id) => /youtube|shorts/i.test(id)) ?? v.places[0], pack.look.words) : undefined} />
        )}
        {v.status === "done" && pack.kind === "video" && v.url && v.places.includes("tiktok") && (
          <TikTokPost url={v.url} seconds={v.seconds} words={pack.look?.words ? postText("tiktok", pack.look.words) : undefined} />
        )}
        {pack.look?.words && <span className="small postpack-words-head">Post words</span>}
        {pack.look?.words &&
          v.places.map((id, i) => (
            <details key={id} className="postpack-words" open={i === 0}>
              <summary className="small">For {getPlace(id)?.name}</summary>
              <p className="small">{postText(id, pack.look?.words)}</p>
              <button className="btn btn-small" onClick={() => copy(id)}>
                {copied === id ? "Copied" : "Copy"}
              </button>
              <span className="muted small"> {getPlace(id)?.tip}</span>
            </details>
          ))}
      </div>
    </div>
  );
}

async function downloadOne(pack: Pack, v: PackVersion) {
  const name = fileName(v, pack.kind);
  let href = "";
  try {
    const blob = pack.kind === "image" ? await renderPicture(v) : await (await fetch(v.url!)).blob();
    href = URL.createObjectURL(blob);
  } catch {
    href = v.url ?? "";
  }
  if (!href) return;
  const a = document.createElement("a");
  a.href = href;
  a.download = name;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  if (href.startsWith("blob:")) setTimeout(() => URL.revokeObjectURL(href), 10000);
}

/** One file after another (the browser may ask once to allow several downloads). */
async function downloadAll(pack: Pack, done: PackVersion[]) {
  for (const v of done) {
    await downloadOne(pack, v);
    await new Promise((r) => setTimeout(r, 700));
  }
}
