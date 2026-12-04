// "Make versions" (Rob, 2026-12-04): small businesses win on volume, so one
// finished ad or product picture can become 3 or 5 versions to test.
// - Ads: "New opening hook". The ad stays the same and only its first scene and
//   first line change, so only that scene (and the voice, the join and the mix)
//   is made again. The person reads and edits the new lines before paying.
// - My Product Studio pictures: the same product in new scenes, each checked
//   against their photo, and optionally in every shape (Tall, Square, Wide).

import { adLanguage, fitLine, maxVoiceChars, maxVoiceWords, SCENE_SECONDS, speaksOnScreen, wantsOnScreenText, type AdBrief, type AdPlan, type AdScene } from "./adplan";
import { brandVoiceLine } from "./brand";
import type { AspectRatio } from "./models";
import { scenesFor, type ProductScene, type Subject } from "./productscenes";

export const VERSION_COUNTS = [3, 5] as const;
export type VersionCount = (typeof VERSION_COUNTS)[number];
export function versionCount(n: unknown): VersionCount {
  return Number(n) === 5 ? 5 : 3;
}

/** Versions are named A, B, C... in the order they were made, after any made before in the same group. */
export function versionLetter(i: number): string {
  return String.fromCharCode(65 + (i % 26));
}

/** A different way into the ad for each version, so the hooks really differ. */
export const HOOK_ANGLES = [
  "a question the viewer can't help answering in their head",
  "a bold, confident claim about the result",
  "the everyday problem, shown in a moment the viewer recognises",
  "a surprising or unusual visual that makes people stop scrolling",
  "the finished result first, then we see how it happened",
] as const;

// ---------- ad hooks ----------

export function hookInstructions(brief: AdBrief, plan: AdPlan, count: number): string {
  const first = plan.scenes[0];
  const talking = first ? speaksOnScreen(first) : false;
  const allowText = Boolean(plan.allowText) || wantsOnScreenText(`${brief.product} ${brief.audience}`);
  const talks = brandVoiceLine(brief.brand);
  const max = maxVoiceChars(SCENE_SECONDS, brief.language) ? `${maxVoiceChars(SCENE_SECONDS, brief.language)} characters` : `${maxVoiceWords(SCENE_SECONDS)} words`;
  return `You are an award-winning ad creative director. An ad is finished and the advertiser wants to test ${count} new openings.
Write ${count} different replacements for scene 1 only (the first ${SCENE_SECONDS} seconds). Everything after scene 1 stays exactly as it is, so each new opening must lead naturally into scene 2.
Use a different angle for each one, in this order: ${HOOK_ANGLES.slice(0, count).map((a, i) => `${i + 1}) ${a}`).join("; ")}.
Rules:
- Keep everything in the look line the same (product, people, outfits, colours, setting, light). The product looks exactly as before.
- "visual": one clear action in ${SCENE_SECONDS} seconds, 20 to 45 words, what we see and what moves. ${allowText ? "Only the words the user asked for may appear on screen." : "Nothing written anywhere: no captions, signs, labels or lettering."} Never put spoken words in "visual". No real people, celebrities, brands or logos. Adults only.
- "camera": shot type and one move.
- "text": up to 5 words of on-screen copy for that moment.
- "voice": the opening line, at most ${max}, one or two complete sentences in ${adLanguage(brief.language)}, natural and spoken, in a ${brief.tone.toLowerCase()} tone. Each line must be clearly different from the others and from the current one.${talks ? ` How the brand speaks: ${talks}.` : ""}
- ${talking ? "Someone on screen says the line to camera: show that one speaker facing the camera in a medium shot or close-up, mouth clearly visible, with no one else talking." : "A narrator reads the line: nobody on screen talks or moves their lips."}
Reply with JSON only: {"hooks":[{"visual":"...","camera":"...","text":"...","voice":"..."}]}`;
}

export function hookPrompt(brief: AdBrief, plan: AdPlan): string {
  return `Product: ${brief.product}
Audience: ${brief.audience || "not given"}
Look (keep the same): ${plan.look}
Current scene 1: ${JSON.stringify(plan.scenes[0] ?? {})}
Scene 2 (stays): ${JSON.stringify(plan.scenes[1] ?? plan.endCard)}`;
}

const clip = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");

/** A hook keeps the first scene's speaker, so the price shown before writing holds. */
function asHook(o: Record<string, unknown>, plan: AdPlan, language?: string): AdScene | null {
  const visual = clip(o.visual, 500);
  const voice = fitLine(clip(o.voice, 200), SCENE_SECONDS, language);
  if (visual.length < 8 || !voice) return null;
  return {
    visual,
    camera: clip(o.camera, 120) || plan.scenes[0]?.camera || "medium shot, slow push-in",
    text: clip(o.text, 60).split(" ").slice(0, 6).join(" "),
    voice,
    speaker: plan.scenes[0]?.speaker ?? "voiceover",
  };
}

/** Reads the writer's reply. Null when it isn't usable; repeated lines are dropped. */
export function parseHooks(raw: string, plan: AdPlan, count: number, language?: string): AdScene[] | null {
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start === -1 || end <= start) return null;
  try {
    const j = JSON.parse(raw.slice(start, end + 1)) as { hooks?: unknown };
    const seen = new Set([norm(plan.scenes[0]?.voice ?? "")]);
    const hooks: AdScene[] = [];
    for (const h of Array.isArray(j.hooks) ? j.hooks : []) {
      const s = asHook((h ?? {}) as Record<string, unknown>, plan, language);
      if (!s || seen.has(norm(s.voice))) continue;
      seen.add(norm(s.voice));
      hooks.push(s);
      if (hooks.length === count) break;
    }
    return hooks.length === count ? hooks : null;
  } catch {
    return null;
  }
}
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** Plain openings when the writer can't be reached. */
export function hooksWithRules(brief: AdBrief, plan: AdPlan, count: number): AdScene[] {
  const product = brief.product.trim().split(/[.!?\n]/)[0].slice(0, 80) || "the product";
  const name = product.split(/[,:;–—(]| - /)[0].trim().split(" ").slice(0, 4).join(" ") || "it";
  const who = brief.audience.trim() ? `a person from the audience (${brief.audience.trim().slice(0, 80)})` : "a person who would love it";
  const base = plan.scenes[0];
  const ideas = [
    { visual: `${cap(who)} pauses mid-task and looks straight at the problem ${name} solves, a small moment of frustration, natural light`, camera: "medium close-up, slow push-in", text: "Sound familiar?", voice: "Ever wish this part was easier?" },
    { visual: `${product} sits in sharp focus as light sweeps across it, confident and premium`, camera: "close-up, slow orbit", text: "The one", voice: `This is the only ${name} you need.` },
    { visual: `${cap(who)} struggles with the everyday problem, then glances at ${product} nearby`, camera: "medium shot, gentle handheld", text: "Every day", voice: "Tired of the same old problem?" },
    { visual: `An unexpected close-up: ${product} appears from the edge of the frame in a bold, surprising way`, camera: "macro close-up, quick slide", text: "Wait for it", voice: "You won't believe how simple this is." },
    { visual: `The happy result first: ${who} relaxed and smiling, with ${product} beside them`, camera: "wide shot, slow pull-back", text: "This feeling", voice: "Here's how I got here." },
  ];
  return ideas.slice(0, count).map((x) => ({ ...x, voice: fitLine(x.voice, SCENE_SECONDS, brief.language), speaker: base?.speaker ?? "voiceover" }));
}

const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** The ad's plan with a new opening. */
export function withHook(plan: AdPlan, hook: AdScene): AdPlan {
  return { ...plan, scenes: plan.scenes.map((s, i) => (i === 0 ? { ...s, ...hook } : s)) };
}

/** A stand-in opening for the price before the lines are written: same speaker, a typical line length. */
export function sampleHook(plan: AdPlan): AdScene {
  const s = plan.scenes[0];
  return { ...s, visual: `${s.visual} (new)`, voice: `${s.voice} again` };
}

// ---------- product picture versions ----------

/** Fixed sizes for every shape, the same ones the apps want. */
export const SHAPE_PX: Record<"9:16" | "1:1" | "16:9", { w: number; h: number; label: string }> = {
  "9:16": { w: 1080, h: 1920, label: "Tall 9:16" },
  "1:1": { w: 1080, h: 1080, label: "Square 1:1" },
  "16:9": { w: 1920, h: 1080, label: "Wide 16:9" },
};
export type VersionShape = keyof typeof SHAPE_PX;
export const VERSION_SHAPES = Object.keys(SHAPE_PX) as VersionShape[];

/** The other shapes a picture needs for "every shape". */
export function otherShapes(ar: AspectRatio): VersionShape[] {
  return VERSION_SHAPES.filter((s) => s !== ar);
}

/** The scene a picture was made in, read from its words. */
export function sceneOf(prompt: string): ProductScene | undefined {
  return scenesFor("product").find((s) => prompt.includes(s.where));
}

/** New scenes for the versions: never the one the picture is already in, nor ones already used in this group. */
export function versionScenes(subject: Subject, prompt: string, count: number, used: string[] = []): ProductScene[] {
  const now = sceneOf(prompt)?.id;
  const fresh = scenesFor(subject).filter((s) => s.id !== now && !used.includes(s.id));
  const pool = fresh.length >= count ? fresh : scenesFor(subject).filter((s) => s.id !== now);
  return pool.slice(0, count);
}

/** What picture versions cost: each picture (checked against the photo), plus two AI-filled shapes each when asked. */
export function pictureVersionsCost(onePicture: number, fill: number, count: number, everyShape: boolean): number {
  return count * (onePicture + (everyShape ? 2 * fill : 0));
}
