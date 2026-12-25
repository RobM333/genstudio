// My Avatar (grew out of "You, talking", Rob 2026-12-25): your own face and
// your own copied voice say a script you type, across a few scenes. Each scene
// can use a different "look" of you (another outfit or place), made from your
// own checked photo. Kept apart from the UI so the rules can be tested.

import { talkSeconds, TALK_PRICES } from "./talk";

export const AVATAR_NAME = "My Avatar";

/**
 * Which engine makes the face talk. Standard is the normal choice; Best is the
 * sharper version. Prices checked on fal.ai 2026-12-17.
 */
export type AvatarQuality = "standard" | "best";
export const AVATAR_ENGINES: Record<AvatarQuality, { id: string; perSecond: number; label: string; plain: string }> = {
  standard: { id: "fal-ai/kling-video/ai-avatar/v2/standard", perSecond: 0.0562, label: "Standard", plain: "Clear and natural. Good for most posts." },
  best: { id: "fal-ai/kling-video/ai-avatar/v2/pro", perSecond: 0.115, label: "Best", plain: "Sharper face and detail. Costs about twice as much." },
};
export const DEFAULT_QUALITY: AvatarQuality = "standard";

export function engineFor(quality: unknown) {
  return AVATAR_ENGINES[quality === "best" ? "best" : "standard"];
}

/** Every engine id, so the status check and the health check know them. */
export const AVATAR_ENGINE_IDS = Object.values(AVATAR_ENGINES).map((e) => e.id);

// ---------- Looks ----------

/** A look is a picture of you in another outfit or place, made from your own checked photo. */
export const MAX_LOOKS = 4;
/** Nano Banana 2 at 1K, checked on fal.ai 2026-12-04 (about $0.08; the top of the range is used for credits). */
export const LOOK_USD = 0.1;

export const LOOK_PLACES: { id: string; label: string; place: string }[] = [
  { id: "studio", label: "Studio", place: "a bright photo studio with a plain soft grey wall and soft even light" },
  { id: "home", label: "At home", place: "a cosy, tidy living room with warm daylight from a window" },
  { id: "kitchen", label: "Kitchen", place: "a clean modern kitchen with morning light" },
  { id: "office", label: "Office", place: "a modern office with a desk and plants, softly out of focus behind" },
  { id: "shop", label: "In a shop", place: "a small, stylish shop with shelves of products softly out of focus behind" },
  { id: "street", label: "Outside", place: "a sunny city street, softly out of focus behind" },
  { id: "nature", label: "Nature", place: "a green park with trees, golden evening light" },
];

/**
 * The picture prompt for a new look. The face must stay exactly the same person:
 * a look only changes the place, and the clothes if asked.
 */
export function lookPrompt(placeId: string, ownPlace: string, outfit: string): string {
  const place = (ownPlace.trim() || LOOK_PLACES.find((p) => p.id === placeId)?.place || LOOK_PLACES[0].place).slice(0, 200);
  const clothes = outfit.trim() ? `They are wearing ${outfit.trim().slice(0, 150)}.` : "Keep their own clothes.";
  return [
    "Keep this exact person: the same face, features, hair, skin tone, age and body. Do not change who they are.",
    `Put them in ${place}. ${clothes}`,
    "Head and shoulders, facing the camera and looking straight into it, mouth closed, relaxed and friendly.",
    "A real, natural photo with soft flattering light. Only this one person in the picture. No text, no logos.",
  ].join(" ");
}

/** A short name for a look, shown under its picture. */
export function lookLabel(placeId: string, ownPlace: string, outfit: string): string {
  const base = ownPlace.trim() || LOOK_PLACES.find((p) => p.id === placeId)?.label || "Look";
  const label = outfit.trim() ? `${base}, ${outfit.trim()}` : base;
  return label.length > 40 ? `${label.slice(0, 39)}…` : label;
}

// ---------- Scenes ----------

/** A scene is a few sentences of the script said by one look. About 15 seconds each, at most 4. */
export const SCENE_SECONDS = 15;
export const MAX_SCENES = 4;

function sentences(text: string): string[] {
  const t = text.replace(/\s+/g, " ").trim();
  if (!t) return [];
  return (t.match(/[^.!?。！？]+[.!?。！？]*["”’)]*\s*/g) ?? [t]).map((s) => s.trim()).filter(Boolean);
}

/**
 * Splits a script into scenes at sentence ends: sentences are added to a scene
 * until it would run past about 15 seconds. Never more than 4 scenes; a short
 * script stays one scene.
 */
export function splitScenes(text: string, language?: string, wanted?: number): string[] {
  const parts = sentences(text);
  if (parts.length === 0) return [];
  const total = talkSeconds(parts.join(" "), language);
  const count = Math.min(MAX_SCENES, parts.length, Math.max(1, wanted ?? Math.ceil(total / SCENE_SECONDS)));
  if (count <= 1) return [parts.join(" ")];
  // Share the sentences out so each scene gets about the same talking time.
  const target = total / count;
  const scenes: string[][] = [[]];
  let secs = 0;
  parts.forEach((s, i) => {
    const len = talkSeconds(s, language);
    const left = parts.length - i; // sentences still to place, this one included
    const scenesLeft = count - scenes.length;
    const current = scenes[scenes.length - 1];
    if (current.length > 0 && scenesLeft > 0 && (secs + len / 2 > target || left <= scenesLeft)) {
      scenes.push([s]);
      secs = len;
    } else {
      current.push(s);
      secs += len;
    }
  });
  return scenes.map((s) => s.join(" "));
}

/** What a video of these scenes costs us: the words in your voice, then each talking scene. Joining is about free. */
export function avatarCost(scenes: string[], quality: AvatarQuality, language?: string): number {
  const engine = AVATAR_ENGINES[quality];
  return scenes.reduce((sum, s) => {
    const secs = Math.max(3, talkSeconds(s, language) || 3);
    return sum + (s.length / 1000) * TALK_PRICES.speechPer1000Chars + secs * engine.perSecond;
  }, 0);
}

// ---------- Script check ----------

export type ScriptCheck = { ok: true } | { ok: false; reason: string };

const RULES: { test: RegExp; reason: string }[] = [
  {
    test: /\b(i am|i'm|this is|my name is|speaking as|on behalf of)\s+(the\s+)?(president|prime minister|governor|senator|mayor|police|fbi|irs|hmrc|ato|tax office|government|your bank|the bank|ceo of|founder of|elon musk|taylor swift|mrbeast|mr beast|oprah|kim kardashian)\b/i,
    reason: "Your avatar can only speak as you. Please don't have it pretend to be someone else, a company or an official.",
  },
  {
    test: /\b(as a|i'm a|i am a)\s+(happy|satisfied|real|verified|genuine|loyal|regular|long[- ]time)\s+(customer|buyer|client|user)\b|\b(five|5)[- ]star review\b|\bthis is (not|n't) an? (ad|advert|advertisement|sponsored)\b|\bnot (a )?(paid|sponsored)\b/i,
    reason: "Please don't make it sound like a customer review or an unpaid opinion. Your avatar is you, talking about your own business.",
  },
  {
    test: /\b(cures?|heals?|reverses?|prevents?)\s+(your\s+|all\s+)?(cancer|diabetes|anxiety|depression|arthritis|disease|illness|covid|insomnia|adhd|autism|hair loss)\b|\blose\s+\d+\s*(pounds|lbs|kg|kilos)\s+in\b|\bguaranteed\s+(results|returns|income|profit|weight loss|to work)\b|\b(double|triple)\s+your\s+money\b|\brisk[- ]free\s+(investment|returns|profit)\b|\bget rich\b/i,
    reason: "Your avatar can't promise health cures, weight loss or money results. Please describe what the product is and does instead.",
  },
  {
    test: /\bvote\s+(for|against|yes|no)\b|\b(election|ballot|candidate|campaign donation|political party)\b/i,
    reason: "Avatar videos can't be used for elections or politics.",
  },
];

/**
 * A quick check before anything is made. Your avatar speaks as you, about your
 * own work: never as someone else, never fake reviews, no health or money
 * promises, and no politics. The general safety check still runs too.
 */
export function checkAvatarScript(text: string): ScriptCheck {
  const t = text.replace(/\s+/g, " ");
  for (const r of RULES) if (r.test.test(t)) return { ok: false, reason: r.reason };
  return { ok: true };
}

/** Shown under every finished avatar video, and in the post boxes. */
export const AI_LABEL_NOTE =
  "This is an AI video of you. TikTok, Instagram, YouTube and Facebook ask you to label realistic AI videos. When you post to TikTok or YouTube from here, the AI label is ticked for you.";
