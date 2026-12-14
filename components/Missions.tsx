"use client";

// "Your first missions" for the Founding 100 testers (Rob, 2026-12-14).
// Four short jobs (a product photo, an ad, a Post Everywhere set, Final check),
// three quick questions after each, and a short end survey. Answers go to the
// Owner page and its spreadsheet (app/api/tester-feedback, lib/testerFeedback.ts).

import { useCallback, useEffect, useRef, useState } from "react";
import { GlassIcon } from "./GlassIcon";
import type { Place } from "@/lib/help";
import {
  EMPTY_PROGRESS,
  MISS_CHOICES,
  MISSION_EVENT,
  MISSION_IDS,
  MISSION_KEY,
  MISSIONS,
  PRICE_CHOICES,
  RIGHT_WORDS,
  USE_FOR_REAL,
  USE_WORDS,
  doneCount,
  isDone,
  missionById,
  readProgress,
  waitingQuestions,
  type MissionId,
  type MissionProgress,
  type UseForReal,
} from "@/lib/missions";
import { MAX_COMMENT, MAX_SHORT } from "@/lib/testerFeedback";

const TOASTY = "/brand/toasty-face.webp";

// ---------- progress ----------

export type Missions = {
  progress: MissionProgress;
  complete: (id: MissionId) => void;
  answered: (id: MissionId) => void;
  surveyDone: () => void;
  setHidden: (hidden: boolean) => void;
  /** A mission just finished whose questions haven't been asked yet (for the small "3 quick questions?" note). */
  fresh: MissionId | null;
  dismissFresh: () => void;
};

function load(): MissionProgress {
  try {
    return readProgress(localStorage.getItem(MISSION_KEY));
  } catch {
    return { ...EMPTY_PROGRESS };
  }
}

export function useMissions(): Missions {
  const [progress, setProgress] = useState<MissionProgress>(EMPTY_PROGRESS);
  const [fresh, setFresh] = useState<MissionId | null>(null);
  const ref = useRef(progress);

  const save = useCallback((next: MissionProgress) => {
    ref.current = next;
    setProgress(next);
    try {
      localStorage.setItem(MISSION_KEY, JSON.stringify(next));
    } catch {
      // storage full or blocked: progress still shows for this visit
    }
  }, []);

  useEffect(() => {
    const p = load();
    ref.current = p;
    setProgress(p);
  }, []);

  const complete = useCallback(
    (id: MissionId) => {
      const p = ref.current;
      if (isDone(p, id)) return;
      save({ ...p, done: { ...p.done, [id]: Date.now() }, hidden: false });
      setFresh(id);
    },
    [save],
  );

  useEffect(() => {
    const on = (e: Event) => {
      const id = (e as CustomEvent).detail;
      if ((MISSION_IDS as readonly string[]).includes(id)) complete(id as MissionId);
    };
    window.addEventListener(MISSION_EVENT, on);
    return () => window.removeEventListener(MISSION_EVENT, on);
  }, [complete]);

  return {
    progress,
    complete,
    answered: (id) => {
      const p = ref.current;
      save({ ...p, answered: { ...p.answered, [id]: true }, done: { ...p.done, [id]: p.done[id] ?? Date.now() } });
      setFresh((f) => (f === id ? null : f));
    },
    surveyDone: () => save({ ...ref.current, surveyDone: true }),
    setHidden: (hidden) => save({ ...ref.current, hidden }),
    fresh,
    dismissFresh: () => setFresh(null),
  };
}

// ---------- the checklist card ----------

export function MissionsCard({
  m,
  onGo,
  onAsk,
  onSurvey,
  compact,
}: {
  m: Missions;
  onGo: (p: Place) => void;
  onAsk: (id: MissionId) => void;
  onSurvey: () => void;
  compact?: boolean;
}) {
  const p = m.progress;
  const count = doneCount(p);
  const all = count === MISSION_IDS.length;
  const finished = all && waitingQuestions(p).length === 0 && p.surveyDone;
  return (
    <section className={compact ? "missions missions-compact" : "missions"} aria-label="Your first missions">
      <div className="missions-head">
        <GlassIcon name="target" size={22} tile />
        <div className="missions-title">
          <h2>{finished ? "Missions complete. Thank you!" : "Your first missions"}</h2>
          <p className="muted small">
            {finished
              ? "You've helped shape ToastyFly. Keep using it, and press Feedback or Tell us what broke any time."
              : "Four short jobs to try what ToastyFly is for. After each one we ask 3 quick questions, so your time turns straight into fixes."}
          </p>
        </div>
        <span className="missions-count" aria-label={`${count} of 4 done`}>
          {count}/4
        </span>
        {!compact && (
          <button className="link missions-hide" onClick={() => m.setHidden(true)} title="Hide the missions. Bring them back from the menu.">
            Hide
          </button>
        )}
      </div>
      <div className="missions-bar" aria-hidden>
        <span style={{ width: `${(count / 4) * 100}%` }} />
      </div>
      <ol className="missions-list">
        {MISSIONS.map((mi, i) => {
          const done = isDone(p, mi.id);
          const asked = !!p.answered[mi.id];
          return (
            <li key={mi.id} className={done ? "mission done" : "mission"}>
              <span className="mission-mark" aria-hidden>
                {done ? <GlassIcon name="check" size={16} /> : i + 1}
              </span>
              <span className="mission-text">
                <strong>{mi.title}</strong>
                {!done && <span className="muted small">{mi.how}</span>}
                {done && !asked && <span className="muted small">Done. Tell us how it went in 3 quick questions.</span>}
                {done && asked && <span className="muted small">Done, and thanks for your answers.</span>}
              </span>
              {!done ? (
                <button className="btn btn-small" onClick={() => onGo(mi.go)}>
                  {mi.goLabel}
                </button>
              ) : !asked ? (
                <button className="btn btn-small btn-glass-go" onClick={() => onAsk(mi.id)}>
                  3 quick questions
                </button>
              ) : null}
            </li>
          );
        })}
        <li className={p.surveyDone ? "mission done mission-survey" : "mission mission-survey"}>
          <span className="mission-mark" aria-hidden>
            {p.surveyDone ? <GlassIcon name="check" size={16} /> : <GlassIcon name="star" size={15} />}
          </span>
          <span className="mission-text">
            <strong>Last step: 3 questions about ToastyFly</strong>
            <span className="muted small">
              {p.surveyDone ? "Sent. Thank you!" : all ? "What you'd pay, what nearly made you quit, and the tool you'd miss most." : "Opens when the four missions are done. Short on time? You can answer it now."}
            </span>
          </span>
          {!p.surveyDone && (
            <button className={all ? "btn btn-small btn-glass-go" : "btn btn-small"} onClick={onSurvey}>
              {all ? "Answer now" : "Answer early"}
            </button>
          )}
        </li>
      </ol>
    </section>
  );
}

// ---------- "Mission done" note ----------

export function MissionDoneNote({ id, onAsk, onLater }: { id: MissionId; onAsk: () => void; onLater: () => void }) {
  const mi = missionById(id)!;
  return (
    <div className="mission-note" role="status">
      <GlassIcon name="check" size={20} tile />
      <span className="mission-note-text">
        <strong>Mission done: {mi.title.replace(/^Make one /, "").replace(/^See /, "")}</strong>
        <span className="muted small">3 quick questions? It takes 20 seconds.</span>
      </span>
      <button className="btn btn-small btn-glass-go" onClick={onAsk}>
        Answer
      </button>
      <button className="link" onClick={onLater}>
        Later
      </button>
    </div>
  );
}

// ---------- shared bits ----------

function useEscape(onClose: () => void) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);
}

async function send(body: Record<string, unknown>): Promise<string | null> {
  const r = await fetch("/api/tester-feedback", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
  const d = r ? await r.json().catch(() => ({})) : {};
  if (r?.status === 401) return "Please sign in again, then send this. Your answers are still here.";
  if (!r?.ok) return d.error ?? "Sorry, that didn't send. Please check your connection and try again.";
  return null;
}

function Thanks({ title, text, onClose }: { title: string; text: string; onClose: () => void }) {
  return (
    <div className="feedback-thanks">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={TOASTY} alt="" width={72} height={72} />
      <h2>{title}</h2>
      <p>{text}</p>
      <div className="feedback-actions">
        <button className="generate small" onClick={onClose}>
          Back to the studio
        </button>
      </div>
    </div>
  );
}

function Choices<T extends string>({ label, options, value, onPick, words }: { label: string; options: readonly T[]; value: T | ""; onPick: (v: T) => void; words?: Record<string, string> }) {
  return (
    <div className="feedback-chips" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={o} type="button" role="radio" aria-checked={value === o} className={value === o ? "feedback-chip on" : "feedback-chip"} onClick={() => onPick(o)}>
          {words?.[o] ?? o}
        </button>
      ))}
    </div>
  );
}

// ---------- the 3 questions after a mission ----------

export function MissionCheckin({ id, page, onSent, onClose }: { id: MissionId; page: string; onSent: () => void; onClose: () => void }) {
  const mi = missionById(id)!;
  const [right, setRight] = useState(0);
  const [wrong, setWrong] = useState("");
  const [real, setReal] = useState<UseForReal | "">("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  useEscape(onClose);

  const ready = right > 0 && !!real && !busy;

  async function post() {
    if (!ready) return;
    setBusy(true);
    setError(null);
    const err = await send({ kind: "mission", mission: id, rightFirstTime: right, whatWrong: wrong, useForReal: real, page });
    setBusy(false);
    if (err) return setError(err);
    setSent(true);
    onSent();
  }

  return (
    <div className="overlay" onClick={onClose}>
      <div className="feedback-box" role="dialog" aria-modal="true" aria-label={`3 quick questions: ${mi.title}`} onClick={(e) => e.stopPropagation()}>
        <button className="feedback-x" onClick={onClose} aria-label="Close">
          ×
        </button>
        {sent ? (
          <Thanks title="Thank you!" text="Your answers went straight to the team. That's one more thing we can fix or keep." onClose={onClose} />
        ) : (
          <>
            <div className="feedback-head">
              <GlassIcon name="target" size={22} tile />
              <div>
                <h2>{mi.title}: 3 quick questions</h2>
                <p className="muted small">Be honest. A low score with one line of why helps us more than a polite 5.</p>
              </div>
            </div>

            <div className="feedback-step">
              <span className="feedback-label">1. {mi.ask.right}</span>
              <div className="scale-row" role="radiogroup" aria-label="1 to 5">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button key={n} type="button" role="radio" aria-checked={right === n} className={right === n ? "scale-btn on" : "scale-btn"} onClick={() => setRight(n)}>
                    {n}
                  </button>
                ))}
                <span className="feedback-star-word muted small">{right ? RIGHT_WORDS[right] : "1 = not at all, 5 = spot on"}</span>
              </div>
            </div>

            <div className="feedback-step">
              <label className="feedback-label" htmlFor="mission-wrong">
                2. {mi.ask.wrong} <span className="muted small">(optional)</span>
              </label>
              <textarea id="mission-wrong" rows={3} maxLength={MAX_SHORT} placeholder={right >= 5 ? "Nothing? Great. Or tell us what you liked." : "For example: the label was blurry, the colours were off, it took too long."} value={wrong} onChange={(e) => setWrong(e.target.value)} />
            </div>

            <div className="feedback-step">
              <span className="feedback-label">3. {mi.ask.real}</span>
              <Choices label="Would you use it for real" options={USE_FOR_REAL} value={real} onPick={setReal} words={USE_WORDS} />
            </div>

            {error && <p className="error">{error}</p>}
            <div className="feedback-actions">
              <span className="muted small">{!right ? "Pick a number from 1 to 5." : !real ? "Pick yes, maybe or no." : "Sending is free."}</span>
              <button className="generate small" disabled={!ready} onClick={post}>
                {busy ? "Sending…" : "Send answers"}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// ---------- the end survey ----------

export function EndSurvey({ page, onSent, onClose }: { page: string; onSent: () => void; onClose: () => void }) {
  const [price, setPrice] = useState<(typeof PRICE_CHOICES)[number] | "">("");
  const [quit, setQuit] = useState("");
  const [miss, setMiss] = useState<(typeof MISS_CHOICES)[number] | "">("");
  const [more, setMore] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  useEscape(onClose);

  const ready = (!!price || !!miss || !!quit.trim() || !!more.trim()) && !busy;

  async function post() {
    if (!ready) return;
    setBusy(true);
    setError(null);
    const err = await send({ kind: "survey", price, almostQuit: quit, missMost: miss, comment: more, page });
    setBusy(false);
    if (err) return setError(err);
    setSent(true);
    onSent();
  }

  return (
    <div className="overlay" onClick={onClose}>
      <div className="feedback-box" role="dialog" aria-modal="true" aria-label="Last step: 3 questions" onClick={(e) => e.stopPropagation()}>
        <button className="feedback-x" onClick={onClose} aria-label="Close">
          ×
        </button>
        {sent ? (
          <Thanks title="That's everything. Thank you!" text="You've helped decide what ToastyFly costs, what we fix first and what we never take away. We read every answer." onClose={onClose} />
        ) : (
          <>
            <div className="feedback-head">
              <GlassIcon name="star" size={22} tile />
              <div>
                <h2>Last step: 3 questions</h2>
                <p className="muted small">About ToastyFly as a whole. Answer what you can; every answer helps.</p>
              </div>
            </div>

            <div className="feedback-step">
              <span className="feedback-label">1. What would you happily pay for ToastyFly?</span>
              <Choices label="Price" options={PRICE_CHOICES} value={price} onPick={setPrice} />
            </div>

            <div className="feedback-step">
              <label className="feedback-label" htmlFor="survey-quit">
                2. What almost made you quit?
              </label>
              <textarea id="survey-quit" rows={3} maxLength={MAX_SHORT} placeholder="The moment you nearly closed the tab, and why." value={quit} onChange={(e) => setQuit(e.target.value)} />
            </div>

            <div className="feedback-step">
              <span className="feedback-label">3. Which tool would you miss most if it went away?</span>
              <Choices label="Tool you'd miss most" options={MISS_CHOICES} value={miss} onPick={setMiss} />
            </div>

            <div className="feedback-step">
              <label className="feedback-label" htmlFor="survey-more">
                Anything else? <span className="muted small">(optional)</span>
              </label>
              <textarea id="survey-more" rows={2} maxLength={MAX_COMMENT} value={more} onChange={(e) => setMore(e.target.value)} />
            </div>

            {error && <p className="error">{error}</p>}
            <div className="feedback-actions">
              <span className="muted small">{ready || busy ? "Sending is free." : "Answer at least one question."}</span>
              <button className="generate small" disabled={!ready} onClick={post}>
                {busy ? "Sending…" : "Send answers"}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
