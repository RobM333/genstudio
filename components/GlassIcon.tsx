"use client";

// Silver glass icons (Rob, 2026-12-03): solid chrome-silver shapes with a soft glow,
// optionally sitting on a frosted glass tile. One set for the start cards, menus and phone menu.

import { useId } from "react";
import type { Place } from "@/lib/help";

export type GlassName = Place | "spark" | "more" | "sound" | "mute" | "frame" | "scene";

const DARK = "#14151c";

function Shape({ name, g }: { name: GlassName; g: string }) {
  const fill = `url(#${g})`;
  switch (name) {
    case "image":
      return (
        <>
          <rect x="2.5" y="3.5" width="19" height="17" rx="3.5" fill={fill} />
          <circle cx="15.5" cy="8.5" r="1.9" fill={DARK} />
          <path d="M4.5 18.5 9.5 12l3.6 4.2 2.3-2.6 4.1 4.9z" fill={DARK} />
        </>
      );
    case "video":
      return (
        <>
          <rect x="2" y="6" width="14" height="12" rx="3" fill={fill} />
          <path d="M17.2 10.2 22 7.4v9.2l-4.8-2.8z" fill={fill} />
          <circle cx="6.2" cy="10" r="1.4" fill={DARK} />
        </>
      );
    case "ad":
      return (
        <>
          <path d="M3.2 6.4 19.4 2.6l.8 3.4L4 9.8z" fill={fill} />
          <path d="m7.2 5.4 2.9 3M11.8 4.3l2.9 3M16.4 3.2l2.9 3" stroke={DARK} strokeWidth="1.3" />
          <rect x="3" y="10.5" width="18" height="10.5" rx="2.4" fill={fill} />
          <path d="M10.3 13.3v5l4.3-2.5z" fill={DARK} />
        </>
      );
    case "talk":
      return (
        <>
          <rect x="8.5" y="2.5" width="7" height="12" rx="3.5" fill={fill} />
          <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5v3.5M8.5 21h7" stroke={fill} strokeWidth="2" strokeLinecap="round" fill="none" />
        </>
      );
    case "templates":
      return (
        <>
          <rect x="3" y="3" width="8" height="8" rx="2.2" fill={fill} />
          <rect x="13" y="3" width="8" height="8" rx="2.2" fill={fill} />
          <rect x="3" y="13" width="8" height="8" rx="2.2" fill={fill} />
          <rect x="13" y="13" width="8" height="8" rx="2.2" fill={fill} />
        </>
      );
    case "film":
      return (
        <>
          <rect x="3" y="2.5" width="18" height="19" rx="3" fill={fill} />
          {[5.5, 10, 14.5, 19].map((y) => (
            <g key={y}>
              <rect x="4.6" y={y - 1} width="2" height="2" rx="0.5" fill={DARK} />
              <rect x="17.4" y={y - 1} width="2" height="2" rx="0.5" fill={DARK} />
            </g>
          ))}
          <rect x="8.4" y="5" width="7.2" height="6" rx="1" fill={DARK} />
          <rect x="8.4" y="13" width="7.2" height="6" rx="1" fill={DARK} />
        </>
      );
    case "script":
      return (
        <>
          <path d="M6 2.5h8.5L20 8v12a1.5 1.5 0 0 1-1.5 1.5h-12.5A1.5 1.5 0 0 1 4.5 20V4A1.5 1.5 0 0 1 6 2.5z" fill={fill} />
          <path d="M14.5 2.5V8H20" fill={DARK} opacity="0.35" />
          <path d="M8 12h8M8 15h8M8 18h5" stroke={DARK} strokeWidth="1.5" strokeLinecap="round" />
        </>
      );
    case "clips":
      return (
        <>
          <path d="M7.8 14.6 18.5 3.2M16.2 14.6 5.5 3.2" stroke={fill} strokeWidth="2.6" strokeLinecap="round" />
          <circle cx="6.5" cy="17.5" r="3.2" stroke={fill} strokeWidth="2.4" fill="none" />
          <circle cx="17.5" cy="17.5" r="3.2" stroke={fill} strokeWidth="2.4" fill="none" />
        </>
      );
    case "sizes":
      return (
        <>
          <path d="M6 18 18 6" stroke={fill} strokeWidth="2.6" strokeLinecap="round" />
          <path d="M11.5 4.5H19.5V12.5z" fill={fill} />
          <path d="M12.5 19.5H4.5V11.5z" fill={fill} />
        </>
      );
    case "brand":
      return (
        <>
          <path d="M12 2.5c5.6 0 9.5 3.7 9.5 8.2 0 3-2.2 4.4-4.4 4.4h-1.6c-1.2 0-1.9 1.2-1.3 2.2.7 1.2-.1 4.2-2.5 4.2-5.2 0-9.2-4.2-9.2-9.5S6.4 2.5 12 2.5z" fill={fill} />
          <circle cx="7.6" cy="11.2" r="1.6" fill={DARK} />
          <circle cx="10" cy="6.8" r="1.6" fill={DARK} />
          <circle cx="15" cy="6.8" r="1.6" fill={DARK} />
          <circle cx="8.6" cy="16" r="1.6" fill={DARK} />
        </>
      );
    case "gallery":
      return (
        <>
          <rect x="6" y="2.5" width="15.5" height="13.5" rx="2.6" fill={fill} opacity="0.55" />
          <rect x="2.5" y="7" width="15.5" height="14" rx="2.6" fill={fill} />
          <path d="M4.5 19 8.5 13.6l2.9 3.4 1.9-2.1 3 4.1z" fill={DARK} />
        </>
      );
    case "pricing":
      return (
        <>
          <path d="M7 3.5h10l4.5 5.5L12 21 2.5 9z" fill={fill} />
          <path d="M2.5 9h19M8.8 9 12 21l3.2-12M7 3.5 8.8 9l3.2-5.5L15.2 9 17 3.5" stroke={DARK} strokeWidth="1" strokeLinejoin="round" fill="none" opacity="0.7" />
        </>
      );
    case "home":
      return (
        <>
          <path d="M3 11 12 3l9 8v9a1.5 1.5 0 0 1-1.5 1.5H4.5A1.5 1.5 0 0 1 3 20z" fill={fill} />
          <rect x="9.6" y="14" width="4.8" height="7.5" rx="1" fill={DARK} />
        </>
      );
    case "sound":
    case "mute":
      return (
        <>
          <path d="M3 9.5h3.5L11.5 5v14l-5-4.5H3z" fill={fill} />
          {name === "sound" ? (
            <path d="M15 9a4.2 4.2 0 0 1 0 6M17.6 6.4a8 8 0 0 1 0 11.2" stroke={fill} strokeWidth="2" strokeLinecap="round" fill="none" />
          ) : (
            <path d="m15 9.5 5 5m0-5-5 5" stroke={fill} strokeWidth="2.2" strokeLinecap="round" />
          )}
        </>
      );
    case "frame":
      return (
        <>
          <rect x="2.5" y="4.5" width="19" height="15" rx="2.5" fill={fill} />
          <rect x="4.6" y="6.6" width="14.8" height="10.8" rx="1.2" fill={DARK} />
          <circle cx="15.4" cy="9.6" r="1.4" fill={fill} />
          <path d="M5.8 16.2 9.6 11.5l2.7 3.1 1.8-2 3.3 3.6z" fill={fill} />
        </>
      );
    case "scene":
      return (
        <>
          <circle cx="7" cy="7" r="4" fill={fill} />
          <circle cx="15" cy="6.5" r="3.4" fill={fill} />
          <circle cx="7" cy="7" r="1.3" fill={DARK} />
          <circle cx="15" cy="6.5" r="1.1" fill={DARK} />
          <rect x="3" y="11.5" width="13.5" height="9" rx="2" fill={fill} />
          <path d="M17.5 14.5 22 12v8l-4.5-2.5z" fill={fill} />
        </>
      );
    case "more":
      return (
        <>
          <rect x="3" y="5" width="18" height="3" rx="1.5" fill={fill} />
          <rect x="3" y="10.5" width="18" height="3" rx="1.5" fill={fill} />
          <rect x="3" y="16" width="18" height="3" rx="1.5" fill={fill} />
        </>
      );
    case "spark":
    case "create":
    default:
      return <path d="M12 2c.8 5 3 7.2 8 8-5 .8-7.2 3-8 8-.8-5-3-7.2-8-8 5-.8 7.2-3 8-8zM19 15.5c.3 1.9 1.1 2.7 3 3-1.9.3-2.7 1.1-3 3-.3-1.9-1.1-2.7-3-3 1.9-.3 2.7-1.1 3-3z" fill={fill} />;
  }
}

/** A chrome-silver icon. `tile` puts it on a frosted glass square, like the start cards. */
export function GlassIcon({ name, size = 22, tile = false }: { name: GlassName; size?: number; tile?: boolean }) {
  const g = `gi${useId().replace(/[^a-z0-9]/gi, "")}`;
  const svg = (
    <svg className="glass-svg" width={size} height={size} viewBox="0 0 24 24" aria-hidden focusable="false">
      <defs>
        <linearGradient id={g} x1="0" y1="0" x2="0.35" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.45" stopColor="#dfe3ee" />
          <stop offset="1" stopColor="#8f96a8" />
        </linearGradient>
      </defs>
      <Shape name={name} g={g} />
    </svg>
  );
  return tile ? (
    <span className="glass-tile" aria-hidden>
      {svg}
    </span>
  ) : (
    svg
  );
}
