import { cleanFaults, type FaultCode } from "./promise";

// "Analyze & fix": an AI looks at a finished picture or video, compares it with
// what the user asked for, lists what's off, and suggests a better prompt.
// Pictures use a vision model (about 1 cent); videos use a video model
// (about 1 cent per 5 seconds).

export const IMAGE_ANALYZER = "openrouter/router/vision";
export const VIDEO_ANALYZER = "fal-ai/video-understanding";

export type Analysis = { problems: string[]; fix: string; prompt: string; serious?: boolean; faults?: FaultCode[]; technical?: boolean; seen?: string; label?: string };

/** Speech-to-text, used to catch a voice talking in a video when nobody asked for speech (a fraction of a cent). */
export const SPEECH_CHECKER = "fal-ai/whisper";

/**
 * The checking AI's instructions. productNote describes the product, so a
 * finished scene can be checked for the product changing on its way through.
 */
export function analysisInstructions(kind: "image" | "video", userPrompt: string, withProduct = false, productNote = ""): string {
  return `You are a careful film and photo director checking an AI-generated ${kind} against what the user asked for.
The user asked for:
"""${userPrompt.slice(0, 1500)}"""

Look closely at the ${kind}.${withProduct ? " The second picture is the product reference: the product in the first picture must look like it (same shape, colours and label). A different-looking product is a serious problem. Compare them part by part: the main body, any lid, cap, pump or box, and the label and its words. If a part that shows in the reference is gone from the first picture, that is \"product_changed\" and a serious problem. Everything that shows with the product in the reference belongs to it, so never report such a part as extra or not asked for. A new background, light, angle, distance or size in the frame is expected, not a change." : ""} Find up to 4 concrete problems, most important first. Check two things:
1. Does it match the request? Who and what is there, where each one is, which way they face, the camera position, the action${kind === "video" ? " and the order of events" : ""}, and any words (spelled exactly as asked, no extra words).
2. Does it make physical sense? Sightlines (people look at what they are paying attention to), gravity (nothing floats that should rest or be held), light and shadows coming from one consistent direction, reflections that match, hands and bodies (finger count, natural grip), sizes that fit next to each other, perspective and objects placed where they would really be${kind === "video" ? ", and natural motion: people or objects passing through each other or through doors, walls, cars or furniture; two people squeezing out of the same door or path when each should use their own; things changing shape, size or clothes; anything appearing or vanishing. Watch to the very last frame: if a main person or object disappears, turns into smoke, dust or a blur, or leaves the frame when they should stay, that is always a problem" : ""}.
${productNote ? `The product in this ${kind} is: ${productNote.slice(0, 300)}. It must keep the same shape, colours, label and logo from start to finish; any change is a problem.\n` : ""}Also list any real team names, brand logos or famous jersey numbers that appear without the user asking (they make the result unusable). Speech bubbles, captions, subtitles or lettering the user didn't ask for (including names or made-up writing on props such as a director's chair back, a sign, a mug or a screen), and black bars or a dark strip along an edge of the frame, are serious problems. If the request says nobody talks, someone clearly moving their lips as if talking is a problem. Ignore small style differences.${kind === "image" ? " Ignore small differences in placement or camera height (a little off centre, slightly above eye level) unless they spoil the picture. Only say something is cropped, cut off or hidden when the edge of the frame or another object really covers part of it." : ""} Do not name or identify real people.

Then mark only the clear faults: ones anyone would confirm with a yes or no, never taste or style. Use these codes:
- "garbled_text": words on screen are misspelled, scrambled or unreadable gibberish letters (not just a font you dislike). Words the user didn't ask for that are clearly nonsense count too. Only use it when you can actually see letters: copy what you see into "seen_text". If there are no letters anywhere, never use it.
- "product_changed": the product or logo${kind === "video" ? " visibly changes shape, colour, label or design during the video" : " clearly differs from the reference picture"}${withProduct || productNote ? "" : " (only when the request names a specific product)"}.
- "missing_item": a person, animal or object the user clearly named is not there at all${kind === "video" ? " (or vanishes for good)" : ""}.
Leave "faults" empty when unsure.

Reply with JSON only:
{"problems": ["short plain sentence", ...], "seen_text": "the letters you can actually read on screen, copied as they look, or empty if there are none", ${withProduct ? `"label_text": "the words on the product's label in the reference picture, copied as they look, or empty if you can't read any", ` : ""}"faults": ["garbled_text" | "product_changed" | "missing_item", ...], "serious": true or false (true only if a problem makes it clearly wrong or unusable: the wrong product, broken hands or bodies, impossible motion, something important missing or vanishing; false for small issues), "fix": "one instruction for an image editor that fixes the problems, e.g. Make the shadow of the bottle fall to the right, like the others", "prompt": "a complete improved prompt (60 to 110 words) that keeps the user's idea and states the camera position and angle, what is in the foreground and background, where each person or object is and which way it faces, where the light comes from${kind === "video" ? ", and the one main action" : ""}, so the problems don't happen again"}
If nothing is wrong, return an empty problems list.`;
}

/**
 * The check for a picture of the person's own product, next to the photo they
 * uploaded. The general check asks for "up to 4 problems", and a live test
 * (30 Dec 2026) showed it fills that list on good product pictures: 4 out of 4
 * checks invented a cropped jar or a changed label. This one writes down what
 * it sees in both pictures first, then reports only faults from a short list.
 */
export function productCheckInstructions(userPrompt: string): string {
  return `You check product pictures for an online shop. The first picture is the RESULT, made by AI. The second picture is the seller's own PHOTO of the product. The seller asked for:
"""${userPrompt.slice(0, 1500)}"""

Most results are good. Your job is to catch the few that can't be used, not to find something to say. First write down what you see, then decide.

Step 1, facts:
- "scene": look only at the RESULT. What the product rests on or is held by, and what is around it, in one short sentence.
- "result_parts": look only at the RESULT. Every separate part of the product you can point at, each with where it is in the picture (for example "bottle, centre"). List only what is really visible there, never what you expect from the PHOTO.
- "photo_parts": now look only at the PHOTO. Every separate part of the product, each with where it is. Not the background.
- "label_text": all the words on the product in the PHOTO. "seen_text": all the words you can read in the RESULT, wherever they are.
- "cut_by_frame": parts of the product that the outer edge of the RESULT cuts through, so they are not fully inside it. Empty when there is space all around the product.

Step 2, "problems": only these count, and only when the facts show them:
- a part in photo_parts that is not in result_parts, or a second copy of a part ("product_changed")
- the product clearly has a different shape, main colour or label design, or its words are different or misspelled ("product_changed", or "garbled_text" for scrambled letters)
- a part of the product is listed in cut_by_frame
- a main thing the seller named is plainly absent from "scene" ("missing_item"). Close enough counts as there.
- something impossible or broken: the product floats when it should rest, a hand has the wrong number of fingers
- words, logos or black bars that are not on the product and were not asked for

Never report these: where a loose part such as a lid lies, or that it is off, if the PHOTO shows it off too; the camera angle, height or distance; the product being centred or off centre; light, focus, softness or texture; a different background from the PHOTO; anything you are not sure of. Do not write a sentence to say that something is right.

Reply with JSON only, in this order:
{"scene": "", "result_parts": [], "photo_parts": [], "label_text": "", "seen_text": "", "cut_by_frame": [], "problems": ["short plain sentence", ...], "faults": ["product_changed" | "garbled_text" | "missing_item", ...], "serious": true or false, "fix": "one instruction for an image editor that fixes the problems, or empty"}
Leave "problems" and "faults" empty when the result is good.`;
}

const GARBLED = /garbl|gibberish|misspel|scrambled|nonsense (letters|words|text)|unreadable (text|letters|words)|illegible/i;

export function parseAnalysis(raw: string): Analysis | null {
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start === -1 || end <= start) return null;
  try {
    const j = JSON.parse(raw.slice(start, end + 1)) as Record<string, unknown>;
    const problems = Array.isArray(j.problems)
      ? j.problems.filter((p): p is string => typeof p === "string" && p.trim() !== "").map((p) => p.trim().slice(0, 200)).slice(0, 4)
      : [];
    const fix = typeof j.fix === "string" ? j.fix.trim().slice(0, 400) : "";
    const prompt = typeof j.prompt === "string" ? j.prompt.trim().slice(0, 1500) : "";
    // A clean result: the checker answered and found nothing. (Real test, 1 Dec 2026: a clean video came back with no
    // improved prompt and was treated as a failed check.)
    if (!prompt && problems.length === 0) return Array.isArray(j.problems) ? { problems: [], fix: "", prompt: "", serious: false, faults: [] } : null;
    // Checkers sometimes "see" garbled words where there are no letters at all. Without the letters it read, a
    // garbled-words finding is dropped, so nothing is remade or refunded over text that isn't there.
    const seen = typeof j.seen_text === "string" ? j.seen_text.replace(/[\s"'.,-]+/g, "") : "";
    const noLetters = seen.length < 2;
    const kept = noLetters ? problems.filter((p) => !GARBLED.test(p)) : problems;
    // A clear fault always comes with a problem written out, so the person can see it.
    const faults = kept.length ? cleanFaults(j.faults).filter((f) => !(noLetters && f === "garbled_text")) : [];
    if (!prompt && kept.length === 0) return { problems: [], fix: "", prompt: "", serious: false, faults: [] };
    const droppedAll = kept.length === 0 && problems.length > 0;
    const seenRaw = typeof j.seen_text === "string" ? j.seen_text.trim().slice(0, 300) : "";
    const label = typeof j.label_text === "string" ? j.label_text.trim().slice(0, 300) : "";
    return { problems: kept, fix: droppedAll ? "" : fix, prompt, serious: kept.length > 0 && (j.serious === true || faults.length > 0), faults, seen: seenRaw || undefined, ...(label ? { label } : {}) };
  } catch {
    return null;
  }
}
