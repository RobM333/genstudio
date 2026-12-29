"use client";

// First-time help: the "What do you want to make?" cards, one-time tips from
// Toasty on each page, little ⓘ tips for jargon, the phone menu, and Toasty the
// helper chat in the corner.

import { Fragment, useEffect, useRef, useState } from "react";
import { GlassIcon } from "@/components/GlassIcon";
import SignOutButton from "@/components/account/SignOutButton";
import { FIRST_TIPS, INFO, MORE_LABEL, MORE_TOOLS, START_CARDS, TOOLS, toolFor, type HelpTurn, type Place } from "@/lib/help";

const TOASTY = "/brand/toasty-face.webp";
const TIPS_KEY = "toastyfly.tips.v1";
const CHAT_KEY = "toastyfly.toasty.chat.v1";
const FIRST_SEEN_KEY = "toastyfly.firstSeen.v1";

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // private mode: tips just show again next time
  }
}

/** True for a person's first two weeks, so "New" tags mean something. */
export function useIsNewcomer(): boolean {
  const [fresh, setFresh] = useState(true);
  useEffect(() => {
    let first = read<number>(FIRST_SEEN_KEY, 0);
    if (!first) {
      first = Date.now();
      write(FIRST_SEEN_KEY, first);
    }
    setFresh(Date.now() - first < 14 * 24 * 3600 * 1000);
  }, []);
  return fresh;
}

/** The big "What do you want to make?" cards on Home. The first one, My Product Studio, is the front door and runs full width. */
export function StartCards({ onGo }: { onGo: (p: Place) => void }) {
  return (
    <>
      <div className="start-cards" role="list">
        {START_CARDS.map((c, i) => (
          <button key={c.place} role="listitem" className={i === 0 ? "start-card start-hero" : "start-card"} onClick={() => onGo(c.place)}>
            <GlassIcon name={c.place} size={i === 0 ? 26 : 19} tile />
            <span className="start-text">
              <strong>
                {c.title}
                {i === 0 && <span className="start-here">Start here</span>}
              </strong>
              <span>{c.sub}</span>
            </span>
            <span className="start-arrow" aria-hidden>
              →
            </span>
          </button>
        ))}
      </div>
      <p className="start-more">
        <span>More tools:</span>
        {MORE_TOOLS.map((p) => (
          <button key={p} className="link" onClick={() => onGo(p)}>
            {toolFor(p)?.name}
          </button>
        ))}
      </p>
    </>
  );
}

/** A one-time tip from Toasty the first time someone opens a page. */
export function FirstTip({ place }: { place: Place }) {
  const text = FIRST_TIPS[place];
  const [seen, setSeen] = useState<string[] | null>(null);
  useEffect(() => setSeen(read<string[]>(TIPS_KEY, [])), []);
  if (!text || !seen || seen.includes(place)) return null;
  const close = () => {
    const next = [...seen, place];
    setSeen(next);
    write(TIPS_KEY, next);
  };
  return (
    <div className="first-tip" role="note">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={TOASTY} alt="" width={40} height={40} />
      <p>
        <strong>Toasty&apos;s tip:</strong> {text}
      </p>
      <button className="first-tip-ok" onClick={close}>
        Got it
      </button>
    </div>
  );
}

/** A small ⓘ next to a word new people may not know. Tap or hover to read one plain sentence. */
export function Info({ k, label }: { k: keyof typeof INFO; label?: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const off = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("click", off);
    return () => document.removeEventListener("click", off);
  }, [open]);
  return (
    <span className="info" ref={ref}>
      <button
        type="button"
        className="info-btn"
        aria-label={`What is ${label ?? k}?`}
        aria-expanded={open}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setOpen(!open);
        }}
      >
        i
      </button>
      {open && (
        <span className="info-pop" role="tooltip">
          {INFO[k]}
        </span>
      )}
    </span>
  );
}

/** The phone menu: four big buttons, with "More" opening every tool in plain words. */
export function MobileNav({ current, onGo, onFeedback }: { current: Place; onGo: (p: Place) => void; onFeedback?: () => void }) {
  const [more, setMore] = useState(false);
  const main: { place: Place; label: string }[] = [
    { place: "home", label: "Home" },
    { place: "create", label: "Create" },
    { place: "gallery", label: "Gallery" },
  ];
  const go = (p: Place) => {
    setMore(false);
    onGo(p);
  };
  useEffect(() => {
    document.body.classList.toggle("tools-open", more);
    return () => document.body.classList.remove("tools-open");
  }, [more]);
  return (
    <>
      <nav className="mobile-nav" aria-label="Main">
        {main.map((m) => (
          <button key={m.place} className={current === m.place ? "active" : ""} onClick={() => go(m.place)}>
            <GlassIcon name={m.place} size={20} />
            {m.label}
          </button>
        ))}
        <button className={more ? "active" : ""} onClick={() => setMore(!more)} aria-expanded={more}>
          <GlassIcon name="more" size={20} />
          All tools
        </button>
      </nav>
      {more && (
        <div className="mobile-more" role="dialog" aria-label="All tools">
          <div className="mobile-more-head">
            <strong>All tools</strong>
            <button className="link" onClick={() => setMore(false)}>
              Close
            </button>
          </div>
          {[false, true].map((extra) => (
            <Fragment key={String(extra)}>
              {extra && <div className="mobile-more-group">{MORE_LABEL}</div>}
              {TOOLS.filter((t) => !!t.more === extra && t.place !== "pricing").map((t) => (
                <button key={t.place} className="mobile-tool" onClick={() => go(t.place)}>
                  <GlassIcon name={t.place} size={20} tile />
                  <span className="start-text">
                    <strong>{t.name}</strong>
                    <span>{t.plain}</span>
                  </span>
                </button>
              ))}
            </Fragment>
          ))}
          {onFeedback && (
            <button
              className="mobile-tool"
              onClick={() => {
                setMore(false);
                onFeedback();
              }}
            >
              <GlassIcon name="feedback" size={20} tile />
              <span className="start-text">
                <strong>Feedback</strong>
                <span>Tell us what you think of any feature. We read every one.</span>
              </span>
            </button>
          )}
          <button className="mobile-tool" onClick={() => go("pricing")}>
            <GlassIcon name="pricing" size={20} tile />
            <span className="start-text">
              <strong>Subscription</strong>
              <span>Plans and credits.</span>
            </span>
          </button>
          <SignOutButton variant="phone" />
        </div>
      )}
    </>
  );
}

const STARTERS = ["Which tool should I use?", "What does 9:16 mean?", "How much does a video cost?", "How do I make an ad for my shop?"];

/** Toasty, the helper in the corner. Answers from our help guide; never spends credits. */
export function Toasty({ place, onGo }: { place: Place; onGo: (p: Place) => void }) {
  const [open, setOpen] = useState(false);
  const [turns, setTurns] = useState<(HelpTurn & { go?: Place })[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const logRef = useRef<HTMLDivElement>(null);
  const lift = useRef(0); // how far Toasty has moved up, in pixels

  useEffect(() => {
    setTurns(read(CHAT_KEY, []));
  }, []);
  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight });
  }, [turns, open, busy]);

  // Toasty never sits on top of a main button (Rob's UX review, 2026-12-27): when the page puts a send,
  // Generate or Download button under him, he moves up just above it.
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (open) return;
    let frame = 0;
    const place = () => {
      frame = 0;
      const el = box.current;
      if (!el) return;
      const at = el.getBoundingClientRect();
      const home = { left: at.left, right: at.right, top: at.top + lift.current, bottom: at.bottom + lift.current };
      const spots = [...document.querySelectorAll(".main .generate, .main .chat-send, .main .btn-light, .main .keep-btn, .main .keep-note, .main .side-top .btn")]
        .map((b) => b.getBoundingClientRect())
        .filter((r) => r.width > 0 && r.right > home.left - 6 && r.left < home.right + 6)
        .sort((a, b) => b.bottom - a.bottom);
      let up = 0;
      for (const r of spots) if (r.bottom > home.top - up - 6 && r.top < home.bottom - up + 6) up = home.bottom - r.top + 8;
      if (home.top - up < 80) up = 0; // no room left on a very short screen
      if (Math.abs(up - lift.current) < 1) return;
      lift.current = up;
      el.style.transform = up ? `translateY(${-up}px)` : "";
    };
    const soon = () => {
      if (!frame) frame = requestAnimationFrame(place);
    };
    const sizes = new ResizeObserver(soon);
    sizes.observe(document.body);
    window.addEventListener("scroll", soon, { passive: true });
    window.addEventListener("resize", soon);
    soon();
    return () => {
      cancelAnimationFrame(frame);
      sizes.disconnect();
      window.removeEventListener("scroll", soon);
      window.removeEventListener("resize", soon);
      lift.current = 0;
      if (box.current) box.current.style.transform = "";
    };
  }, [open]);

  function openChat() {
    setOpen(true);
  }

  async function ask(q: string) {
    const question = q.trim();
    if (!question || busy) return;
    const before = turns;
    const next = [...before, { role: "user" as const, text: question }];
    setTurns(next);
    setText("");
    setBusy(true);
    let reply: { answer?: string; go?: Place; error?: string } = {};
    try {
      const res = await fetch("/api/help", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question, page: place, history: before.slice(-6).map(({ role, text }) => ({ role, text })) }),
      });
      reply = await res.json().catch(() => ({}));
    } catch {
      reply = {};
    }
    const answer = reply.answer || reply.error || "I lost my train of thought (it happens to toast). Try again in a moment.";
    const done = [...next, { role: "toasty" as const, text: answer, go: reply.go && reply.go !== place ? reply.go : undefined }].slice(-20);
    setTurns(done);
    write(CHAT_KEY, done);
    setBusy(false);
  }

  return (
    <div className="toasty" ref={box}>
      {open && (
        <section className="toasty-panel" aria-label="Toasty helper">
          <header className="toasty-head">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={TOASTY} alt="" width={36} height={36} />
            <div>
              <strong>Toasty</strong>
              <span>Ask me how anything works</span>
            </div>
            <button className="toasty-x" aria-label="Close helper" onClick={() => setOpen(false)}>
              ×
            </button>
          </header>
          <div className="toasty-log" ref={logRef}>
            <div className="toasty-msg bot">
              Hey! I can tell you which tool fits, what the words mean, and roughly what things cost. I can&apos;t spend your credits, so ask away.
            </div>
            {turns.map((t, i) => (
              <div key={i} className={t.role === "user" ? "toasty-msg me" : "toasty-msg bot"}>
                {t.text}
                {t.go && toolOrPlace(t.go) && (
                  <button className="toasty-go" onClick={() => { onGo(t.go!); if (window.innerWidth < 700) setOpen(false); }}>
                    Take me to {toolOrPlace(t.go)} →
                  </button>
                )}
              </div>
            ))}
            {busy && <div className="toasty-msg bot toasty-typing">Toasting an answer…</div>}
          </div>
          {turns.length === 0 && (
            <div className="toasty-starters">
              {STARTERS.map((s) => (
                <button key={s} onClick={() => ask(s)}>
                  {s}
                </button>
              ))}
            </div>
          )}
          <form
            className="toasty-form"
            onSubmit={(e) => {
              e.preventDefault();
              ask(text);
            }}
          >
            <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Ask Toasty…" maxLength={400} aria-label="Your question" />
            <button type="submit" disabled={!text.trim() || busy}>
              Ask
            </button>
          </form>
          <p className="toasty-foot">Toasty can make mistakes. Prices are estimates. Still stuck? hello@toastyfly.com</p>
        </section>
      )}
      <button className={open ? "toasty-btn open" : "toasty-btn"} onClick={() => (open ? setOpen(false) : openChat())} aria-label={open ? "Close Toasty helper" : "Ask Toasty for help"}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={TOASTY} alt="" width={52} height={52} />
        <span className="toasty-btn-q" aria-hidden>
          ?
        </span>
      </button>
    </div>
  );
}

function toolOrPlace(p: Place): string | undefined {
  if (p === "home") return "Home";
  if (p === "create") return "Create";
  return toolFor(p)?.name;
}
