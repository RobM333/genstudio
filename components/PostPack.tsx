"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { AppMode } from "@/lib/config";
import { COST_NOTE } from "@/lib/models";
import { languageFromLocale } from "@/lib/adplan";
import { formatCreditRange } from "@/lib/pricing";
import { PlatformIcon, platformsFor } from "./PlatformIcon";
import { canFillVideo, fileName, getPlace, packCost, packFiles, PLACES, postText, shapeLabel, SIZE_GROUPS, type PlaceId } from "@/lib/postpack";
import { probeVideo } from "./scriptCheck";
import { GlassIcon } from "./GlassIcon";
import TikTokPost from "./TikTokPost";
import YouTubePost from "./YouTubePost";
import { loadPacks, loadWordEdits, newPack, probeImage, renderPicture, runPack, savePack, saveWordEdits, type Pack, type PackVersion, type WordEdits } from "./postPackRunner";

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
  // The person's own changes to the written post words, per app. Kept apart from
  // the pack so the maker (which saves the pack as it goes) never wipes them.
  const [edits, setEdits] = useState<WordEdits>({});

  // A pack already made (or half made) for this post comes back when it's opened again.
  useEffect(() => {
    const saved = loadPacks()[item.id] ?? null;
    setPack(saved);
    setEdits(loadWordEdits(item.id));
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
  const price = (c: [number, number]) => (mode === "demo" ? "Free in demo mode" : `est. ${formatCreditRange(c)} total`);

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

  function editWords(id: PlaceId, text: string | null) {
    setEdits((cur) => {
      const next = { ...cur };
      if (text === null) delete next[id];
      else next[id] = text;
      saveWordEdits(item.id, next);
      return next;
    });
  }

  function startOver() {
    savePack(null, item.id);
    saveWordEdits(item.id, {});
    setEdits({});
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
          Tap where you&apos;ll post. We keep the people, product and words in view.
        </p>
        <div className="postpack-places">
          {SIZE_GROUPS.map((g) => {
            const on = g.places.every((id) => places.includes(id));
            const [word, ratio] = g.label.split(" ");
            const apps = g.places.map((id) => getPlace(id)?.name).join(", ");
            const box = 44 / Math.max(g.w, g.h);
            return (
              <label key={g.key} className="postpack-place postpack-size" title={`${apps} (${g.w}×${g.h})`}>
                <input className="sr-only" type="checkbox" checked={on} aria-label={`${g.label}: ${apps}`} onChange={(e) => setPlaces((cur) => PLACES.map((x) => x.id).filter((id) => (g.places.includes(id) ? e.target.checked : cur.includes(id))))} />
                <span className="postpack-size-tick" aria-hidden>
                  {on && <GlassIcon name="check" size={14} />}
                </span>
                <span className="postpack-size-shape" aria-hidden>
                  <span style={{ width: Math.round(g.w * box), height: Math.round(g.h * box) }} />
                </span>
                <strong>{word ?? g.label}</strong>
                <span className="postpack-size-apps" aria-hidden>
                  {g.places.map((id) => (
                    <span key={id} className="postpack-size-app">
                      {platformsFor([id]).map((p) => (
                        <PlatformIcon key={p} name={p} size={15} />
                      ))}
                      {getPlace(id)?.short}
                    </span>
                  ))}
                </span>
                {ratio && <span className="postpack-size-ratio">{ratio}</span>}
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
          <VersionCard key={v.key} pack={pack} v={v} edits={edits} onEdit={editWords} />
        ))}
      </div>
    </div>
  );
}

function VersionCard({ pack, v, edits, onEdit }: { pack: Pack; v: PackVersion; edits: WordEdits; onEdit: (id: PlaceId, text: string | null) => void }) {
  const [preview, setPreview] = useState("");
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
  // The words for one app: the person's own edit if they made one, else the written ones.
  const words = (id: PlaceId) => edits[id] ?? postText(id, pack.look?.words);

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
      <div className="postpack-card-body postpack-info">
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
      </div>
      <div className="postpack-card-body postpack-rest">
        {v.status === "done" && pack.kind === "video" && v.url && (
          <YouTubePost url={v.url} w={v.w} h={v.h} seconds={v.seconds} words={pack.look?.words ? words(v.places.find((id) => /youtube|shorts/i.test(id)) ?? v.places[0]) : undefined} />
        )}
        {v.status === "done" && pack.kind === "video" && v.url && v.places.includes("tiktok") && (
          <TikTokPost url={v.url} seconds={v.seconds} words={pack.look?.words ? words("tiktok") : undefined} />
        )}
        {pack.look?.words && <span className="small postpack-words-head">Post words</span>}
        {pack.look?.words &&
          v.places.map((id, i) => (
            <PostWordsBox key={id} id={id} open={i === 0} original={postText(id, pack.look?.words)} edited={edits[id]} onEdit={onEdit} />
          ))}
      </div>
    </div>
  );
}

/**
 * The written words for one app. They start as the words we wrote; the person can
 * tap Edit (or the words) to change them, and Copy always copies what's shown.
 * Reset to original brings back the words we wrote.
 */
function PostWordsBox({ id, open, original, edited, onEdit }: { id: PlaceId; open: boolean; original: string; edited?: string; onEdit: (id: PlaceId, text: string | null) => void }) {
  const [editing, setEditing] = useState(false);
  const [before, setBefore] = useState("");
  const [copied, setCopied] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);
  const place = getPlace(id);
  const text = edited ?? original;
  const changed = edited !== undefined && edited !== original;

  // The box grows with the words, so nothing hides behind a scroll bar.
  useEffect(() => {
    const el = box.current;
    if (!editing || !el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight + 2}px`;
  }, [editing, text]);

  function startEdit() {
    setBefore(text);
    setEditing(true);
  }

  function change(value: string) {
    onEdit(id, value === original ? null : value);
  }

  function cancel() {
    change(before);
    setEditing(false);
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* the text is on screen to copy by hand */
    }
  }

  return (
    <details className="postpack-words" open={open}>
      <summary className="small">
        For {place?.name}
        {changed && <span className="postpack-edited"> (edited)</span>}
      </summary>
      {editing ? (
        <textarea
          ref={box}
          className="postpack-words-edit small"
          value={text}
          autoFocus
          onFocus={(e) => e.currentTarget.setSelectionRange(e.currentTarget.value.length, e.currentTarget.value.length)}
          onChange={(e) => change(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") cancel();
          }}
          aria-label={`Post words for ${place?.name}`}
          spellCheck
        />
      ) : (
        <p className="small postpack-words-text" role="button" tabIndex={0} title="Tap to edit" onClick={startEdit} onKeyDown={(e) => (e.key === "Enter" ? startEdit() : undefined)}>
          {text || <span className="muted">No words yet. Tap to write your own.</span>}
        </p>
      )}
      <div className="postpack-words-actions">
        <button className="btn btn-small" onClick={copy} disabled={!text.trim()}>
          {copied ? "Copied" : "Copy"}
        </button>
        {editing ? (
          <>
            <button className="btn btn-small" onClick={() => setEditing(false)}>
              <GlassIcon name="check" size={14} /> Done
            </button>
            <button className="btn btn-small" onClick={cancel}>
              Cancel
            </button>
          </>
        ) : (
          <button className="btn btn-small" onClick={startEdit}>
            <GlassIcon name="pencil" size={14} /> Edit
          </button>
        )}
        {changed && (
          <button className="btn btn-small" onClick={() => onEdit(id, null)}>
            <GlassIcon name="refresh" size={14} /> Reset to original
          </button>
        )}
      </div>
      {editing && <span className="muted small postpack-count">{text.length} characters</span>}
      <span className="muted small"> {place?.tip}</span>
    </details>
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
