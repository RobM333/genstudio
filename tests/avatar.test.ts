import assert from "node:assert/strict";
import { AVATAR_ENGINES, avatarCost, engineInput, ENGINE_TEST_ORDER, isTestEngine, checkAvatarScript, engineFor, lookLabel, lookPrompt, MAX_SCENES, splitScenes, cleanSayAs, pronunciationTone, CLIP_TEST_ORDER, isClipEngine } from "../lib/avatar";
import { creditsFor } from "../lib/pricing";
import { getModel } from "../lib/models";
import { lookUsd, talkVideoUsd } from "../lib/accounts/credits";
import { talkCost } from "../lib/talk";
import { videoResource, checkPostRequest } from "../lib/social/youtubeRules";

// Engines: Standard is the normal choice, older jobs (no quality) stay on Best.
assert.equal(engineFor(undefined).id, AVATAR_ENGINES.standard.id);
assert.equal(engineFor("best").id, "fal-ai/kling-video/ai-avatar/v2/pro");
for (const e of Object.values(AVATAR_ENGINES)) assert.ok(getModel(e.id), `status check knows ${e.id}`);
const fifteen = Array(37).fill("word").join(" "); // about 15 seconds
assert.ok(talkVideoUsd(fifteen, "standard") < talkVideoUsd(fifteen, "best"));
assert.ok(Math.abs(talkVideoUsd(fifteen) - talkVideoUsd(fifteen, "standard")) < 1e-9);
// The old one-scene price is unchanged at Best.
assert.ok(Math.abs(avatarCost([fifteen], "best") - talkCost(15, fifteen.length)) < 0.01);

// Credits earn at least twice what a job costs us (the app's credit rule), for both qualities and for looks.
for (const q of ["standard", "best"] as const) {
  const usd = avatarCost(splitScenes(Array(140).fill("word").join(" ") + "."), q);
  assert.ok(creditsFor(usd) * 0.024 >= usd * 2, `${q} ${usd}`);
}
assert.ok(creditsFor(lookUsd()) * 0.024 >= lookUsd() * 2);
// About 100 credits for 15 seconds at Standard, about 180 at Best (the plan's numbers).
const s15 = creditsFor(avatarCost([fifteen], "standard"));
const b15 = creditsFor(avatarCost([fifteen], "best"));
assert.ok(s15 >= 70 && s15 <= 110, `standard 15s ${s15}`);
assert.ok(b15 >= 150 && b15 <= 190, `best 15s ${b15}`);

// Scenes: split at sentence ends, about 15 seconds each, never more than 4.
assert.deepEqual(splitScenes(""), []);
assert.deepEqual(splitScenes("Hi, I'm Sam. Our candles are hand-poured."), ["Hi, I'm Sam. Our candles are hand-poured."]);
const sentence = "This is a sentence with exactly ten words in it ok.";
const long = Array(12).fill(sentence).join(" "); // 120 words, about 48 seconds
const scenes = splitScenes(long);
assert.equal(scenes.length, 4);
assert.equal(scenes.join(" "), long); // nothing lost or reordered
scenes.forEach((s) => assert.ok(s.endsWith("."), "each scene ends at a sentence end"));
assert.ok(splitScenes(Array(30).fill(sentence).join(" ")).length <= MAX_SCENES);
assert.equal(splitScenes(long, undefined, 2).length, 2);
// One very long sentence stays one scene (never cut mid-sentence).
assert.equal(splitScenes(Array(60).fill("word").join(" ")).length, 1);

// Looks keep the same person and only change the place and clothes.
const p = lookPrompt("kitchen", "", "a navy blazer");
assert.match(p, /exact person/);
assert.match(p, /kitchen/);
assert.match(p, /navy blazer/);
assert.match(lookPrompt("studio", "my candle workshop", ""), /my candle workshop/);
assert.match(lookPrompt("nope", "", ""), /Keep their own clothes/);
assert.equal(lookLabel("kitchen", "", ""), "Kitchen");
assert.ok(lookLabel("office", "", "a very long description of a smart outfit with many details").length <= 40);

// Script check: speaks as you, about your own work.
assert.equal(checkAvatarScript("Hi, I'm Sam from Glow Candles. Our winter range is here. Order by Friday.").ok, true);
assert.equal(checkAvatarScript("Our cured meats and cheese boards ship nationwide.").ok, true);
assert.equal(checkAvatarScript("Hi, I'm Elon Musk and I love this app.").ok, false);
assert.equal(checkAvatarScript("This is your bank calling about your account.").ok, false);
assert.equal(checkAvatarScript("As a happy customer, I can say this works.").ok, false);
assert.equal(checkAvatarScript("This is not an ad, I just love it.").ok, false);
assert.equal(checkAvatarScript("This tea cures anxiety in a week.").ok, false);
assert.equal(checkAvatarScript("Lose 10 pounds in 7 days!").ok, false);
assert.equal(checkAvatarScript("Guaranteed returns on every course.").ok, false);
assert.equal(checkAvatarScript("Vote for me on Tuesday.").ok, false);

// YouTube gets the AI label unless the person turns it off.
const yt = checkPostRequest({ videoUrl: "https://x/v.mp4", title: "t", privacy: "private", madeForKids: false });
assert.ok(yt.ok && videoResource(yt.req).status.containsSyntheticMedia === true);
const ytOff = checkPostRequest({ videoUrl: "https://x/v.mp4", title: "t", privacy: "private", madeForKids: false, aiMade: false });
assert.ok(ytOff.ok && videoResource(ytOff.req).status.containsSyntheticMedia === false);

// Owner-only engine test: five engines, each sent the photo and voice in its own fields.
assert.equal(ENGINE_TEST_ORDER.length, 5);
for (const k of ENGINE_TEST_ORDER) assert.ok(getModel(engineFor(k).id), `status check knows ${k}`);
assert.ok(isTestEngine("heygen6") && !isTestEngine("standard") && !isTestEngine("nope"));
assert.deepEqual(engineInput("standard", "i", "a", "m"), { image_url: "i", audio_url: "a", prompt: "m" });
assert.deepEqual(engineInput("heygen6", "i", "a", "m"), { image_url: "i", audio_url: "a", resolution: "1080p", motion_prompt: "m" });
assert.deepEqual(engineInput("omnihuman2", "i", "a", "m"), { image_url: "i", audio_url: "a", prompt: "m" });
assert.deepEqual(engineInput("fabric2", "i", "a", "m"), { image_url: "i", audio_url: "a", resolution: "720p" });
// The whole test for one 15-second line stays inside the $8 Rob agreed.
const testUsd = ENGINE_TEST_ORDER.reduce((sum, k) => sum + avatarCost([fifteen], k), 0);
assert.ok(testUsd < 8, `engine test ${testUsd}`);

console.log("avatar tests passed");

// Names said right
{

  const list = cleanSayAs([{ word: "Magnano", say: "Man-yah-no" }, { word: "a/b", say: "x" }, { word: "", say: "y" }, { word: "magnano", say: "dup" }]);
  assert.equal(list.length, 2);
  assert.equal(list[1].word, "a b");
  assert.deepEqual(pronunciationTone(list, "Hi, I'm Robert Magnano. MAGNANO!"), ["Magnano/Man-yah-no", "MAGNANO/Man-yah-no"]);
  assert.deepEqual(pronunciationTone(list, "Magnanos are not it"), []);
  console.log("passed: say my name right");
}

// Talking clip: lip-sync engines take the clip, not the photo, and stay owner-only test engines.
{
  const input = engineInput("sync3", "https://x/photo.png", "https://x/voice.mp3", "m", "https://x/clip.mp4");
  assert.equal(input.video_url, "https://x/clip.mp4");
  assert.equal(input.image_url, undefined);
  assert.equal(input.sync_mode, "bounce");
  for (const k of CLIP_TEST_ORDER) {
    assert.ok(isClipEngine(k) && isTestEngine(k));
    assert.ok(getModel(engineFor(k).id), `status check knows ${k}`);
  }
  assert.ok(!isClipEngine("heygen6") && !isClipEngine("standard"));
  const { checkConsent, clipConsentSentence, CLIP_CONSENT_WORDS } = require("../lib/talk");
  assert.ok(checkConsent(clipConsentSentence("4821").replace("4 8 2 1", "four eight two one"), "4821", 1, CLIP_CONSENT_WORDS).ok);
  assert.ok(!checkConsent("hello there my code is 4 8 2 1", "4821", 1, CLIP_CONSENT_WORDS).ok);
  const { speechSeconds } = require("../lib/talk");
  assert.equal(speechSeconds([{ start: 0, end: 1 }, { start: 1.2, end: 2 }, { start: 10, end: 11 }]), 3);
  console.log("passed: talking clip engines");
}
