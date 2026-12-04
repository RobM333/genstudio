"use client";

// Beside a finished result: the rest of the "Give me ideas" list, ready to make
// next, and "Write the post words" (hook, caption and hashtags to copy).

import { useState } from "react";
import type { Idea, IdeaPostWords } from "@/lib/ideas";
import type { AppMode } from "@/lib/config";
import type { BrandInfo } from "@/lib/brand";
import { InlineIcon, IconText } from "./GlassIcon";

export function OtherIdeas({ ideas, made, current, onMake }: { ideas: Idea[]; made: (i: Idea) => boolean; current?: Idea; onMake: (i: Idea) => void }) {
  const [open, setOpen] = useState(false);
  if (ideas.length < 2) return null;
  const left = ideas.filter((i) => !made(i)).length;
  return (
    <div className="other-ideas">
      <button className="other-ideas-head" onClick={() => setOpen(!open)} aria-expanded={open}>
        <strong><InlineIcon name="bulb" /> {left ? `Make your other ${left} idea${left === 1 ? "" : "s"}` : `Your ${ideas.length} ideas`}</strong>
        <span className="muted small">{left ? "" : "all made"}</span>
        <span className="other-ideas-toggle">{open ? "Hide" : "Show"}</span>
      </button>
      {open && (
        <ul>
          {ideas.map((i, n) => {
            const done = made(i);
            const here = current?.prompt === i.prompt;
            return (
              <li key={`${n}-${i.title}`} className={here ? "here" : ""}>
                <span className="other-ideas-text">
                  <strong>
                    {i.day ? `${i.day}: ` : ""}
                    {i.title || `Idea ${n + 1}`}
                  </strong>
                  <span className="muted small">
                    <IconText text={i.kind === "video" ? `🎬 ${i.seconds || 5}s video` : "🖼️ Picture"} /> · {i.shape === "9:16" ? "Tall" : i.shape === "16:9" ? "Wide" : "Square"}
                    {here ? " · this one" : done ? " · made ✓" : ""}
                  </span>
                </span>
                {!here && (
                  <button className={done ? "pill" : "pill active"} onClick={() => onMake(i)}>
                    {done ? "Make again" : "Make this"}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {open && <p className="muted small">Each one opens ready to go, with its estimated price shown before you press Generate.</p>}
    </div>
  );
}

export function PostWords({
  itemId,
  kind,
  about,
  title,
  business,
  brand,
  mode,
  words,
  onWords,
}: {
  itemId: string;
  kind: "image" | "video";
  about: string;
  title?: string;
  business?: string;
  brand?: BrandInfo;
  mode: AppMode;
  words?: IdeaPostWords;
  onWords: (id: string, w: IdeaPostWords) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  async function write() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/ideas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "words", kind, example: about.slice(0, 2000), goal: (title ?? "").slice(0, 300), business: (business ?? "").slice(0, 400), brand }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.words) throw new Error(data.error ?? "Couldn't write the words right now. Please try again.");
      onWords(itemId, data.words as IdeaPostWords);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const text = words ? [words.hook, words.caption, words.hashtags.map((t) => `#${t}`).join(" ")].filter(Boolean).join("\n\n") : "";

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setError("Couldn't copy. Press and hold the words to copy them.");
    }
  }

  return (
    <div className="post-words">
      {!words ? (
        <button className="director-ask" onClick={write} disabled={busy || mode === "locked"}>
          <span>
            <InlineIcon name="pencil" /> <strong>{busy ? "Writing your post..." : "Write the post words"}</strong>
            <span className="muted small"> A hook, a caption and hashtags to paste with this {kind === "video" ? "video" : "picture"}.</span>
          </span>
          <span className="tag">Free</span>
        </button>
      ) : (
        <>
          <div className="post-words-head">
            <strong><InlineIcon name="pencil" /> Words to post with it</strong>
            <span>
              <button className="pill active" onClick={copy}>
                {copied ? "Copied ✓" : "Copy"}
              </button>
              <button className="pill" onClick={write} disabled={busy}>
                {busy ? "Writing..." : "Write different words"}
              </button>
            </span>
          </div>
          <p className="post-words-text">{text}</p>
          {mode === "demo" && <p className="muted small">Demo mode: simple example words. Live, they&apos;re written for your post and your brand.</p>}
        </>
      )}
      {error && <p className="error small">{error}</p>}
    </div>
  );
}
