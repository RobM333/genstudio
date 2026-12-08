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

function Slice({ x, colour, toasty }: { x: number; colour: string; toasty?: boolean }) {
  // A slice of bread with a rounded top crust, 24 wide, standing in a slot.
  return (
    <g transform={`translate(${x} 22)`}>
      <path
        d="M2 62 V26 C-2 22 -1 12 7 11 C9 7 15 7 17 11 C25 12 26 22 22 26 V62 Z"
        fill={colour}
        stroke="rgba(120,70,25,0.75)"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      {toasty && (
        <g>
          {/* Toasty's black sunglasses, hidden in the slot until the toast pops */}
          <path d="M3 30 h8 v3.5 c0 2.6 -1.8 4 -4 4 s-4 -1.4 -4 -4z" fill="#0d0e13" />
          <path d="M13 30 h8 v3.5 c0 2.6 -1.8 4 -4 4 s-4 -1.4 -4 -4z" fill="#0d0e13" />
          <path d="M11 31 h2" stroke="#0d0e13" strokeWidth="1.4" />
          <path d="M4.6 31.3 l2 0" stroke="rgba(255,255,255,0.55)" strokeWidth="0.9" strokeLinecap="round" />
          <path d="M14.6 31.3 l2 0" stroke="rgba(255,255,255,0.55)" strokeWidth="0.9" strokeLinecap="round" />
          <path d="M8 41 q4 3 8 0" fill="none" stroke="rgba(90,50,15,0.9)" strokeWidth="1.4" strokeLinecap="round" />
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
          <rect x="0" y="-60" width="120" height="102" />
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
        <g className="toaster-bread toaster-bread-toasty">
          <g transform="translate(45 40) scale(1.14) translate(-45 -40)">
            <Slice x={33} colour={bread} toasty />
          </g>
        </g>
        <g className="toaster-bread">
          <Slice x={63} colour={bread} />
        </g>
      </g>

      {/* Body: chrome with a thin glowing glass edge */}
      <rect x="10" y="40" width="100" height="60" rx="18" fill={`url(#${id}-body)`} />
      <rect x="10" y="40" width="100" height="60" rx="18" fill="none" stroke={`url(#${id}-edge)`} strokeWidth="1.3" opacity="0.9" />
      <path d="M22 48 C 40 44, 80 44, 98 48" fill="none" stroke="rgba(255,255,255,0.75)" strokeWidth="2" strokeLinecap="round" />

      {/* Slots, glowing warmer as it toasts */}
      <rect x="31" y="38" width="28" height="6" rx="3" fill="#0d0e14" />
      <rect x="61" y="38" width="28" height="6" rx="3" fill="#0d0e14" />
      {!done && (
        <g className="toaster-heat" style={{ opacity: 0.25 + 0.65 * f }}>
          <rect x="33" y="40" width="24" height="3" rx="1.5" fill={`url(#${id}-heat)`} />
          <rect x="63" y="40" width="24" height="3" rx="1.5" fill={`url(#${id}-heat)`} />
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
    <div className="toaster-wrap" role="progressbar" aria-valuenow={Math.round(percent)} aria-valuemin={0} aria-valuemax={100}>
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
