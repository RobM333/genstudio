import "server-only";
import { remakeLeft, type User } from "./store";
import { shownCredits } from "./credits";
import { monthKey } from "../promise";

/** What the browser may know about the signed-in person. */
export function publicUser(u: User) {
  return {
    email: u.email,
    name: u.name ?? "",
    credits: shownCredits(u.credits),
    plan: u.plan,
    planUntil: u.planUntil ?? null,
    founding: Boolean(u.founding),
    admin: Boolean(u.admin),
    voice: u.voice ? { at: u.voice.at } : null,
    promiseUsed: u.promise?.month === monthKey(Date.now()) ? u.promise.used : 0,
    /** Credits' worth of free remakes left this month (for results turned down). */
    remakeLeft: remakeLeft(u),
    createdAt: u.createdAt,
  };
}

export type PublicUser = ReturnType<typeof publicUser>;
