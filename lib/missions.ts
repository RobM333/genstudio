// "Your first missions" for the Founding 100 testers (Rob, 2026-12-14): four
// short jobs that walk a new tester through what ToastyFly is for, with three
// quick questions after each one and a short survey at the end. The answers go
// to the Owner page (/admin#feedback) and its spreadsheet, so a tester's time
// always turns into something the team can act on.
// No "server-only" here: the studio, the Owner page and the tests share it.

import type { Place } from "./help";

export const MISSION_IDS = ["product", "ad", "post", "check"] as const;
export type MissionId = (typeof MISSION_IDS)[number];

export type Mission = {
  id: MissionId;
  title: string; // the checklist line
  how: string; // one or two plain sentences on how to do it
  go: Place; // where the Go button takes them
  goLabel: string;
  short: string; // a short name for the Owner page and the spreadsheet
  /** The three questions asked when it's done. Same shape for every mission, worded to fit it. */
  ask: { right: string; wrong: string; real: string };
};

export const MISSIONS: Mission[] = [
  {
    id: "product",
    title: "Make one product photo",
    how: "Open My Product Studio, add a photo of something you sell, pick a scene, choose your favourite of the 4 looks and press Make it.",
    go: "product",
    goLabel: "Open My Product Studio",
    short: "Product photo",
    ask: {
      right: "Did your product photo come out right first time?",
      wrong: "What was wrong with it, if anything?",
      real: "Would you use this photo for real, in your shop or ads?",
    },
  },
  {
    id: "ad",
    title: "Make one ad",
    how: "Open Create and pick Full ad. Say what you sell and who it's for, check the plan and the estimated price, then build it.",
    go: "ad",
    goLabel: "Make an ad",
    short: "Ad",
    ask: {
      right: "Did your ad come out right first time?",
      wrong: "What was wrong with it, if anything?",
      real: "Would you run this ad for real?",
    },
  },
  {
    id: "post",
    title: "Make one Post Everywhere set",
    how: "Open Post Everywhere, pick something you made (or upload a post you already have), choose your apps and make the set.",
    go: "sizes",
    goLabel: "Open Post Everywhere",
    short: "Post Everywhere set",
    ask: {
      right: "Did every size come out right first time?",
      wrong: "Which size or caption was wrong, and how?",
      real: "Would you post these for real?",
    },
  },
  {
    id: "check",
    title: "See Final check at work",
    how: "Every picture and video is checked before you see it. Under a finished result, find the Final check note and press \"Was it right?\"",
    go: "gallery",
    goLabel: "Open my gallery",
    short: "Final check",
    ask: {
      right: "Did Final check get it right? (It should spot real problems and leave good results alone.)",
      wrong: "What did it miss, or get wrong?",
      real: "Would you trust it on your real work?",
    },
  },
];

export function missionById(id: string): Mission | undefined {
  return MISSIONS.find((m) => m.id === id);
}

export const RIGHT_WORDS = ["", "Not at all", "Not really", "Partly", "Nearly", "Spot on"];

export const USE_FOR_REAL = ["yes", "maybe", "no"] as const;
export type UseForReal = (typeof USE_FOR_REAL)[number];
export const USE_WORDS: Record<UseForReal, string> = { yes: "Yes", maybe: "Maybe", no: "No" };

/** End survey, question 1: what they'd pay each month. */
export const PRICE_CHOICES = ["Nothing, free plan only", "About $10 a month", "About $19 a month", "About $49 a month", "More than $49 a month", "Not sure yet"] as const;

/** End survey, question 3: the tool they'd miss most. */
export const MISS_CHOICES = [
  "My Product Studio",
  "Ads",
  "Post Everywhere",
  "Final check and free remake",
  "Brand kit",
  "Templates",
  "Script to Video",
  "Clip My Video",
  "Film Set",
  "You, talking",
  "None of them",
] as const;

// ---------- Progress, kept in this browser and synced to the account (components/account/sync.ts) ----------

export type MissionProgress = {
  done: Partial<Record<MissionId, number>>; // when each mission was finished
  answered: Partial<Record<MissionId, boolean>>; // the 3 questions were sent
  surveyDone?: boolean;
  hidden?: boolean; // the person tucked the card away (the menu brings it back)
};

export const EMPTY_PROGRESS: MissionProgress = { done: {}, answered: {} };

export const MISSION_KEY = "toastyfly.missions.v1";

/** Tells the studio a mission was just finished (Post Everywhere's runner uses it; the studio listens). */
export const MISSION_EVENT = "toastyfly:mission";
export function announceMission(id: MissionId) {
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(MISSION_EVENT, { detail: id }));
}

export function readProgress(raw: string | null): MissionProgress {
  try {
    const p = JSON.parse(raw ?? "null") as MissionProgress | null;
    if (!p || typeof p !== "object") return { ...EMPTY_PROGRESS };
    return { done: { ...(p.done ?? {}) }, answered: { ...(p.answered ?? {}) }, surveyDone: !!p.surveyDone, hidden: !!p.hidden };
  } catch {
    return { ...EMPTY_PROGRESS };
  }
}

/** A mission counts as done once it was finished or its questions were answered. */
export function isDone(p: MissionProgress, id: MissionId): boolean {
  return !!p.done[id] || !!p.answered[id];
}

export function doneCount(p: MissionProgress): number {
  return MISSION_IDS.filter((id) => isDone(p, id)).length;
}

/** Missions finished but whose three questions are still waiting. */
export function waitingQuestions(p: MissionProgress): MissionId[] {
  return MISSION_IDS.filter((id) => isDone(p, id) && !p.answered[id]);
}

