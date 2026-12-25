"use client";

// "Post to YouTube" under a finished video in Post Everywhere, and the YouTube
// connection on the account page. While Google is still checking the app only
// the owner sees these (the server decides; see lib/social/youtube.ts).
// YouTube's API terms ask for: the person's own channel only, a "made for kids"
// choice before upload, and a line saying uploading confirms the video follows
// YouTube's Terms of Service.

import { useEffect, useState } from "react";
import { GlassIcon } from "./GlassIcon";
import { suggestTitle, YOUTUBE_TERMS_URL, YT_DESCRIPTION_MAX, YT_PRIVACY, YT_TITLE_MAX, type YouTubePrivacy } from "@/lib/social/youtubeRules";

type Status = { open: boolean; connected?: boolean; email?: string | null };

export function useYouTube() {
  const [status, setStatus] = useState<Status | null>(null);
  async function load() {
    const r = await fetch("/api/social/youtube", { cache: "no-store" }).catch(() => null);
    setStatus(r?.ok ? await r.json().catch(() => ({ open: false })) : { open: false });
  }
  useEffect(() => {
    void load();
  }, []);
  return { status, reload: load };
}

function connectHref() {
  const back = typeof window === "undefined" ? "/studio" : window.location.pathname + window.location.search;
  return `/api/social/youtube/start?back=${encodeURIComponent(back.replace(/([?&])youtube=[^&]*&?/, "$1").replace(/[?&]$/, ""))}`;
}

/** What Google's answer means, for the note shown after coming back from Google. */
export function youtubeReturnNote(): string {
  if (typeof window === "undefined") return "";
  const r = new URLSearchParams(window.location.search).get("youtube");
  if (r === "connected") return "YouTube is connected. You can post your videos to your channel now.";
  if (r === "cancelled") return "YouTube wasn't connected. You can try again any time.";
  if (r === "noupload") return "YouTube wasn't connected because the upload box wasn't ticked on Google's screen. Please try again and tick it.";
  if (r === "failed") return "We couldn't connect YouTube. Please try again.";
  return "";
}

export function YouTubeConnection() {
  const { status, reload } = useYouTube();
  const [busy, setBusy] = useState(false);
  const [note] = useState(youtubeReturnNote);
  if (!status?.open) return null;
  async function disconnect() {
    setBusy(true);
    await fetch("/api/social/youtube", { method: "DELETE" }).catch(() => null);
    setBusy(false);
    void reload();
  }
  return (
    <section className="account-card">
      <h2>YouTube</h2>
      {note && <p className="small">{note}</p>}
      {status.connected ? (
        <>
          <p>
            YouTube is connected{status.email ? ` (${status.email})` : ""}. ToastyFly can upload the videos you choose to your own channel, and only when you
            press Upload.
          </p>
          <button className="btn btn-danger" disabled={busy} onClick={disconnect}>
            {busy ? "Disconnecting…" : "Disconnect YouTube"}
          </button>
          <p className="muted small">Disconnecting deletes our copy of your YouTube access straight away and cancels it at Google.</p>
        </>
      ) : (
        <>
          <p className="muted">Connect YouTube to post your videos straight to your channel from Post Everywhere.</p>
          <a className="btn" href={connectHref()}>
            Connect YouTube
          </a>
        </>
      )}
    </section>
  );
}

export default function YouTubePost({ url, w, h, seconds, words }: { url: string; w: number; h: number; seconds?: number; words?: string }) {
  const { status } = useYouTube();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState(() => suggestTitle(words ?? ""));
  const [description, setDescription] = useState(words ?? "");
  const [privacy, setPrivacy] = useState<YouTubePrivacy | "">("");
  const [kids, setKids] = useState<"" | "yes" | "no">("");
  const [aiMade, setAiMade] = useState(true); // YouTube's "altered or synthetic" label: on by default, since everything here is AI-made
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [posted, setPosted] = useState("");
  const short = h > w && (seconds === undefined || seconds <= 180);

  if (!status?.open) return null;
  if (posted)
    return (
      <p className="small glass-line">
        <GlassIcon name="check" size={15} /> Posted to YouTube.{" "}
        <a href={posted} target="_blank" rel="noreferrer">
          Open it
        </a>
        . It may take a few minutes to finish processing.
      </p>
    );
  if (!open)
    return (
      <button className="btn btn-social btn-small" onClick={() => setOpen(true)}>
        Post to YouTube
      </button>
    );
  if (!status.connected)
    return (
      <div className="yt-post">
        <p className="small">Connect your YouTube channel once, then post with one click.</p>
        <a className="btn btn-small" href={connectHref()}>
          Connect YouTube
        </a>
      </div>
    );

  async function upload() {
    setError("");
    if (!title.trim()) return setError("Please give the video a title.");
    if (!privacy) return setError("Please choose who can see it.");
    if (!kids) return setError("Please say whether the video is made for kids.");
    setBusy(true);
    const r = await fetch("/api/social/youtube/upload", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ videoUrl: url, title, description, privacy, madeForKids: kids === "yes", short, aiMade }),
    }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    setBusy(false);
    if (r?.ok && d.url) return setPosted(d.url);
    if (d.reconnect) return setError("Please connect YouTube again from your account page.");
    setError(d.error ?? "YouTube didn't accept the upload. Please try again.");
  }

  return (
    <div className="yt-post">
      <span className="small">
        Posting to {status.email ?? "your YouTube channel"}
        {short ? " as a Short" : ""}
      </span>
      <label className="small">
        Title
        <input value={title} maxLength={YT_TITLE_MAX} onChange={(e) => setTitle(e.target.value)} />
      </label>
      <label className="small">
        Description
        <textarea rows={3} value={description} maxLength={YT_DESCRIPTION_MAX} onChange={(e) => setDescription(e.target.value)} />
      </label>
      <label className="small">
        Who can see it?
        <select value={privacy} onChange={(e) => setPrivacy(e.target.value as YouTubePrivacy)}>
          <option value="" disabled>
            Choose…
          </option>
          {YT_PRIVACY.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
        </select>
      </label>
      <fieldset className="small yt-kids">
        <legend>Is this video made for kids?</legend>
        <label>
          <input type="radio" name={`kids-${url}`} checked={kids === "yes"} onChange={() => setKids("yes")} /> Yes, it&apos;s made for kids
        </label>
        <label>
          <input type="radio" name={`kids-${url}`} checked={kids === "no"} onChange={() => setKids("no")} /> No, it&apos;s not made for kids
        </label>
      </fieldset>
      <label className="small">
        <input type="checkbox" checked={aiMade} onChange={(e) => setAiMade(e.target.checked)} /> Label as AI-made (YouTube&apos;s &quot;altered or synthetic content&quot;)
      </label>
      <p className="muted small">
        By clicking Upload, you certify that this video complies with the{" "}
        <a href={YOUTUBE_TERMS_URL} target="_blank" rel="noreferrer">
          YouTube Terms of Service
        </a>
        .
      </p>
      {error && <span className="error small">{error}</span>}
      <div>
        <button className="btn btn-go btn-small" disabled={busy} onClick={upload}>
          {busy ? "Uploading…" : "Upload"}
        </button>{" "}
        <button className="btn btn-light btn-small" disabled={busy} onClick={() => setOpen(false)}>
          Cancel
        </button>
      </div>
    </div>
  );
}
