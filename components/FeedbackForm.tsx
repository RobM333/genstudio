"use client";

// "Feedback" for the Founding 100 testers (Rob, 2026-12-04): pick the feature,
// give it stars if you like, write what you think, press Post. Opens from the
// studio menu, the slim icon strip and the phone's All tools sheet.

import { useEffect, useRef, useState } from "react";
import { GlassIcon } from "./GlassIcon";
import { FEEDBACK_FEATURES, MAX_COMMENT, featureForPage, type FeedbackFeature } from "@/lib/testerFeedback";

const TOASTY = "/brand/toasty-face.webp";
const STAR_WORDS = ["", "Not great", "Could be better", "OK", "Good", "Love it"];

export default function FeedbackForm({ page, onClose }: { page: string; onClose: () => void }) {
  const [feature, setFeature] = useState<FeedbackFeature | "">(() => featureForPage(page));
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const boxRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);

  const canPost = !!feature && (comment.trim().length > 0 || rating > 0) && !busy;

  async function post() {
    if (!canPost) return;
    setBusy(true);
    setError(null);
    const r = await fetch("/api/tester-feedback", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ feature, rating: rating || null, comment, page }),
    }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    setBusy(false);
    if (r?.status === 401) return setError("Please sign in again, then post your feedback. Your words are still here.");
    if (!r?.ok) return setError(d.error ?? "Sorry, that didn't send. Please check your connection and try again.");
    setSent(true);
  }

  function again() {
    setSent(false);
    setRating(0);
    setComment("");
    setFeature("");
  }

  const shown = hover || rating;

  return (
    <div className="overlay" onClick={onClose}>
      <div className="feedback-box" role="dialog" aria-modal="true" aria-label="Send feedback" onClick={(e) => e.stopPropagation()}>
        <button className="feedback-x" onClick={onClose} aria-label="Close">
          ×
        </button>
        {sent ? (
          <div className="feedback-thanks">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={TOASTY} alt="" width={72} height={72} />
            <h2>Thank you!</h2>
            <p>Your feedback went straight to the team. We read every single one, and it helps us make ToastyFly better for you.</p>
            <div className="feedback-actions">
              <button className="btn" onClick={again}>
                Send more feedback
              </button>
              <button className="generate small" onClick={onClose}>
                Back to the studio
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="feedback-head">
              <GlassIcon name="feedback" size={22} tile />
              <div>
                <h2>Tell us what you think</h2>
                <p className="muted small">You&apos;re one of our first members, so your thoughts shape what we build next. Good or bad, we want to hear it.</p>
              </div>
            </div>

            <div className="feedback-step">
              <span className="feedback-label">1. Which feature is it about?</span>
              <div className="feedback-chips" role="radiogroup" aria-label="Feature">
                {FEEDBACK_FEATURES.map((f) => (
                  <button
                    key={f}
                    type="button"
                    role="radio"
                    aria-checked={feature === f}
                    className={feature === f ? "feedback-chip on" : "feedback-chip"}
                    onClick={() => {
                      setFeature(f);
                      boxRef.current?.focus({ preventScroll: true });
                    }}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>

            <div className="feedback-step">
              <span className="feedback-label">
                2. How would you rate it? <span className="muted small">(optional)</span>
              </span>
              <div className="feedback-stars" role="radiogroup" aria-label="Stars" onMouseLeave={() => setHover(0)}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    role="radio"
                    aria-checked={rating === n}
                    aria-label={`${n} star${n === 1 ? "" : "s"}`}
                    className={n <= shown ? "feedback-star on" : "feedback-star"}
                    onMouseEnter={() => setHover(n)}
                    onClick={() => setRating(rating === n ? 0 : n)}
                  >
                    <GlassIcon name="star" size={26} />
                  </button>
                ))}
                <span className="feedback-star-word muted small">{STAR_WORDS[shown] ?? ""}</span>
              </div>
            </div>

            <div className="feedback-step">
              <label className="feedback-label" htmlFor="feedback-comment">
                3. Your comments
              </label>
              <textarea
                id="feedback-comment"
                ref={boxRef}
                rows={5}
                maxLength={MAX_COMMENT}
                placeholder="What worked? What was confusing? What would you love it to do?"
                value={comment}
                onChange={(e) => setComment(e.target.value)}
              />
            </div>

            {error && <p className="error">{error}</p>}
            <div className="feedback-actions">
              <span className="muted small">{!feature ? "Pick a feature to post." : !canPost && !busy ? "Write a comment or pick some stars." : "Posting is free."}</span>
              <button className="generate small" disabled={!canPost} onClick={post}>
                {busy ? "Posting…" : "Post feedback"}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
