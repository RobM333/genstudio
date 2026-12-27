"use client";

// The toaster loading animation (Rob, 2026-12-08). Replaces the plain progress bar
// while a picture or video is being made: a silver glass toaster whose dial ticks
// round as the estimated progress grows, and the bread slowly turns golden. When the
// result is back, the toast pops up (one slice is Toasty, in his sunglasses).
// It only shows the same honest estimate the old bar did (lib/progress.ts).

import { useEffect, useId, useRef, useState } from "react";

/** Bread colour from pale (0) to golden toast (1). */
function toastColour(f: number): string {
  const a = [243, 222, 176];
  const b = [205, 140, 66];
  const c = a.map((v, i) => Math.round(v + (b[i] - v) * Math.min(1, Math.max(0, f))));
  return `rgb(${c[0]}, ${c[1]}, ${c[2]})`;
}

const SLICE = "M4 50 V19 C-2 17 -2 3 10 2 C16 -2 32 -2 38 2 C50 3 50 17 44 19 V50 Z";

/** Mix a colour towards white by t (0 to 1). */
function lighten(rgb: string, t: number): string {
  const n = rgb.match(/\d+/g)!.map(Number);
  const c = n.map((v) => Math.round(v + (255 - v) * t));
  return `rgb(${c[0]}, ${c[1]}, ${c[2]})`;
}

function Slice({ x, y, colour, toasty, back }: { x: number; y: number; colour: string; toasty?: boolean; back?: boolean }) {
  // A slice of toast seen face-on (the wide bread side), 48 wide: golden crust round a paler middle.
  return (
    <g transform={`translate(${x} ${y})`} opacity={back ? 0.85 : 1}>
      <path d={SLICE} fill={colour} stroke="rgba(110,62,20,0.8)" strokeWidth="1.6" strokeLinejoin="round" />
      <path d={SLICE} fill={lighten(colour, back ? 0.25 : 0.4)} transform="translate(24 26) scale(0.8) translate(-24 -26)" />
      {toasty && (
        <g>
          {/* Toasty's black sunglasses and grin, hidden in the slot until the toast pops */}
          <path d="M8 17 h14 v5 c0 4 -3 6.5 -7 6.5 s-7 -2.5 -7 -6.5z" fill="#0d0e13" />
          <path d="M26 17 h14 v5 c0 4 -3 6.5 -7 6.5 s-7 -2.5 -7 -6.5z" fill="#0d0e13" />
          <path d="M21 18.5 h6" stroke="#0d0e13" strokeWidth="2" />
          <path d="M6 17.5 h36" stroke="#0d0e13" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M11 20 l4 0" stroke="rgba(255,255,255,0.6)" strokeWidth="1.2" strokeLinecap="round" />
          <path d="M29 20 l4 0" stroke="rgba(255,255,255,0.6)" strokeWidth="1.2" strokeLinecap="round" />
          <path d="M16 35 q8 6 16 0" fill="none" stroke="rgba(90,50,15,0.95)" strokeWidth="2" strokeLinecap="round" />
        </g>
      )}
    </g>
  );
}

/**
 * The toaster itself. percent is 0 to 100 (the same estimate the old bar showed);
 * done pops the toast up.
 */
export function Toaster({ percent, done = false }: { percent: number; done?: boolean }) {
  const id = useId().replace(/:/g, "");
  const f = done ? 1 : Math.min(1, Math.max(0, percent / 100));
  const bread = toastColour(done ? 0.85 : f * 0.85);
  // Dial: from -130deg (just started) round to +130deg (done).
  const angle = -130 + 260 * f;
  return (
    <svg className={`toaster${done ? " toaster-popped" : ""}`} viewBox={done ? "-10 -52 140 164" : "0 0 120 112"} aria-hidden>
      <defs>
        <linearGradient id={`${id}-body`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f2f4f8" />
          <stop offset="0.35" stopColor="#aeb3bf" />
          <stop offset="0.6" stopColor="#6c7180" />
          <stop offset="1" stopColor="#c9cdd6" />
        </linearGradient>
        <linearGradient id={`${id}-edge`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#7fe7ff" />
          <stop offset="1" stopColor="#9b8cff" />
        </linearGradient>
        <radialGradient id={`${id}-dial`} cx="0.4" cy="0.35" r="0.8">
          <stop offset="0" stopColor="#2b2d3a" />
          <stop offset="1" stopColor="#0d0e14" />
        </radialGradient>
        <linearGradient id={`${id}-heat`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ff8a5b" stopOpacity="0" />
          <stop offset="1" stopColor="#ff8a5b" stopOpacity="0.9" />
        </linearGradient>
        <clipPath id={`${id}-top`}>
          <rect x="-20" y="-80" width="160" height="120" />
        </clipPath>
      </defs>

      {/* Sparkles when it pops */}
      <g className="toaster-sparks" stroke="#e8ebf2" strokeWidth="2" strokeLinecap="round">
        <path d="M10 -14 l8 5" />
        <path d="M18 18 l7 3" />
        <path d="M96 -2 l-8 4" />
        <path d="M100 24 l-7 2" />
      </g>

      {/* Toast, clipped so it only shows above the slots */}
      <g clipPath={`url(#${id}-top)`}>
        <g className="toaster-bread">
          <Slice x={40} y={24} colour={bread} back />
        </g>
        <g className="toaster-bread toaster-bread-toasty">
          <Slice x={36} y={28} colour={bread} toasty />
        </g>
      </g>

      {/* Body: chrome with a thin glowing glass edge */}
      <rect x="10" y="40" width="100" height="60" rx="18" fill={`url(#${id}-body)`} />
      <rect x="10" y="40" width="100" height="60" rx="18" fill="none" stroke={`url(#${id}-edge)`} strokeWidth="1.3" opacity="0.9" />
      <path d="M22 48 C 40 44, 80 44, 98 48" fill="none" stroke="rgba(255,255,255,0.75)" strokeWidth="2" strokeLinecap="round" />

      {/* Slots, glowing warmer as it toasts */}
      <rect x="32" y="37" width="56" height="7" rx="3.5" fill="#0d0e14" />
      {!done && (
        <g className="toaster-heat" style={{ opacity: 0.25 + 0.65 * f }}>
          <rect x="34" y="40" width="52" height="3" rx="1.5" fill={`url(#${id}-heat)`} />
        </g>
      )}

      {/* Timer dial that ticks round */}
      <circle cx="60" cy="74" r="14" fill={`url(#${id}-dial)`} stroke="rgba(255,255,255,0.35)" strokeWidth="1" />
      {Array.from({ length: 11 }, (_, i) => {
        const a = ((-130 + i * 26) * Math.PI) / 180;
        const lit = i / 10 <= f;
        return (
          <line
            key={i}
            x1={60 + Math.sin(a) * 10.5}
            y1={74 - Math.cos(a) * 10.5}
            x2={60 + Math.sin(a) * 12.5}
            y2={74 - Math.cos(a) * 12.5}
            stroke={lit ? "#a6efff" : "rgba(255,255,255,0.28)"}
            strokeWidth="1.2"
            strokeLinecap="round"
          />
        );
      })}
      <g style={{ transform: `rotate(${angle}deg)`, transformOrigin: "60px 74px", transition: "transform 0.5s steps(2, end)" }}>
        <g className="toaster-needle">
          <line x1="60" y1="74" x2="60" y2="64" stroke="#f2f4f8" strokeWidth="1.8" strokeLinecap="round" />
        </g>
      </g>
      <circle cx="60" cy="74" r="2.2" fill="#d6d9e1" />

      {/* Lever on the side: down while toasting, springs up when done */}
      <rect x="110" y="50" width="4" height="40" rx="2" fill="#0d0e14" opacity="0.7" />
      <g className="toaster-lever">
        <rect x="106" y="80" width="12" height="6" rx="3" fill="#e2e5ec" stroke="rgba(0,0,0,0.25)" strokeWidth="0.6" />
      </g>

      {/* Feet */}
      <rect x="22" y="99" width="14" height="5" rx="2.5" fill="#3a3d48" />
      <rect x="84" y="99" width="14" height="5" rx="2.5" fill="#3a3d48" />
    </svg>
  );
}

/** Toaster plus the honest progress words. Drop-in for the old progress bar. */
export function ToasterProgress({ percent }: { percent: number }) {
  return (
    <div className="toaster-wrap" role="progressbar" aria-label="Progress" aria-valuenow={Math.round(percent)} aria-valuemin={0} aria-valuemax={100}>
      <Toaster percent={percent} />
    </div>
  );
}

/**
 * Shows the toast popping up for a moment when a result has just finished,
 * laid over the result, then fades away. Nothing shows for results that were
 * already finished when the page opened.
 */
export function ToastPop({ status }: { status: string }) {
  const prev = useRef(status);
  const [popping, setPopping] = useState(false);
  useEffect(() => {
    if (prev.current === "pending" && status === "done") {
      setPopping(true);
      const t = setTimeout(() => setPopping(false), 2200);
      prev.current = status;
      return () => clearTimeout(t);
    }
    prev.current = status;
  }, [status]);
  if (!popping) return null;
  return (
    <div className="tile-state toaster-done" aria-hidden>
      <div className="toaster-wrap">
        <Toaster percent={100} done />
      </div>
      <span className="progress-label">Ready</span>
    </div>
  );
}
