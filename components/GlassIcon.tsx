"use client";

// Silver glass icons (Rob, 2026-12-03): solid chrome-silver shapes with a soft glow,
// optionally sitting on a frosted glass tile. One set for the start cards, menus and phone menu.

import { useId, type ReactNode } from "react";
import type { Place } from "@/lib/help";

export type GlassName =
  | Place | "spark" | "more" | "signout" | "upload" | "download" | "check" | "clock" | "warn"
  | "sound" | "mute" | "music" | "bulb" | "brain" | "wrench" | "pencil" | "search" | "shield"
  | "thumbup" | "thumbdown" | "camera" | "paperclip" | "link" | "box" | "tag" | "person" | "mascot"
  | "globe" | "calendar" | "star" | "sliders" | "target" | "refresh" | "phone" | "tv" | "leaf"
  | "mail" | "briefcase" | "dot" | "square" | "speak" | "feedback" | "versions";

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
    case "versions":
      return (
        <>
          <rect x="2.5" y="7" width="12" height="14.5" rx="2.6" fill={fill} opacity="0.55" />
          <rect x="9.5" y="2.5" width="12" height="14.5" rx="2.6" fill={fill} />
          <path d="M14 7.2v5.6l4.6-2.8z" fill={DARK} />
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
    case "more":
      return (
        <>
          <rect x="3" y="5" width="18" height="3" rx="1.5" fill={fill} />
          <rect x="3" y="10.5" width="18" height="3" rx="1.5" fill={fill} />
          <rect x="3" y="16" width="18" height="3" rx="1.5" fill={fill} />
        </>
      );
    case "signout":
      return (
        <>
          <path d="M4.5 3h8A1.5 1.5 0 0 1 14 4.5V8h-2.4V5.4H6.4v13.2h5.2V16H14v3.5a1.5 1.5 0 0 1-1.5 1.5h-8A1.5 1.5 0 0 1 3 19.5v-15A1.5 1.5 0 0 1 4.5 3z" fill={fill} />
          <path d="M16.6 7.4 21.5 12l-4.9 4.6v-3.3H9.5v-2.6h7.1z" fill={fill} />
        </>
      );
    case "upload":
      return (
        <>
          <path d="M12 2.5 18.5 9h-4.2v6.5H9.7V9H5.5z" fill={fill} />
          <rect x="3.5" y="17.5" width="17" height="3.5" rx="1.75" fill={fill} />
        </>
      );
    case "download":
      return (
        <>
          <path d="M9.7 2.5h4.6V9h4.2L12 15.5 5.5 9h4.2z" fill={fill} />
          <rect x="3.5" y="17.5" width="17" height="3.5" rx="1.75" fill={fill} />
        </>
      );
    case "check":
      return (
        <>
          <circle cx="12" cy="12" r="10" fill={fill} />
          <path d="M7.2 12.3 10.6 15.6 16.9 8.9" fill="none" stroke={DARK} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        </>
      );
    case "clock":
      return (
        <>
          <circle cx="12" cy="12" r="10" fill={fill} />
          <path d="M12 6.5V12l3.6 2.4" fill="none" stroke={DARK} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </>
      );
    case "warn":
      return (
        <>
          <path d="M10.3 3.4a2 2 0 0 1 3.4 0l8.4 14.6a2 2 0 0 1-1.7 3H3.6a2 2 0 0 1-1.7-3z" fill={fill} />
          <rect x="10.8" y="8.5" width="2.4" height="6.5" rx="1.2" fill={DARK} />
          <circle cx="12" cy="17.6" r="1.4" fill={DARK} />
        </>
      );
    case "feedback":
      return (
        <>
          <path d="M5 3h14a2.5 2.5 0 0 1 2.5 2.5v9A2.5 2.5 0 0 1 19 17h-8.2L6 21v-4H5a2.5 2.5 0 0 1-2.5-2.5v-9A2.5 2.5 0 0 1 5 3z" fill={fill} />
          <path d="M12 5.6l1.3 2.7 3 .4-2.2 2.1.5 3L12 12.4l-2.6 1.4.5-3-2.2-2.1 3-.4z" fill={DARK} />
        </>
      );
    case "sound":
      return (
        <>
          <path d="M3 9h4l5.5-4.5v15L7 15H3z" fill={fill} />
          <path d="M15.6 8.6a5 5 0 0 1 0 6.8M18.4 5.8a9 9 0 0 1 0 12.4" stroke={fill} strokeWidth="2" strokeLinecap="round" fill="none" />
        </>
      );
    case "mute":
      return (
        <>
          <path d="M3 9h4l5.5-4.5v15L7 15H3z" fill={fill} />
          <path d="M15.5 9.2 21 14.8M21 9.2l-5.5 5.6" stroke={fill} strokeWidth="2.2" strokeLinecap="round" />
        </>
      );
    case "music":
      return (
        <>
          <path d="M9.2 18V5.3L20 3v12.6" stroke={fill} strokeWidth="2.2" fill="none" strokeLinejoin="round" />
          <circle cx="6.4" cy="18" r="3.2" fill={fill} />
          <circle cx="17.2" cy="15.8" r="3.2" fill={fill} />
        </>
      );
    case "bulb":
      return (
        <>
          <path d="M12 2.3a7 7 0 0 0-4.2 12.6c.8.6 1.3 1.5 1.3 2.6h5.8c0-1.1.5-2 1.3-2.6A7 7 0 0 0 12 2.3z" fill={fill} />
          <rect x="9" y="18.6" width="6" height="1.7" rx="0.8" fill={fill} />
          <rect x="9.9" y="20.9" width="4.2" height="1.5" rx="0.75" fill={fill} />
        </>
      );
    case "brain":
      return (
        <>
          <path d="M11.2 4.3a3.2 3.2 0 0 0-5.9 1.6A3.6 3.6 0 0 0 3.3 12a3.6 3.6 0 0 0 2.6 5.6 3.3 3.3 0 0 0 5.3 2.3z" fill={fill} />
          <path d="M12.8 4.3a3.2 3.2 0 0 1 5.9 1.6 3.6 3.6 0 0 1 2 6.1 3.6 3.6 0 0 1-2.6 5.6 3.3 3.3 0 0 1-5.3 2.3z" fill={fill} />
          <path d="M8.6 7.6c1.1.4 1.6 1.3 1.4 2.4M6.2 13c1.4-.3 2.7.2 3.4 1.4M15.4 7.6c-1.1.4-1.6 1.3-1.4 2.4M17.8 13c-1.4-.3-2.7.2-3.4 1.4" stroke={DARK} strokeWidth="1.2" strokeLinecap="round" fill="none" opacity="0.7" />
        </>
      );
    case "wrench":
      return <path d="M14.6 3.2a5.1 5.1 0 0 0-4.9 6.7l-6.3 6.3a2.2 2.2 0 0 0 3.1 3.1l6.3-6.3a5.1 5.1 0 0 0 6.7-4.9l-3 3-3-.9-.9-3z" fill={fill} />;
    case "pencil":
      return (
        <>
          <path d="M15.8 3.5a2 2 0 0 1 2.8 0l1.9 1.9a2 2 0 0 1 0 2.8L9 19.7l-5.6 1 1-5.6z" fill={fill} />
          <path d="M13.9 5.5l4.6 4.6" stroke={DARK} strokeWidth="1.3" />
        </>
      );
    case "search":
      return (
        <>
          <circle cx="10.3" cy="10.3" r="6.2" stroke={fill} strokeWidth="2.6" fill="none" />
          <path d="M15 15l5.6 5.6" stroke={fill} strokeWidth="3" strokeLinecap="round" />
        </>
      );
    case "shield":
      return (
        <>
          <path d="M12 2.3 20.2 5.4v6.1c0 5.1-3.5 8.9-8.2 10.2-4.7-1.3-8.2-5.1-8.2-10.2V5.4z" fill={fill} />
          <path d="M8.3 12.1l2.6 2.6 4.9-5.2" stroke={DARK} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </>
      );
    case "thumbup":
    case "thumbdown":
      return (
        <g transform={name === "thumbdown" ? "rotate(180 12 12)" : undefined}>
          <path d="M7.8 10.4 11.6 3c1.7 0 2.8 1.4 2.5 3L13.5 9.2H19a2 2 0 0 1 2 2.3l-1.3 7.4a2 2 0 0 1-2 1.6H7.8z" fill={fill} />
          <rect x="2.6" y="10.4" width="3.8" height="10.1" rx="1.1" fill={fill} />
        </g>
      );
    case "camera":
      return (
        <>
          <path d="M8 7.2 9.7 4.4h4.6L16 7.2z" fill={fill} />
          <rect x="2.5" y="7" width="19" height="13.5" rx="3" fill={fill} />
          <circle cx="12" cy="13.6" r="4.2" fill={DARK} />
          <circle cx="12" cy="13.6" r="2.4" fill={fill} />
        </>
      );
    case "paperclip":
      return <path d="M16.6 7.4 8.7 15.3a2 2 0 0 0 2.8 2.8l8-8a4 4 0 0 0-5.7-5.6l-8 8a6 6 0 0 0 8.5 8.5l6.1-6.1" stroke={fill} strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" fill="none" />;
    case "link":
      return (
        <>
          <path d="M10 14a4.2 4.2 0 0 0 6 0l3.2-3.2a4.2 4.2 0 0 0-6-6l-1.6 1.6" stroke={fill} strokeWidth="2.5" strokeLinecap="round" fill="none" />
          <path d="M14 10a4.2 4.2 0 0 0-6 0l-3.2 3.2a4.2 4.2 0 0 0 6 6l1.6-1.6" stroke={fill} strokeWidth="2.5" strokeLinecap="round" fill="none" />
        </>
      );
    case "product":
      // A shopping bag: My Product Studio.
      return (
        <>
          <path d="M4.6 8h14.8l-1.1 12.2a1.6 1.6 0 0 1-1.6 1.4H7.3a1.6 1.6 0 0 1-1.6-1.4z" fill={fill} />
          <path d="M8.6 10.5V6.6a3.4 3.4 0 0 1 6.8 0v3.9" stroke={fill} strokeWidth="1.9" strokeLinecap="round" fill="none" />
          <circle cx="8.6" cy="10.7" r="1" fill={DARK} />
          <circle cx="15.4" cy="10.7" r="1" fill={DARK} />
        </>
      );
    case "box":
      return (
        <>
          <path d="M12 2.3 21 6.8v10.4l-9 4.5-9-4.5V6.8z" fill={fill} />
          <path d="M3.4 7 12 11.4 20.6 7M12 11.4v10" stroke={DARK} strokeWidth="1.3" fill="none" strokeLinejoin="round" />
        </>
      );
    case "tag":
      return (
        <>
          <path d="M3 4.5A1.5 1.5 0 0 1 4.5 3h7.1l9.4 9.4a1.6 1.6 0 0 1 0 2.2l-6.4 6.4a1.6 1.6 0 0 1-2.2 0L3 11.6z" fill={fill} />
          <circle cx="7.8" cy="7.8" r="1.8" fill={DARK} />
        </>
      );
    case "person":
      return (
        <>
          <circle cx="12" cy="7.8" r="4.6" fill={fill} />
          <path d="M3.5 21.3a8.5 8.5 0 0 1 17 0z" fill={fill} />
        </>
      );
    case "mascot":
      return (
        <>
          <circle cx="5.8" cy="6.2" r="3.2" fill={fill} />
          <circle cx="18.2" cy="6.2" r="3.2" fill={fill} />
          <circle cx="12" cy="13.2" r="8.6" fill={fill} />
          <circle cx="8.9" cy="11.6" r="1.3" fill={DARK} />
          <circle cx="15.1" cy="11.6" r="1.3" fill={DARK} />
          <ellipse cx="12" cy="16" rx="2.4" ry="1.7" fill={DARK} />
        </>
      );
    case "globe":
      return (
        <>
          <circle cx="12" cy="12" r="10" fill={fill} />
          <ellipse cx="12" cy="12" rx="4.2" ry="9.6" stroke={DARK} strokeWidth="1.3" fill="none" />
          <path d="M2.4 12h19.2M4 7h16M4 17h16" stroke={DARK} strokeWidth="1.2" fill="none" opacity="0.8" />
        </>
      );
    case "calendar":
      return (
        <>
          <rect x="3" y="4.5" width="18" height="16.5" rx="3" fill={fill} />
          <rect x="6.6" y="2.3" width="2.2" height="4.6" rx="1.1" fill={fill} />
          <rect x="15.2" y="2.3" width="2.2" height="4.6" rx="1.1" fill={fill} />
          <rect x="3" y="9" width="18" height="1.5" fill={DARK} />
          {[7.5, 12, 16.5].map((x) => (
            <g key={x}>
              <rect x={x - 1.2} y="12.6" width="2.4" height="2.2" rx="0.5" fill={DARK} />
              <rect x={x - 1.2} y="16.4" width="2.4" height="2.2" rx="0.5" fill={DARK} />
            </g>
          ))}
        </>
      );
    case "star":
      return <path d="M12 2.4l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.2l-5.9 3.3 1.3-6.6-4.9-4.6 6.6-.8z" fill={fill} />;
    case "sliders":
      return (
        <>
          <path d="M6 3v18M12 3v18M18 3v18" stroke={fill} strokeWidth="1.8" strokeLinecap="round" opacity="0.6" />
          <rect x="3.4" y="12.5" width="5.2" height="4" rx="1.4" fill={fill} />
          <rect x="9.4" y="5.5" width="5.2" height="4" rx="1.4" fill={fill} />
          <rect x="15.4" y="14.5" width="5.2" height="4" rx="1.4" fill={fill} />
        </>
      );
    case "target":
      return (
        <>
          <circle cx="12" cy="12" r="10" fill={fill} />
          <circle cx="12" cy="12" r="6.6" fill={DARK} />
          <circle cx="12" cy="12" r="3.6" fill={fill} />
        </>
      );
    case "refresh":
      return (
        <>
          <path d="M19.6 12.5a7.6 7.6 0 1 1-2.6-6.3" stroke={fill} strokeWidth="2.6" strokeLinecap="round" fill="none" />
          <path d="M21 2.8v7h-7z" fill={fill} />
        </>
      );
    case "phone":
      return (
        <>
          <rect x="6" y="2" width="12" height="20" rx="3" fill={fill} />
          <rect x="8" y="4.6" width="8" height="12.6" rx="1" fill={DARK} />
          <circle cx="12" cy="19.4" r="1.1" fill={DARK} />
        </>
      );
    case "tv":
      return (
        <>
          <rect x="2" y="4.5" width="20" height="13.5" rx="2.6" fill={fill} />
          <rect x="4.2" y="6.7" width="15.6" height="9.1" rx="1.2" fill={DARK} />
          <path d="M8 21h8" stroke={fill} strokeWidth="2.2" strokeLinecap="round" />
        </>
      );
    case "leaf":
      return <path d="M20.6 3.4C11 3.4 4 8 4 15.5c0 1.6.4 3 1 4.2 3-6.7 7-9.7 10.5-11.2C11 11.5 8 15 6.5 20.5c1.1.6 2.4 1 3.9 1 7 0 10.2-7.9 10.2-18.1z" fill={fill} />;
    case "mail":
      return (
        <>
          <rect x="2.5" y="5" width="19" height="14" rx="2.6" fill={fill} />
          <path d="M3.6 6.6 12 13l8.4-6.4" stroke={DARK} strokeWidth="1.5" fill="none" strokeLinejoin="round" />
        </>
      );
    case "briefcase":
      return (
        <>
          <path d="M8.6 7V5.2a1.7 1.7 0 0 1 1.7-1.7h3.4a1.7 1.7 0 0 1 1.7 1.7V7" stroke={fill} strokeWidth="2" fill="none" />
          <rect x="2.5" y="7" width="19" height="13.5" rx="2.6" fill={fill} />
          <rect x="2.5" y="12.2" width="19" height="1.4" fill={DARK} opacity="0.7" />
        </>
      );
    case "dot":
      return <circle cx="12" cy="12" r="7.5" fill={fill} />;
    case "square":
      return <rect x="4.5" y="4.5" width="15" height="15" rx="3.5" fill={fill} />;
    case "speak":
      return (
        <>
          <path d="M9.5 3a6.5 6.5 0 0 0-6.5 6.5c0 2 .8 3.6 2 4.8V21h7v-2.5h2a1.5 1.5 0 0 0 1.5-1.5v-3l1.6-.6-1.7-3.4A6.5 6.5 0 0 0 9.5 3z" fill={fill} />
          <path d="M18.2 7.6a5 5 0 0 1 0 5.8M20.8 5a9 9 0 0 1 0 11" stroke={fill} strokeWidth="1.8" strokeLinecap="round" fill="none" />
        </>
      );
    case "spark":
    case "create":
    default:
      return <path d="M12 2c.8 5 3 7.2 8 8-5 .8-7.2 3-8 8-.8-5-3-7.2-8-8 5-.8 7.2-3 8-8zM19 15.5c.3 1.9 1.1 2.7 3 3-1.9.3-2.7 1.1-3 3-.3-1.9-1.1-2.7-3-3 1.9-.3 2.7-1.1 3-3z" fill={fill} />;
  }
}

/** A chrome-silver icon. `tile` puts it on a frosted glass square, like the start cards. */
export function GlassIcon({ name, size = 22, tile = false }: { name: GlassName; size?: number | string; tile?: boolean }) {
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

/** Each coloured emoji the app used to show, and the silver glass icon that replaces it (Rob, 2026-12-04: no coloured emoji anywhere). */
export const EMOJI_ICONS: Record<string, GlassName> = {
  "🎬": "ad", "🎞": "film", "🎥": "video", "🖼": "image", "📸": "camera", "📷": "camera",
  "🎨": "brand", "✂": "clips", "📜": "script", "📣": "sizes", "📐": "sizes", "🗂": "gallery", "🧩": "templates",
  "🎙": "talk", "🎤": "talk", "🗣": "speak", "🔊": "sound", "🔇": "mute", "🎵": "music", "♪": "music",
  "💡": "bulb", "🧠": "brain", "🔧": "wrench", "✏": "pencil", "✍": "pencil", "📝": "script", "🗒": "script",
  "🔍": "search", "🔎": "search", "🛡": "shield", "👍": "thumbup", "👎": "thumbdown",
  "📎": "paperclip", "🔗": "link", "📦": "box", "🛍": "product", "🏷": "tag", "🙂": "person", "🧸": "mascot",
  "🌐": "globe", "📅": "calendar", "⭐": "star", "⏳": "clock", "⏱": "clock", "🎛": "sliders",
  "🎯": "target", "🔄": "refresh", "✅": "check", "⚠": "warn", "⬆": "upload", "⏺": "dot",
  "💼": "briefcase", "✉": "mail", "🔵": "dot", "🟪": "square", "📱": "phone", "📺": "tv", "🌿": "leaf", "✨": "spark",
};

const EMOJI_RE = new RegExp(`(${Object.keys(EMOJI_ICONS).join("|")})\uFE0F?`, "gu");

/** A small silver icon that sits in a line of text, sized to the text. */
export function InlineIcon({ name }: { name: GlassName }) {
  return (
    <span className="glass-inline" aria-hidden>
      <GlassIcon name={name} size="1.15em" />
    </span>
  );
}

/** Shows text with any old emoji swapped for the matching silver glass icon. The words stay exactly the same. */
export function IconText({ text }: { text: string | null | undefined }) {
  if (!text) return null;
  const parts: ReactNode[] = [];
  let last = 0;
  let k = 0;
  for (const m of text.matchAll(EMOJI_RE)) {
    const at = m.index ?? 0;
    if (at > last) parts.push(text.slice(last, at));
    parts.push(<InlineIcon key={k++} name={EMOJI_ICONS[m[1]]} />);
    last = at + m[0].length;
  }
  if (!parts.length) return <>{text}</>;
  if (last < text.length) parts.push(text.slice(last));
  return <>{parts}</>;
}

/** The text without any emoji, for places that need a plain string (tooltips, page titles). */
export function stripEmoji(text: string): string {
  return text.replace(EMOJI_RE, "").replace(/^\s+/, "");
}
