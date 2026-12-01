import assert from "node:assert/strict";
import { chooseFit, needsLook, clipPostText, clipsCost, findCost, fitToLength, momentCount, parsePicks, picksWithRules, segmentsFrom, timeLabel, transcriptForWriter, wordsFrom } from "../lib/clips";

// Words from the transcriber, in either shape it sends.
const words = wordsFrom([
  { text: "Hello", timestamp: [0, 0.4] },
  { text: "there.", timestamp: [0.5, 0.9] },
  { text: "Next", start: 3, end: 3.3 },
  { text: "bit", timestamp: [3.4, null] },
]);
assert.equal(words.length, 4);
assert.ok(words[3].end > words[3].start);
const two = segmentsFrom(words);
assert.equal(two.length, 2); // a sentence end, then a long pause
assert.equal(two[0].text, "Hello there.");

// A fake 20-minute talk: one sentence every 5 seconds.
const lines = ["So we started the company in a garage.", "Here's the biggest mistake I made in year one.", "Nobody tells you how lonely it gets.", "Honestly, the money was the easy part.", "And that changed everything for us."];
const segs = Array.from({ length: 240 }, (_, i) => ({ start: i * 5, end: i * 5 + 4.6, text: lines[i % lines.length] }));
assert.ok(transcriptForWriter(segs).startsWith("#0 [0:00] So we"));
assert.equal(momentCount(20 * 60), 4);
assert.equal(momentCount(90), 3);
assert.equal(momentCount(90 * 60), 10);

// The writer's picks are fitted to whole pieces of the asked length, and overlaps are dropped.
const reply = `Sure! {"clips":[{"first":11,"last":19,"title":"The biggest mistake","why":"Strong hook.","caption":"What I'd do differently.","hashtags":["#startup","founder life"],"score":9},{"first":15,"last":22,"title":"Overlap","score":7},{"first":100,"last":101,"title":"Too short, grown","score":6},{"first":999,"last":1000}]}`;
const picks = parsePicks(reply, segs, "medium")!;
assert.equal(picks.length, 2);
assert.equal(picks[0].title, "The biggest mistake");
assert.deepEqual(picks[0].hashtags, ["startup", "founderlife"]);
for (const p of picks) {
  const d = p.end - p.start;
  assert.ok(d >= 27 && d <= 66, `length ${d}`);
}
assert.equal(parsePicks("no json here", segs, "short"), null);
assert.deepEqual(fitToLength(segs, 0, 50, "short")?.[0], 0); // too long: trimmed from the end
assert.ok(fitToLength(segs, 0, 50, "short")![1] <= 6);

// Without the writer, rules still pick non-overlapping moments that open well.
const rules = picksWithRules(segs, "short", 4);
assert.equal(rules.length, 4);
for (let i = 1; i < rules.length; i++) assert.ok(rules[i].start >= rules[i - 1].end);
assert.ok(rules.every((m) => !/^(So|And)\b/.test(m.text)));

// Prices are a range; captions cost more than none.
const [lo, hi] = findCost(20 * 60);
assert.ok(lo > 0.3 && hi > lo);
const withCaps = clipsCost(picks, true);
const noCaps = clipsCost(picks, false);
assert.ok(withCaps[0] > noCaps[0] && withCaps[1] > withCaps[0]);
assert.ok(withCaps[1] < 1); // two 45-second clips stay well under a dollar

assert.equal(timeLabel(65), "1:05");
assert.equal(timeLabel(3725), "1:02:05");
assert.equal(clipPostText({ title: "Hook", caption: "Words.", hashtags: ["a", "b"] }), "Hook\n\nWords.\n\n#a #b");
// Auto fit: two people side by side in a wide video can't fit a tall crop, so the whole picture is used.
const twoPeople = { x0: 0.05, y0: 0.2, x1: 0.95, y1: 0.9 };
const onePerson = { x0: 0.4, y0: 0.1, x1: 0.6, y1: 0.95 };
assert.equal(chooseFit(1920, 1080, "tall", [twoPeople]), "whole");
assert.equal(chooseFit(1920, 1080, "tall", [onePerson]), "fill");
assert.equal(chooseFit(1920, 1080, "tall", [onePerson, twoPeople]), "whole"); // one bad frame decides for the batch
assert.equal(chooseFit(1920, 1080, "tall", [null]), "whole"); // no look: never risk cutting people off
assert.equal(chooseFit(1920, 1080, "square", [{ x0: 0.25, y0: 0.1, x1: 0.75, y1: 0.9 }]), "fill");
assert.equal(chooseFit(1920, 1080, "wide", [twoPeople]), "fill"); // same shape: nothing is cut
assert.equal(needsLook("auto", "wide", 1920, 1080), false);
assert.equal(needsLook("auto", "tall", 1920, 1080), true);
assert.equal(needsLook("whole", "tall", 1920, 1080), false);
assert.equal(needsLook("auto", "original", 1920, 1080), false);
// Keeping the shape skips the resize, so it costs less.
assert.ok(clipsCost(picks, true, { resize: false })[0] < clipsCost(picks, true)[0]);
assert.ok(clipsCost(picks, true, { look: true })[0] > clipsCost(picks, true)[0]);
console.log("clips tests passed");
