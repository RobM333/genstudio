"use client";

// "Post to TikTok" under a finished video in Post Everywhere, and the TikTok
// connection on the account page. While TikTok is still checking the app only
// the owner sees these (the server decides; see lib/social/tiktok.ts).
// The screen follows TikTok's Content Sharing Guidelines: the account's
// nickname, a privacy choice with no default, Comment/Duet/Stitch off until
// turned on (greyed out when the account has them off), the commercial content
// disclosure, the "By posting, you agree…" line, and a status after posting.

import { useEffect, useRef, useState } from "react";
import { GlassIcon } from "./GlassIcon";
import { agreeLine, labelNote, postBlocker, privacyName, TT_BRANDED_URL, TT_MUSIC_URL, TT_TITLE_MAX, type CreatorInfo, type TikTokPrivacy } from "@/lib/social/tiktokRules";

type Status = { open: boolean; connected?: boolean };

export function useTikTok() {
  const [status, setStatus] = useState<Status | null>(null);
  async function load() {
    const r = await fetch("/api/social/tiktok", { cache: "no-store" }).catch(() => null);
    setStatus(r?.ok ? await r.json().catch(() => ({ open: false })) : { open: false });
  }
  useEffect(() => {
    void load();
  }, []);
  return { status, reload: load };
}

function connectHref() {
  const back = typeof window === "undefined" ? "/studio" : window.location.pathname + window.location.search;
  return `/api/social/tiktok/start?back=${encodeURIComponent(back.replace(/([?&])tiktok=[^&]*&?/, "$1").replace(/[?&]$/, ""))}`;
}

function tiktokReturnNote(): string {
  if (typeof window === "undefined") return "";
  const r = new URLSearchParams(window.location.search).get("tiktok");
  if (r === "connected") return "TikTok is connected. You can post your videos to your TikTok now.";
  if (r === "cancelled") return "TikTok wasn't connected. You can try again any time.";
  if (r === "nopost") return "TikTok wasn't connected because posting wasn't allowed on TikTok's screen. Please try again and allow it.";
  if (r === "failed") return "We couldn't connect TikTok. Please try again.";
  return "";
}

export function TikTokConnection() {
  const { status, reload } = useTikTok();
  const [busy, setBusy] = useState(false);
  const [note] = useState(tiktokReturnNote);
  if (!status?.open) return null;
  async function disconnect() {
    setBusy(true);
    await fetch("/api/social/tiktok", { method: "DELETE" }).catch(() => null);
    setBusy(false);
    void reload();
  }
  return (
    <section className="account-card">
      <h2>TikTok</h2>
      {note && <p className="small">{note}</p>}
      {status.connected ? (
        <>
          <p>TikTok is connected. ToastyFly can post the videos you choose to your own TikTok, and only when you press Post.</p>
          <button className="btn btn-danger" disabled={busy} onClick={disconnect}>
            {busy ? "Disconnecting…" : "Disconnect TikTok"}
          </button>
          <p className="muted small">Disconnecting deletes our copy of your TikTok access straight away and cancels it at TikTok.</p>
        </>
      ) : (
        <>
          <p className="muted">Connect TikTok to post your videos straight to your account from Post Everywhere.</p>
          <a className="btn" href={connectHref()}>
            Connect TikTok
          </a>
        </>
      )}
    </section>
  );
}

const BRANDED_PRIVATE = "Branded content visibility cannot be set to private.";
const PICK_ONE = "You need to indicate if your content promotes yourself, a third party, or both.";

export default function TikTokPost({ url, seconds, words }: { url: string; seconds?: number; words?: string }) {
  const { status } = useTikTok();
  const [open, setOpen] = useState(false);
  const [creator, setCreator] = useState<CreatorInfo | null>(null);
  const [loadError, setLoadError] = useState("");
  const [title, setTitle] = useState(words ?? "");
  const [privacy, setPrivacy] = useState<TikTokPrivacy | "">("");
  const [comment, setComment] = useState(false);
  const [duet, setDuet] = useState(false);
  const [stitch, setStitch] = useState(false);
  const [disclose, setDisclose] = useState(false);
  const [yourBrand, setYourBrand] = useState(false);
  const [branded, setBranded] = useState(false);
  const [aiMade, setAiMade] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<{ text: string; done: boolean; failed: boolean } | null>(null);
  const polls = useRef(0);

  // TikTok asks for the account's latest settings every time the post screen opens.
  useEffect(() => {
    if (!open || !status?.connected) return;
    let gone = false;
    setCreator(null);
    setLoadError("");
    void (async () => {
      const r = await fetch("/api/social/tiktok/creator", { cache: "no-store" }).catch(() => null);
      const d = r ? await r.json().catch(() => ({})) : {};
      if (gone) return;
      if (r?.ok) setCreator(d as CreatorInfo);
      else setLoadError(d.reconnect ? "Please connect TikTok again from your account page." : (d.error ?? "We couldn't reach TikTok. Please try again."));
    })();
    return () => {
      gone = true;
    };
  }, [open, status?.connected]);

  if (!status?.open) return null;
  if (result)
    return (
      <p className={result.failed ? "error small" : "small glass-line"}>
        {result.done ? <GlassIcon name="check" size={15} /> : result.failed ? null : <GlassIcon name="clock" size={15} />}
        {result.text}
      </p>
    );
  if (!open)
    return (
      <button className="btn btn-social btn-small" onClick={() => setOpen(true)}>
        Post to TikTok
      </button>
    );
  if (!status.connected)
    return (
      <div className="tt-post">
        <p className="small">Connect your TikTok once, then post with one click.</p>
        <a className="btn btn-small" href={connectHref()}>
          Connect TikTok
        </a>
      </div>
    );
  if (loadError)
    return (
      <div className="tt-post">
        <span className="error small">{loadError}</span>
        <button className="btn btn-light btn-small" onClick={() => setOpen(false)}>
          Close
        </button>
      </div>
    );
  if (!creator) return <p className="muted small">Checking your TikTok account…</p>;

  const disclosure = { on: disclose, yourBrand, branded };
  const blocker = postBlocker({ privacy: privacy || undefined, disclosure, seconds }, creator);
  const agree = agreeLine(disclosure);
  const label = labelNote(disclosure);
  const tooLong = Boolean(seconds && seconds > creator.maxSeconds);

  async function check(id: string) {
    const r = await fetch(`/api/social/tiktok/status?id=${encodeURIComponent(id)}`, { cache: "no-store" }).catch(() => null);
    const d = r?.ok ? await r.json().catch(() => null) : null;
    if (d?.text) setResult(d);
    polls.current += 1;
    if ((!d || (!d.done && !d.failed)) && polls.current < 24) setTimeout(() => void check(id), 5000);
  }

  async function post() {
    setError("");
    if (blocker) return setError(blocker);
    setBusy(true);
    const r = await fetch("/api/social/tiktok/post", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ videoUrl: url, title, privacy, allowComment: comment, allowDuet: duet, allowStitch: stitch, disclosure, aiMade, seconds }),
    }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    setBusy(false);
    if (r?.ok && d.publishId) {
      setResult({ done: false, failed: false, text: "Sent to TikTok. It may take a few minutes to process and show on your profile." });
      polls.current = 0;
      setTimeout(() => void check(d.publishId), 4000);
      return;
    }
    if (d.reconnect) return setError("Please connect TikTok again from your account page.");
    setError(d.error ?? "TikTok didn't accept the post. Please try again.");
  }

  return (
    <div className="tt-post">
      <span className="small tt-who">
        {creator.avatar && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={creator.avatar} alt="" width={22} height={22} />
        )}
        Posting to <strong>{creator.nickname}</strong>
        {creator.username ? ` (@${creator.username})` : ""}
      </span>
      {tooLong && (
        <span className="error small">
          This TikTok account can post videos up to {Math.floor(creator.maxSeconds)} seconds long. This one is {Math.round(seconds!)} seconds.
        </span>
      )}
      <label className="small">
        Title
        <textarea rows={3} value={title} maxLength={TT_TITLE_MAX} onChange={(e) => setTitle(e.target.value)} />
      </label>
      <label className="small">
        Who can see this video?
        <select value={privacy} onChange={(e) => setPrivacy(e.target.value as TikTokPrivacy)}>
          <option value="" disabled>
            Choose…
          </option>
          {creator.privacyOptions.map((p) => {
            const blocked = p === "SELF_ONLY" && disclose && branded;
            return (
              <option key={p} value={p} disabled={blocked} title={blocked ? BRANDED_PRIVATE : undefined}>
                {privacyName(p)}
                {blocked ? " (not for branded content)" : ""}
              </option>
            );
          })}
        </select>
      </label>
      <fieldset className="small tt-checks">
        <legend>Allow users to</legend>
        <label className={creator.commentOff ? "tt-off" : ""}>
          <input type="checkbox" checked={comment && !creator.commentOff} disabled={creator.commentOff} onChange={(e) => setComment(e.target.checked)} /> Comment
        </label>
        <label className={creator.duetOff ? "tt-off" : ""}>
          <input type="checkbox" checked={duet && !creator.duetOff} disabled={creator.duetOff} onChange={(e) => setDuet(e.target.checked)} /> Duet
        </label>
        <label className={creator.stitchOff ? "tt-off" : ""}>
          <input type="checkbox" checked={stitch && !creator.stitchOff} disabled={creator.stitchOff} onChange={(e) => setStitch(e.target.checked)} /> Stitch
        </label>
      </fieldset>
      <fieldset className="small tt-checks">
        <label>
          <input
            type="checkbox"
            checked={disclose}
            onChange={(e) => {
              setDisclose(e.target.checked);
              if (!e.target.checked) {
                setYourBrand(false);
                setBranded(false);
              }
            }}
          />{" "}
          Disclose video content
        </label>
        <span className="muted">Turn on to say this video promotes goods or services in exchange for something of value, or promotes you or your business.</span>
        {disclose && (
          <>
            <label>
              <input type="checkbox" checked={yourBrand} onChange={(e) => setYourBrand(e.target.checked)} /> Your brand
              <span className="muted"> (you&apos;re promoting yourself or your own business)</span>
            </label>
            <label className={privacy === "SELF_ONLY" ? "tt-off" : ""} title={privacy === "SELF_ONLY" ? BRANDED_PRIVATE : undefined}>
              <input type="checkbox" checked={branded} disabled={privacy === "SELF_ONLY"} onChange={(e) => setBranded(e.target.checked)} /> Branded content
              <span className="muted"> (you&apos;re promoting another brand or a third party)</span>
            </label>
            {privacy === "SELF_ONLY" && <span className="muted">{BRANDED_PRIVATE}</span>}
            {label && <span>{label}</span>}
            {!yourBrand && !branded && <span className="muted">{PICK_ONE}</span>}
          </>
        )}
      </fieldset>
      <label className="small tt-ai">
        <input type="checkbox" checked={aiMade} onChange={(e) => setAiMade(e.target.checked)} /> Label as AI-generated
      </label>
      <p className="muted small">
        {agree.branded ? (
          <>
            By posting, you agree to TikTok&apos;s{" "}
            <a href={TT_BRANDED_URL} target="_blank" rel="noreferrer">
              Branded Content Policy
            </a>{" "}
            and{" "}
            <a href={TT_MUSIC_URL} target="_blank" rel="noreferrer">
              Music Usage Confirmation
            </a>
            .
          </>
        ) : (
          <>
            By posting, you agree to TikTok&apos;s{" "}
            <a href={TT_MUSIC_URL} target="_blank" rel="noreferrer">
              Music Usage Confirmation
            </a>
            .
          </>
        )}
      </p>
      {error && <span className="error small">{error}</span>}
      <div>
        <span title={blocker || undefined}>
          <button className="btn btn-go btn-small" disabled={busy || Boolean(blocker)} onClick={post}>
            {busy ? "Sending…" : "Post"}
          </button>
        </span>{" "}
        <button className="btn btn-light btn-small" disabled={busy} onClick={() => setOpen(false)}>
          Cancel
        </button>
      </div>
      {blocker && !tooLong && <span className="muted small">{blocker}</span>}
    </div>
  );
}
