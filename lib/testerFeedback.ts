// Feedback from the Founding 100 testers (Rob, 2026-12-04): they pick which
// feature it's about, give it 1 to 5 stars if they like, write a comment and
// press Post. Every entry is kept so the owner can read them all on the Owner
// page and download them as a spreadsheet (CSV).
// No "server-only" here: the form, the Owner page and the tests share it.

export const FEEDBACK_FEATURES = [
  "My Product Studio",
  "Create",
  "Templates",
  "Film Set",
  "Script to Video",
  "Clip My Video",
  "Post Everywhere",
  "Brand kit",
  "Pricing",
  "Account and sign-in",
  "Other",
] as const;

export type FeedbackFeature = (typeof FEEDBACK_FEATURES)[number];

export type TesterFeedback = {
  id: string;
  at: string; // ISO time it was posted
  feature: FeedbackFeature;
  rating: number | null; // 1 to 5 stars, or null when they skipped it
  comment: string;
  email: string; // the tester's sign-in email ("" when accounts are off)
  page: string; // which page they were on when they opened the form
};

export const MAX_COMMENT = 4000;
const MAX_PAGE = 60;

/** The studio pages, as the feature a tester most likely means when they open Feedback from there. */
const PAGE_FEATURE: Record<string, FeedbackFeature> = {
  product: "My Product Studio",
  create: "Create",
  templates: "Templates",
  film: "Film Set",
  script: "Script to Video",
  clips: "Clip My Video",
  sizes: "Post Everywhere",
  brand: "Brand kit",
  pricing: "Pricing",
  account: "Account and sign-in",
};

const PAGE_NAME: Record<string, string> = {
  home: "Home",
  product: "My Product Studio",
  create: "Create",
  templates: "Templates",
  gallery: "Gallery",
  film: "Film Set",
  script: "Script to Video",
  clips: "Clip My Video",
  sizes: "Post Everywhere",
  brand: "Brand kit",
  pricing: "Pricing",
  account: "Account",
};

/** The feature to pick first in the form, from the page they were on ("" = let them choose). */
export function featureForPage(page: string): FeedbackFeature | "" {
  return PAGE_FEATURE[page] ?? "";
}

/** A plain name for the page they were on, for the Owner page and the spreadsheet. */
export function pageName(page: string): string {
  return PAGE_NAME[page] ?? page;
}

/** Checks what the browser sent. Returns the cleaned entry (without id, time and email) or an error to show. */
export function cleanFeedback(body: unknown): { ok: true; feature: FeedbackFeature; rating: number | null; comment: string; page: string } | { ok: false; error: string } {
  const b = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  const feature = FEEDBACK_FEATURES.find((f) => f === b.feature);
  if (!feature) return { ok: false, error: "Please pick which feature this is about." };
  let rating: number | null = null;
  if (b.rating !== undefined && b.rating !== null && b.rating !== "" && b.rating !== 0) {
    const n = Number(b.rating);
    if (!Number.isInteger(n) || n < 1 || n > 5) return { ok: false, error: "Stars go from 1 to 5." };
    rating = n;
  }
  // Keep line breaks, drop other control characters.
  const comment = (typeof b.comment === "string" ? b.comment : "")
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, "")
    .trim();
  if (!comment && rating === null) return { ok: false, error: "Please write a comment or pick some stars." };
  if (comment.length > MAX_COMMENT) return { ok: false, error: `That's a bit long. Please keep it under ${MAX_COMMENT.toLocaleString("en-US")} characters.` };
  const page = typeof b.page === "string" ? b.page.replace(/[^\w /-]/g, "").slice(0, MAX_PAGE) : "";
  return { ok: true, feature, rating, comment, page };
}

/** One spreadsheet cell. Quotes it, and stops a cell starting with = + - @ being run as a formula. */
function cell(v: string | number | null): string {
  let s = v === null ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

/** All feedback as a CSV spreadsheet, newest first. */
export function feedbackCsv(list: TesterFeedback[]): string {
  const head = ["Date", "Feature", "Stars", "Comment", "Tester email", "Page they were on"];
  const rows = newestFirst(list).map((f) => [f.at.replace("T", " ").slice(0, 16) + " UTC", f.feature, f.rating, f.comment, f.email, pageName(f.page)].map(cell).join(","));
  // The BOM lets Excel read accents and curly quotes correctly.
  return "﻿" + [head.map(cell).join(","), ...rows].join("\r\n") + "\r\n";
}

export function newestFirst(list: TesterFeedback[]): TesterFeedback[] {
  return [...list].sort((a, b) => b.at.localeCompare(a.at));
}

/** Average stars for each feature (only entries that gave stars), for the Owner page summary. */
export function featureSummary(list: TesterFeedback[]): { feature: FeedbackFeature; count: number; avg: number | null }[] {
  return FEEDBACK_FEATURES.map((feature) => {
    const mine = list.filter((f) => f.feature === feature);
    const rated = mine.filter((f) => f.rating !== null);
    const avg = rated.length ? Math.round((rated.reduce((t, f) => t + (f.rating ?? 0), 0) / rated.length) * 10) / 10 : null;
    return { feature, count: mine.length, avg };
  }).filter((s) => s.count > 0);
}
