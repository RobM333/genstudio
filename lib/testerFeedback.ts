// Feedback from the Founding 100 testers (Rob, 2026-12-04): they pick which
// feature it's about, give it 1 to 5 stars if they like, write a comment and
// press Post. Every entry is kept so the owner can read them all on the Owner
// page and download them as a spreadsheet (CSV).
// No "server-only" here: the form, the Owner page and the tests share it.
//
// Since 2026-12-14 the same list also keeps the structured tester answers:
// the three questions after each first mission, the end survey, and "Tell us
// what broke" reports (which carry the page and latest job automatically).

import { MISS_CHOICES, MISSION_IDS, PRICE_CHOICES, USE_FOR_REAL, USE_WORDS, missionById, type MissionId, type UseForReal } from "./missions";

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

/** What kind of post it is. Older posts (from before missions) have none, and count as "note". */
export const FEEDBACK_KINDS = ["note", "mission", "survey", "broke"] as const;
export type FeedbackKind = (typeof FEEDBACK_KINDS)[number];
export const KIND_NAMES: Record<FeedbackKind, string> = { note: "Feedback", mission: "Mission check-in", survey: "End survey", broke: "Something broke" };

export type FeedbackFeature = (typeof FEEDBACK_FEATURES)[number];

export type TesterFeedback = {
  id: string;
  at: string; // ISO time it was posted
  feature: FeedbackFeature;
  rating: number | null; // 1 to 5 stars, or null when they skipped it
  comment: string;
  email: string; // the tester's sign-in email ("" when accounts are off)
  page: string; // which page they were on when they opened the form
  kind?: FeedbackKind; // missing on older posts = "note"
  // Mission check-in (3 questions):
  mission?: MissionId;
  rightFirstTime?: number | null; // 1 to 5
  whatWrong?: string;
  useForReal?: UseForReal | "";
  // End survey:
  price?: string;
  almostQuit?: string;
  missMost?: string;
  // Something broke (attached automatically):
  job?: string;
  device?: string;
};

export function kindOf(f: Pick<TesterFeedback, "kind">): FeedbackKind {
  return f.kind ?? "note";
}

export const MAX_COMMENT = 4000;
export const MAX_SHORT = 1500;
const MAX_PAGE = 60;
const MAX_JOB = 800;
const MAX_DEVICE = 200;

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

/** Keeps line breaks, drops other control characters, trims. */
function text(v: unknown): string {
  return (typeof v === "string" ? v : "")
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, "")
    .trim();
}

/** One line of plain text (no line breaks), cut to a length. */
function line(v: unknown, max: number): string {
  return text(v).replace(/\s+/g, " ").slice(0, max);
}

export type CleanFeedback = Omit<TesterFeedback, "id" | "at" | "email">;

const tooLong = (max: number) => `That's a bit long. Please keep it under ${max.toLocaleString("en-US")} characters.`;

/** Checks what the browser sent. Returns the cleaned entry (without id, time and email) or an error to show. */
export function cleanFeedback(body: unknown): ({ ok: true } & CleanFeedback) | { ok: false; error: string } {
  const b = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  const kind: FeedbackKind = FEEDBACK_KINDS.find((k) => k === b.kind) ?? "note";
  const page = typeof b.page === "string" ? b.page.replace(/[^\w /-]/g, "").slice(0, MAX_PAGE) : "";
  const comment = text(b.comment);
  if (comment.length > MAX_COMMENT) return { ok: false, error: tooLong(MAX_COMMENT) };

  if (kind === "mission") {
    const mission = MISSION_IDS.find((m) => m === b.mission);
    if (!mission) return { ok: false, error: "We couldn't tell which mission this is about." };
    const n = Number(b.rightFirstTime);
    if (!Number.isInteger(n) || n < 1 || n > 5) return { ok: false, error: "Please pick a number from 1 to 5." };
    const useForReal = USE_FOR_REAL.find((u) => u === b.useForReal);
    if (!useForReal) return { ok: false, error: "Please say if you'd use it for real." };
    const whatWrong = text(b.whatWrong);
    if (whatWrong.length > MAX_SHORT) return { ok: false, error: tooLong(MAX_SHORT) };
    return { ok: true, kind, feature: MISSION_FEATURE[mission], rating: null, comment, page, mission, rightFirstTime: n, whatWrong, useForReal };
  }

  if (kind === "survey") {
    const price = PRICE_CHOICES.find((c) => c === b.price) ?? "";
    const missMost = MISS_CHOICES.find((c) => c === b.missMost) ?? "";
    const almostQuit = text(b.almostQuit);
    if (almostQuit.length > MAX_SHORT) return { ok: false, error: tooLong(MAX_SHORT) };
    if (!price && !missMost && !almostQuit && !comment) return { ok: false, error: "Please answer at least one question." };
    return { ok: true, kind, feature: "Other", rating: null, comment, page, price, almostQuit, missMost };
  }

  if (kind === "broke") {
    if (!comment) return { ok: false, error: "Please tell us what went wrong, even in a few words." };
    const feature = FEEDBACK_FEATURES.find((f) => f === b.feature) || featureForPage(page) || "Other";
    return { ok: true, kind, feature, rating: null, comment, page, job: line(b.job, MAX_JOB), device: line(b.device, MAX_DEVICE) };
  }

  const feature = FEEDBACK_FEATURES.find((f) => f === b.feature);
  if (!feature) return { ok: false, error: "Please pick which feature this is about." };
  let rating: number | null = null;
  if (b.rating !== undefined && b.rating !== null && b.rating !== "" && b.rating !== 0) {
    const n = Number(b.rating);
    if (!Number.isInteger(n) || n < 1 || n > 5) return { ok: false, error: "Stars go from 1 to 5." };
    rating = n;
  }
  if (!comment && rating === null) return { ok: false, error: "Please write a comment or pick some stars." };
  return { ok: true, kind: "note", feature, rating, comment, page };
}

/** The feature each mission is mostly about, so the feature filter still works for them. */
const MISSION_FEATURE: Record<MissionId, FeedbackFeature> = {
  product: "My Product Studio",
  ad: "Create",
  post: "Post Everywhere",
  check: "Other",
};

/** One spreadsheet cell. Quotes it, and stops a cell starting with = + - @ being run as a formula. */
function cell(v: string | number | null): string {
  let s = v === null ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

/** All feedback as a CSV spreadsheet, newest first. Every answer has its own column. */
export function feedbackCsv(list: TesterFeedback[]): string {
  const head = [
    "Date",
    "Type",
    "Feature",
    "Mission",
    "Stars",
    "Right first time (1-5)",
    "What was wrong",
    "Would use it for real",
    "Price they'd pay",
    "What almost made them quit",
    "Tool they'd miss most",
    "Comment",
    "Tester email",
    "Page they were on",
    "Job (attached)",
    "Device",
  ];
  const rows = newestFirst(list).map((f) =>
    [
      f.at.replace("T", " ").slice(0, 16) + " UTC",
      KIND_NAMES[kindOf(f)],
      f.feature,
      f.mission ? (missionById(f.mission)?.short ?? f.mission) : "",
      f.rating,
      f.rightFirstTime ?? null,
      f.whatWrong ?? "",
      f.useForReal ? USE_WORDS[f.useForReal] : "",
      f.price ?? "",
      f.almostQuit ?? "",
      f.missMost ?? "",
      f.comment,
      f.email,
      pageName(f.page),
      f.job ?? "",
      f.device ?? "",
    ]
      .map(cell)
      .join(","),
  );
  // The BOM lets Excel read accents and curly quotes correctly.
  return "\ufeff" + [head.map(cell).join(","), ...rows].join("\r\n") + "\r\n";
}

export function newestFirst(list: TesterFeedback[]): TesterFeedback[] {
  return [...list].sort((a, b) => b.at.localeCompare(a.at));
}

/** Average stars for each feature (only entries that gave stars), for the Owner page summary. */
export function featureSummary(all: TesterFeedback[]): { feature: FeedbackFeature; count: number; avg: number | null }[] {
  const list = all.filter((f) => kindOf(f) === "note");
  return FEEDBACK_FEATURES.map((feature) => {
    const mine = list.filter((f) => f.feature === feature);
    const rated = mine.filter((f) => f.rating !== null);
    const avg = rated.length ? Math.round((rated.reduce((t, f) => t + (f.rating ?? 0), 0) / rated.length) * 10) / 10 : null;
    return { feature, count: mine.length, avg };
  }).filter((s) => s.count > 0);
}

/** Per mission: how many check-ins, average "right first time", and would-use-it-for-real counts. */
export function missionSummary(list: TesterFeedback[]): { mission: MissionId; name: string; count: number; avgRight: number | null; yes: number; maybe: number; no: number }[] {
  return MISSION_IDS.map((mission) => {
    const mine = list.filter((f) => kindOf(f) === "mission" && f.mission === mission);
    const scored = mine.filter((f) => typeof f.rightFirstTime === "number");
    const avgRight = scored.length ? Math.round((scored.reduce((t, f) => t + (f.rightFirstTime ?? 0), 0) / scored.length) * 10) / 10 : null;
    const n = (u: UseForReal) => mine.filter((f) => f.useForReal === u).length;
    return { mission, name: missionById(mission)!.short, count: mine.length, avgRight, yes: n("yes"), maybe: n("maybe"), no: n("no") };
  });
}

/** End survey: how many picked each price and each most-missed tool (most picked first). */
export function surveySummary(list: TesterFeedback[]): { count: number; prices: { choice: string; count: number }[]; miss: { choice: string; count: number }[] } {
  const mine = list.filter((f) => kindOf(f) === "survey");
  const tally = (choices: readonly string[], pick: (f: TesterFeedback) => string | undefined) =>
    choices
      .map((choice) => ({ choice, count: mine.filter((f) => pick(f) === choice).length }))
      .filter((c) => c.count > 0)
      .sort((a, b) => b.count - a.count);
  return { count: mine.length, prices: tally(PRICE_CHOICES, (f) => f.price), miss: tally(MISS_CHOICES, (f) => f.missMost) };
}

