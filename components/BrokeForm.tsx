"use client";

// "Tell us what broke" for the Founding 100 testers (Rob, 2026-12-14). One box
// to say what went wrong; the page they're on, their latest job and their
// browser are attached automatically, so nobody has to explain the technical bits.

import { useEffect, useState } from "react";
import { GlassIcon } from "./GlassIcon";
import { MAX_COMMENT, pageName } from "@/lib/testerFeedback";

const TOASTY = "/brand/toasty-face.webp";

/** The latest job, in a line the team can read. Made by the studio from the result on screen (or the newest one). */
export type BrokeJob = { summary: string } | null;

function deviceLine(): string {
  if (typeof window === "undefined") return "";
  const ua = navigator.userAgent;
  const browser = /Edg\//.test(ua) ? "Edge" : /OPR\//.test(ua) ? "Opera" : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "Other browser";
  const os = /iPhone|iPad/.test(ua) ? "iPhone/iPad" : /Android/.test(ua) ? "Android" : /Windows/.test(ua) ? "Windows" : /Mac OS X/.test(ua) ? "Mac" : /Linux/.test(ua) ? "Linux" : "";
  return `${browser}${os ? ` on ${os}` : ""}, screen ${window.innerWidth}x${window.innerHeight}`;
}

export default function BrokeForm({ page, job, onClose }: { page: string; job: BrokeJob; onClose: () => void }) {
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [device, setDevice] = useState("");

  useEffect(() => {
    setDevice(deviceLine());
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);

  const ready = comment.trim().length > 0 && !busy;

  async function post() {
    if (!ready) return;
    setBusy(true);
    setError(null);
    const r = await fetch("/api/tester-feedback", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "broke", comment, page, job: job?.summary ?? "", device }),
    }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    setBusy(false);
    if (r?.status === 401) return setError("Please sign in again, then send this. Your words are still here.");
    if (!r?.ok) return setError(d.error ?? "Sorry, that didn't send. Please check your connection and try again.");
    setSent(true);
  }

  return (
    <div className="overlay" onClick={onClose}>
      <div className="feedback-box" role="dialog" aria-modal="true" aria-label="Tell us what broke" onClick={(e) => e.stopPropagation()}>
        <button className="feedback-x" onClick={onClose} aria-label="Close">
          ×
        </button>
        {sent ? (
          <div className="feedback-thanks">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={TOASTY} alt="" width={72} height={72} />
            <h2>Got it, thank you!</h2>
            <p>The team has your note with the page and job attached, so we can find it fast. If a job failed, its credits come back to you automatically.</p>
            <div className="feedback-actions">
              <button className="generate small" onClick={onClose}>
                Back to the studio
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="feedback-head">
              <GlassIcon name="wrench" size={22} tile />
              <div>
                <h2>Tell us what broke</h2>
                <p className="muted small">Say what happened in your own words. We attach the technical details for you.</p>
              </div>
            </div>

            <div className="feedback-step">
              <label className="feedback-label" htmlFor="broke-comment">
                What went wrong?
              </label>
              <textarea
                id="broke-comment"
                rows={5}
                autoFocus
                maxLength={MAX_COMMENT}
                placeholder="For example: I pressed Make it and nothing happened. Or: the video stopped halfway."
                value={comment}
                onChange={(e) => setComment(e.target.value)}
              />
            </div>

            <div className="broke-attached">
              <span className="feedback-label">Attached automatically</span>
              <ul>
                <li>
                  <GlassIcon name="paperclip" size={14} /> Page: {pageName(page) || "Studio"}
                </li>
                <li>
                  <GlassIcon name="paperclip" size={14} /> Latest job: {job?.summary ?? "none yet"}
                </li>
                {device && (
                  <li>
                    <GlassIcon name="paperclip" size={14} /> {device}
                  </li>
                )}
              </ul>
            </div>

            {error && <p className="error">{error}</p>}
            <div className="feedback-actions">
              <span className="muted small">{ready || busy ? "Sending is free." : "Write a few words about what happened."}</span>
              <button className="generate small" disabled={!ready} onClick={post}>
                {busy ? "Sending…" : "Send to the team"}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
