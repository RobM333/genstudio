// The final check: every picture and video is looked over before the person
// sees it.
//
// 1. Free checks, done by the browser: is it the shape that was asked for, and
//    is a video about the length that was asked for?
// 2. The checking AI looks at it (and listens to a video when nobody asked for
//    speech) for clear faults: garbled words, something named that's missing,
//    a product that changes, broken hands or bodies, black bars.
// 3. If it found a clear fault, the result is made once more with the checker's
//    fix, checked again, and the better of the two is shown. The remake is on
//    us: its credits go straight back.
// 4. Anything still wrong after that is handled by the no wasted credits promise
//    (lib/promise.ts), just as before.
//
// The person only sees a "Final check" step on the progress bar and a short
// "checked" line under the result.

import type { Analysis } from "./analyze";
import type { FaultCode } from "./promise";

export type FinalCheck = {
  state: "checking" | "fixing" | "done";
  found?: string[]; // what the first look found
  fixed?: boolean; // a remake was better, so it's the one shown
  remade?: boolean; // a remake was made (whether or not it was kept)
  result?: Analysis | null; // the check of the result that's shown, for the promise
};

const RATIOS: Record<string, number> = { "16:9": 16 / 9, "9:16": 9 / 16, "1:1": 1, "4:5": 4 / 5, "5:4": 5 / 4, "4:3": 4 / 3, "3:4": 3 / 4, "3:2": 3 / 2, "2:3": 2 / 3, "21:9": 21 / 9 };

/** A plain sentence when a result came out in the wrong shape. Null when it fits, or can't be told. */
export function shapeProblem(width: number, height: number, aspectRatio: string, slack = 0.06): string | null {
  const want = RATIOS[aspectRatio];
  if (!want || !(width > 0) || !(height > 0)) return null;
  if (Math.abs(width / height / want - 1) <= slack) return null;
  return `It came out in the wrong shape (${width}×${height}, not ${aspectRatio}).`;
}

/** A plain sentence when a video is far shorter than asked for, or has no length at all. */
export function lengthProblem(seconds: number, wanted?: number): string | null {
  if (!Number.isFinite(seconds)) return null;
  if (seconds < 0.5) return "The video is empty or won't play.";
  if (wanted && seconds < wanted * 0.6) return `The video is ${Math.round(seconds)}s long, but ${wanted}s was asked for.`;
  return null;
}

/** The free checks' findings, folded into the checking AI's result. A broken video counts as a clear fault. */
export function withTechnical(a: Analysis | null, problems: string[], kind: "image" | "video"): Analysis | null {
  if (!problems.length) return a;
  const base: Analysis = a ?? { problems: [], fix: "", prompt: "" };
  const faults: FaultCode[] = kind === "video" ? ["broken_video", ...(base.faults ?? []).filter((f) => f !== "broken_video")] : (base.faults ?? []);
  return { ...base, problems: [...problems, ...base.problems].slice(0, 4), faults, serious: true, technical: true };
}

/** The words the person asked to see, in quotes: "SUMMER SALE". */
export function quotedWords(prompt: string): string[] {
  return [...prompt.matchAll(/["“”]([^"“”]{2,80})["“”]/g)].map((m) => m[1].trim()).filter(Boolean);
}

const squash = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}$€£%]+/gu, "");
const TEXT_PROBLEM = /misspel|spell|garbl|gibberish|scrambl|letters|the word|words?\b|text|says|reads|sign|label|missing ["“”]|cut off/i;

/**
 * Checkers sometimes say words are wrong when they're right (real test, 1 Dec
 * 2026: "CROISSANTS is misspelled as CROISSANTS"). When everything the person
 * put in quotes is in what the checker itself read, its complaints about the
 * words are dropped.
 */
export function trustText(a: Analysis | null, prompt: string, kind: "image" | "video" = "image"): Analysis | null {
  if (!a || !a.seen) return a;
  const want = quotedWords(prompt);
  if (!want.length) return a;
  const seen = squash(a.seen);
  const missing = want.filter((w) => !seen.includes(squash(w)));
  if (missing.length) {
    // A picture whose words plainly aren't what was asked for is a clear fault, even if the checker didn't call it one.
    if (kind !== "image" || (a.faults ?? []).includes("garbled_text")) return a;
    const problem = `The words should read "${missing[0]}", but it says "${a.seen.slice(0, 80)}".`;
    return { ...a, problems: [problem, ...a.problems].slice(0, 4), faults: ["garbled_text", ...(a.faults ?? [])], serious: true, fix: a.fix || `Make the words read exactly "${missing[0]}".` };
  }
  const problems = a.problems.filter((p) => !TEXT_PROBLEM.test(p));
  if (problems.length === a.problems.length) return a;
  const faults = (a.faults ?? []).filter((f) => f !== "garbled_text");
  return { ...a, problems, faults, serious: problems.length > 0 && (Boolean(a.serious) || faults.length > 0), fix: problems.length ? a.fix : "" };
}

/**
 * Whether a remake is worth making: only for the clear faults the promise
 * covers (wrong or missing words, something named that's missing, a product
 * that changes, unwanted speech), and for pictures also broken hands or bodies.
 * A real test (1 Dec 2026) showed "serious" on its own is too loose: it remade
 * a fine piano picture over "one pair of hands, not two people's".
 * Shape and length problems come from the model itself, so a remake with the
 * same model would repeat them; those go to the promise instead.
 */
export function shouldRemake(a: Analysis | null | undefined, kind: "image" | "video"): boolean {
  if (!a || a.technical || !a.problems.length) return false;
  const faults = (a.faults ?? []).filter((f) => f !== "broken_video");
  if (faults.length) return true;
  return kind === "image" && Boolean(a.serious) && a.problems.some((p) => BROKEN_BODY.test(p));
}

const BROKEN_BODY = /\b(extra|sixth|six|fused|missing|deformed|distorted|warped|mangled|melted|broken|too many|three)\b.{0,30}\b(fingers?|hands?|arms?|legs?|limbs?|thumbs?|eyes?|faces?|teeth)\b|\b(fingers?|hands?|arms?|legs?|limbs?|faces?)\b.{0,20}\b(deformed|distorted|warped|mangled|melted|fused)\b/i;

/** The words for the remake: the checker's improved prompt for a video, the person's words plus the fix for a picture. */
export function remakePrompt(base: string, a: Analysis, kind: "image" | "video"): string {
  const fix = (a.fix || a.problems.join(" ")).trim();
  const speech = (a.faults ?? []).includes("unwanted_speech") ? " No one speaks: sound effects and ambience only." : "";
  if (kind === "video" && a.prompt && !speech) return a.prompt.slice(0, 1990);
  return `${base}\nImportant: ${fix}${speech}`.slice(0, 1990);
}

/** The short line shown under a result. Null when there's nothing worth saying. */
export function checkedNote(fc: FinalCheck | undefined): string | null {
  if (!fc || fc.state !== "done") return null;
  const what = (fc.found?.[0] ?? "").replace(/\.$/, "");
  if (fc.fixed) return `Our checker spotted a problem${what ? ` (${lower(what)})` : ""}, so we made it again before showing you. The remake was on us.`;
  if (!fc.result) return null; // the check itself didn't run, so say nothing
  if (!fc.result.problems.length) return "Checked by our AI before you saw it.";
  return null; // problems are shown by the promise note or the chat instead
}

const lower = (s: string) => (/^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);
