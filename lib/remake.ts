// Two simple promises about credits, shared by the studio, the server and the
// Pricing page:
//
// 1. "Not what you asked for?" Tap 👎 on a picture or video, say what's off,
//    and the remake is free. Once per result, within a day, and only up to a
//    monthly allowance worth a fifth of the plan's monthly credits, so the cost
//    to us stays bounded (at most about 20% more AI spend per plan).
// 2. Unused credits roll over for one month: each month's refill never takes
//    the balance past two months' worth, and nobody ever loses credits they have.
//
// Taste counts here (unlike the automatic check's refunds): if it isn't what
// you meant, you can say so. The limits are what keep that affordable.

import { PLANS } from "./pricing";

export type PlanKey = "free" | "creator" | "pro" | "studio";

/** Share of a plan's monthly credits that free remakes can use each month. */
export const REMAKE_SHARE = 0.2;

/** A result can be turned down for a free remake within this many hours of being made. */
export const REMAKE_WINDOW_HOURS = 24;

export function planCredits(plan: PlanKey | string): number {
  return PLANS.find((p) => p.id === plan)?.credits ?? PLANS[0].credits;
}

/** Credits' worth of free remakes each month on a plan (Free 10, Creator 100, Pro 300, Studio 1,000). */
export function remakeAllowance(plan: PlanKey | string): number {
  return Math.round(planCredits(plan) * REMAKE_SHARE);
}

/** What a result needs to be for a free remake. Kept plain so it can be tested. */
export type RemakeFacts = {
  kind: "image" | "video";
  createdAt: number;
  /** Full ads, talking videos, Film Set, Script to Video and Canva designs aren't covered (yet). */
  project?: boolean;
  /** Already a free remake: never two in a row. */
  free?: boolean;
  /** This result already had its free remake. */
  used?: boolean;
  /** Made in demo mode, where everything is free anyway. */
  demo?: boolean;
};

export function canFreeRemake(f: RemakeFacts, now = Date.now()): boolean {
  if (f.project || f.free || f.used || f.demo) return false;
  return now - f.createdAt <= REMAKE_WINDOW_HOURS * 3600_000;
}

/** Whether a remake of this many credits fits in what's left of this month's allowance. */
export function fitsAllowance(credits: number, left: number): boolean {
  return credits > 0 && credits <= left + 1e-9;
}

/**
 * The monthly refill with rollover. Adds the plan's credits, but the refill
 * never takes the balance past two months' worth (this month plus one month
 * rolled over). Never takes credits away. Bought top-ups, when they exist,
 * should be kept outside this (they don't expire).
 */
export function refillCredits(balance: number, monthly: number): number {
  const b = Math.max(0, balance || 0);
  return Math.round(Math.max(0, Math.min(monthly, monthly * 2 - b)) * 10) / 10;
}

/** The most a balance can reach from monthly refills alone. */
export function rolloverCap(plan: PlanKey | string): number {
  return planCredits(plan) * 2;
}

/** Short lines for the Pricing page, so the words and the rules can't drift apart. */
export const REMAKE_HEADLINE = "Not what you asked for? Get one free remake";
export const ROLLOVER_HEADLINE = "Unused credits roll over for a month";

export function remakeDetail(): string {
  return `Tap 👎 on a picture or video within a day, tell us what's off, and we make it once more for free. One free remake per result. Each plan includes free remakes worth up to ${Math.round(
    REMAKE_SHARE * 100,
  )}% of its monthly credits. Full ads, talking videos, Film Set and Script to Video aren't included yet.`;
}

export function rolloverDetail(): string {
  return `Credits you don't use this month carry over to the next one, up to one month's worth. So on Creator your balance can build up to ${rolloverCap(
    "creator",
  ).toLocaleString("en-US")} credits. Nothing you have is ever taken away.`;
}
