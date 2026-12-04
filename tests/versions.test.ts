import assert from "node:assert/strict";
import { adCost, adPlanWithRules, SCENE_SECONDS, maxVoiceWords } from "../lib/adplan";
import { changedAdJob, newAdJob } from "../components/adRunner";
import { estimateCost, FILL_IMAGE_MODEL, PRODUCT_IMAGE_MODEL, formatCost } from "../lib/models";
import { productPrompt } from "../lib/productscenes";
import { creditsFor } from "../lib/pricing";
import { checkPrompt } from "../lib/safety";
import {
  HOOK_ANGLES, hookInstructions, hooksWithRules, otherShapes, parseHooks, pictureVersionsCost, sampleHook, sceneOf, SHAPE_PX,
  versionCount, versionLetter, versionScenes, withHook,
} from "../lib/versions";

const brief = { product: "NORTHWIND cologne, cedar and sea", audience: "men 25-40 who like the outdoors", seconds: 15, tone: "Premium" };
const plan = adPlanWithRules(brief);

// Only 3 or 5; letters run on after earlier versions in the same group
assert.equal(versionCount(5), 5);
assert.equal(versionCount(4), 3);
assert.equal(versionCount("x"), 3);
assert.equal(versionLetter(0), "A");
assert.equal(versionLetter(3), "D");

// The writer is asked for scene 1 only, with a different angle each, and never told to write words on screen
const ins = hookInstructions(brief, plan, 5);
assert.ok(ins.includes("scene 1 only"));
for (const a of HOOK_ANGLES) assert.ok(ins.includes(a));
assert.ok(ins.includes("Nothing written anywhere"));
assert.ok(!/draft/i.test(ins));

// Parsing: needs the full count, drops a repeat of the current line, fits each line, keeps the speaker
const good = JSON.stringify({
  hooks: [
    { visual: "A hiker pauses on a misty ridge and pulls the bottle from his jacket pocket", camera: "close-up, slow push-in", text: "Smell this", voice: "What does the coast smell like?" },
    { visual: "The bottle stands on wet rocks as a wave breaks behind it in slow motion", camera: "wide shot, slow orbit", text: "", voice: "The only cologne you'll need this year." },
    { visual: "A man in a crowded train sniffs his scarf and frowns, then smiles at the bottle", camera: "medium shot, handheld", text: "", voice: "Tired of smelling like everyone else? Try something wilder." },
  ],
});
const parsed = parseHooks(good, plan, 3);
assert.ok(parsed && parsed.length === 3);
assert.ok(parsed!.every((h) => h.speaker === (plan.scenes[0].speaker ?? "voiceover")));
assert.ok(parsed!.every((h) => h.voice.split(/\s+/).length <= maxVoiceWords(SCENE_SECONDS) + 2));
assert.equal(parseHooks(good, plan, 5), null, "too few hooks is unusable");
const repeat = JSON.stringify({ hooks: [{ visual: "A long enough visual of the product on rocks", camera: "", text: "", voice: plan.scenes[0].voice }] });
assert.equal(parseHooks(repeat, plan, 1), null, "the current opening is not a new hook");
assert.equal(parseHooks("not json", plan, 3), null);

// Rules fallback: the right count, all different, all pass the safety check
for (const n of [3, 5]) {
  const h = hooksWithRules(brief, plan, n);
  assert.equal(h.length, n);
  assert.equal(new Set(h.map((x) => x.voice)).size, n);
  for (const x of h) for (const t of [x.visual, x.voice]) assert.ok(checkPrompt(t).ok, t);
}

// A hook version remakes only scene 1: every other scene and the end card are kept
const job = newAdJob(brief, plan, [], true);
const done = {
  ...job,
  clips: job.clips.map((_, i) => ({ status: "done" as const, url: `https://v3.fal.media/files/scene${i}.mp4`, frame: `https://v3.fal.media/files/f${i}.png` })),
  voices: plan.scenes.map((_, i) => `https://v3.fal.media/files/v${i}.mp3`).concat("https://v3.fal.media/files/vcard.mp3"),
  voiceFor: [...plan.scenes.map((s) => `${plan.voice}|${s.voice}`), `${plan.voice}|${plan.endCard.voice}`],
  musicUrl: "https://v3.fal.media/files/m.mp3",
  musicFor: plan.music,
  cardPicture: "https://v3.fal.media/files/card.png",
  cardImage: "data:image/png;base64,xx",
  cardClip: "https://v3.fal.media/files/card.mp4",
};
const hook = hooksWithRules(brief, plan, 3)[1];
const c = changedAdJob(done as never, withHook(plan, hook));
assert.equal(c.scenes, 1);
assert.equal(c.card, false);
assert.equal(c.music, false);
assert.ok(c.job.clips[0].status === "waiting" && !c.job.clips[0].url);
assert.ok(c.job.clips.slice(1).every((x, i) => x.url === `https://v3.fal.media/files/scene${i + 1}.mp4`));
assert.equal(c.voiceChars, hook.voice.length);
// Only the first scene's line is new
assert.deepEqual(withHook(plan, hook).scenes.slice(1), plan.scenes.slice(1));
assert.equal(sampleHook(plan).speaker, plan.scenes[0].speaker);

// A hook costs well under a whole new ad
const full = adCost(plan, true, true);
assert.ok(c.sceneUsd < full / 2);

// Picture versions: never the scene it's already in, nor scenes already used, and a person gets no object-only scenes
const marble = productPrompt("product", "on a white marble kitchen counter in a bright modern kitchen, soft morning window light, a few fresh ingredients softly out of focus");
assert.equal(sceneOf(marble)?.id, "marble");
const three = versionScenes("product", marble, 3);
assert.equal(three.length, 3);
assert.ok(!three.some((s) => s.id === "marble"));
const next = versionScenes("product", marble, 3, three.map((s) => s.id));
assert.ok(!next.some((s) => three.some((t) => t.id === s.id)));
assert.ok(versionScenes("person", marble, 5).every((s) => !s.productOnly));

// Shapes: the other two, at the apps' sizes
assert.deepEqual(otherShapes("1:1"), ["9:16", "16:9"]);
assert.deepEqual(otherShapes("9:16"), ["1:1", "16:9"]);
assert.deepEqual(SHAPE_PX["9:16"], { w: 1080, h: 1920, label: "Tall 9:16" });

// Prices: always a range; our cost stays at most about half the credit value (credits come from the top of the range)
const pic = estimateCost(PRODUCT_IMAGE_MODEL) + 0.01;
const fill = estimateCost(FILL_IMAGE_MODEL);
assert.ok(Math.abs(fill - 0.04) < 0.005);
assert.ok(Math.abs(pictureVersionsCost(pic, fill, 3, false) - 3 * pic) < 1e-9);
assert.ok(Math.abs(pictureVersionsCost(pic, fill, 5, true) - 5 * (pic + 2 * fill)) < 1e-9);
assert.match(formatCost(pictureVersionsCost(pic, fill, 5, true)), /^\$\d+\.\d\d–\$\d+\.\d\d$/);
const usd = pictureVersionsCost(pic, fill, 5, true);
assert.ok(usd / creditsFor(usd) <= 0.019 / 2 + 0.001);

console.log("versions tests passed");
