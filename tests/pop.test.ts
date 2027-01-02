import assert from "node:assert/strict";
import { ALL_ON, captionGroups, cleanHook, cropFor, editPhrase, faceFits, hookScale, layoutFor, outputSize, parsePlan, phrasesFrom, planWithRules, popCost, popOpenTo, soundCues, spokenIndex, tidyZooms, zoomAt, type Zoom } from "../lib/pop";
import { formatCreditRange } from "../lib/pricing";

// Only the owner until it's switched on for everyone.
assert.equal(popOpenTo({}, false), false);
assert.equal(popOpenTo({}, true), true);
assert.equal(popOpenTo({ MAKE_IT_POP: " On " }, false), true);

// Words become short spoken lines: sentence ends, commas, breaths.
const say = (text: string, from = 0, each = 0.4) => text.split(" ").map((t, i) => ({ text: t, start: from + i * each, end: from + i * each + 0.3 }));
const words = [...say("You bring the photo. I'll bring the drama."), ...say("One photo. Every app.", 5)];
const lines = phrasesFrom(words);
assert.deepEqual(lines.map((l) => l.text), ["You bring the photo.", "I'll bring the drama.", "One photo.", "Every app."]);
assert.equal(phrasesFrom(say(Array(25).fill("word").join(" "))).length, 3); // never longer than 10 words

// Fixing a word keeps the timing; adding a word shares the time out inside the same line.
const fixed = editPhrase(lines[0], "You bring the photos.");
assert.equal(fixed.words[3].start, lines[0].words[3].start);
const more = editPhrase(lines[0], "You only bring the photo.");
assert.equal(more.words.length, 5);
assert.equal(more.words[0].start, lines[0].start);
assert.ok(Math.abs(more.words[4].end - lines[0].end) < 1e-9);
assert.deepEqual(editPhrase(lines[0], "  ").words, []);

// Captions fit the width, never overlap, and a long pause clears the screen.
const groups = captionGroups(lines, 3, 100, (t) => t.length * 10);
for (const g of groups) assert.ok(g.words.length === 1 || g.words.reduce((n, w) => n + w.text.length * 10, 0) <= 100);
for (let i = 1; i < groups.length; i++) assert.ok(groups[i].start >= groups[i - 1].end - 0.001, `caption ${i} overlaps`);
assert.equal(groups.flatMap((g) => g.words).length, words.length);
assert.ok(!groups.some((g) => g.start <= 4.5 && g.end > 4.5));
assert.equal(spokenIndex(groups[0], groups[0].words[0].start), 0);
assert.equal(captionGroups([editPhrase(lines[0], "")], 3, 100, () => 1).length, 0);

// Zooms: none outside them, held inside, and a calm feel is gentler.
const zooms: Zoom[] = [{ start: 2, end: 4, strength: 3 }];
assert.equal(zoomAt(1, zooms, "punchy"), 1);
assert.equal(zoomAt(5, zooms, "punchy"), 1);
assert.ok(zoomAt(3, zooms, "punchy") > 1.25);
assert.ok(zoomAt(3, zooms, "clean") < zoomAt(3, zooms, "punchy"));
const tidy = tidyZooms([{ start: 0, end: 2, strength: 1 }, { start: 1.5, end: 3, strength: 2 }, { start: 5, end: 30, strength: 3 }, { start: 29.8, end: 40, strength: 3 }], 30);
assert.deepEqual(tidy.map((z) => [z.start, z.end]), [[0.6, 2], [5, 9.5]]);

assert.equal(hookScale(3), 0);
assert.equal(hookScale(1), 1);

// Sounds follow the switches and the feel.
assert.ok(soundCues(zooms, ALL_ON, "punchy").length >= 2);
assert.equal(soundCues(zooms, ALL_ON, "clean").length, 0);
assert.equal(soundCues(zooms, { ...ALL_ON, sounds: false }, "punchy").length, 0);
assert.equal(soundCues(zooms, { ...ALL_ON, hook: false, zooms: false }, "punchy").length, 0);

// Shapes: even sizes, nothing blown up, the crop follows the face and stays inside the picture.
assert.deepEqual(outputSize(1920, 1080, "tall"), { w: 1080, h: 1920 });
assert.deepEqual(outputSize(3840, 2160, "original"), { w: 1920, h: 1080 });
assert.deepEqual(outputSize(607, 1081, "original"), { w: 608, h: 1082 });
const tall = { w: 1080, h: 1920 };
const right = { x0: 0.8, y0: 0.2, x1: 1, y1: 0.6 };
const c = cropFor(1920, 1080, tall, right);
assert.ok(c.x + c.w <= 1920.001 && c.x > 1200);
assert.equal(faceFits(1920, 1080, tall, right), true);
assert.equal(faceFits(1920, 1080, tall, { x0: 0.1, y0: 0.2, x1: 0.9, y1: 0.6 }), false); // two people apart

// The opening line and captions stay off the face wherever it is, and off each other.
for (const [y0, y1] of [[0.04, 0.3], [0.1, 0.45], [0.3, 0.55], [0.4, 0.7]]) {
  const l = layoutFor(1080, 1920, tall, { x0: 0.3, y0, x1: 0.7, y1 });
  assert.ok(l.captionY > y1 && l.captionY <= 0.8, `caption at ${l.captionY} for face ${y0}-${y1}`);
  assert.ok(l.hookY + 0.05 <= y0 || l.hookY - 0.05 >= y1, `hook at ${l.hookY} on face ${y0}-${y1}`);
  assert.ok(Math.abs(l.hookY - l.captionY) >= 0.095, `hook ${l.hookY} on caption ${l.captionY}`);
}

// The writer's plan: only real lines, tidy words; nonsense falls back to rules.
const plan = parsePlan('ok {"hook":"\\"Boring photo? 😀 #ad\\"","zooms":[{"line":1,"strength":9},{"line":3,"strength":3},{"line":99}],"music":"funk"}', lines, 8, "punchy")!;
assert.equal(plan.hook, "Boring photo? ad");
assert.equal(plan.zooms.length, 2);
assert.equal(plan.zooms[0].strength, 2);
assert.equal(parsePlan("sorry", lines, 8, "punchy"), null);
assert.equal(parsePlan('{"hook":""}', lines, 8, "punchy"), null);
const rules = planWithRules(lines, 8, "clean");
assert.ok(rules.hook && rules.zooms.length >= 1 && rules.music);
assert.ok(cleanHook("a ".repeat(100)).length <= 60);

const [low, high] = popCost(30);
assert.ok(low > 0.03 && high < 0.08, `${low}-${high}`);
assert.match(formatCreditRange(popCost(30)), /credits/);
console.log("pop tests passed", formatCreditRange(popCost(30)), formatCreditRange(popCost(60)), formatCreditRange(popCost(180)));
