import assert from "node:assert/strict";
import { blockShow, cleanEnding, EMPTY_ENDING, endingHasWords, endingLayout, endingSeconds, finishOpenTo, lineShow, parseSuggested, shownWebsite, spokenCost, spokenFrom, suggestWithRules, timedLines, voicedLines, type Ending } from "../lib/finish";
import { formatCreditRange } from "../lib/pricing";

// Only the owner until it's switched on for everyone.
assert.equal(finishOpenTo({}, false), false);
assert.equal(finishOpenTo({}, true), true);
assert.equal(finishOpenTo({ WORDS_AND_ENDING: "on" }, false), true);

const e: Ending = { ...EMPTY_ENDING, name: "Odd Plum", does: "Small-batch perfume", offer: "20% off your first bottle", small: "This week only", website: "https://www.oddplum.com/sale/" };

// Websites lose the https and keep their page; nonsense isn't shown.
assert.equal(shownWebsite(e.website), "oddplum.com/sale");
assert.equal(shownWebsite("toastyfly.com/founding?x=1"), "toastyfly.com/founding");
assert.equal(shownWebsite("my shop"), "");

// Lines: one after another, never overlapping, up on the very first frame and gone by the end.
const ls = timedLines(["One", "", "Three"], 6);
assert.deepEqual(ls, [{ text: "One", start: 0, end: 4 }, { text: "Three", start: 4, end: 6 }]);
assert.equal(lineShow(ls[0], 0), 1);
assert.equal(lineShow(ls[0], 4), 0);
assert.equal(timedLines(["One", "", ""], 60)[0].end, 5);
assert.deepEqual(timedLines(["", " ", ""], 6), []);

// Voice-over: each line appears as it is said, voices never overlap, and a long last line holds the ending's voice back.
for (const [said, secs] of [[[1, 1, 1], 6], [[2.5, 2.5, 2.5], 5], [[0, 3, 0], 6], [[4, 4, 4], 4.6]] as [number[], number][]) {
  const v = voicedLines(["One", "Two", "Three"], said, secs);
  const on = v.voices.filter((x) => x !== null);
  for (let i = 1; i < on.length; i++) assert.ok(on[i].at >= on[i - 1].at + on[i - 1].seconds + 0.2);
  const last = on.at(-1)!;
  assert.ok(secs + v.wait >= last.at + last.seconds + 0.2);
  for (const l of v.lines) assert.ok(l.end > l.start && l.end <= secs);
}
assert.deepEqual(voicedLines(["One", "Two", "Three"], [1, 1, 1], 6).lines, timedLines(["One", "Two", "Three"], 6));

// The ending: 4 to 8 seconds to read, longer only for the voice.
assert.equal(endingSeconds({ ...EMPTY_ENDING, name: "Hi" }), 4);
assert.ok(endingSeconds(e) > 4 && endingSeconds(e) <= 8);
assert.ok(endingSeconds(e, 9) >= 10);
assert.equal(endingHasWords(EMPTY_ENDING, false), false);
assert.equal(endingHasWords(EMPTY_ENDING, true), true);

// Everything fits in every shape, in order and without touching, even with the longest words.
const measure = (t: string, size: number) => t.length * size * 0.55;
const long: Ending = { ...e, name: "N".repeat(40), does: "Everything you could ever want for your garden shed", offer: "Buy one and get the second one for half price", small: "Until Sunday night or while we have any of them", website: "averyveryverylongshopname.com/collections/summer" };
for (const out of [{ w: 1080, h: 1920 }, { w: 1920, h: 1080 }, { w: 1080, h: 1080 }, { w: 720, h: 1280 }])
  for (const words of [e, long])
    for (const logo of [null, 1, 6, 0.3]) {
      const blocks = endingLayout(out, words, logo, measure);
      assert.ok(blocks[0].y >= out.h * 0.1 && blocks.at(-1)!.y + blocks.at(-1)!.h <= out.h * 0.9);
      for (let i = 1; i < blocks.length; i++) assert.ok(blocks[i].y >= blocks[i - 1].y + blocks[i - 1].h);
      for (const b of blocks) for (const l of b.lines) assert.ok(measure(l, b.size) <= out.w * 0.85, `${b.kind} too wide`);
      assert.equal(blocks.some((b) => b.kind === "name"), !logo);
    }
assert.equal(blockShow(0, 0), 0);
assert.equal(blockShow(5, 2), 1);

// Saved endings are cleaned, whatever is in storage.
assert.deepEqual(cleanEnding(null), EMPTY_ENDING);
assert.equal(cleanEnding({ color: "red", name: "x".repeat(99) }).name.length, 40);

// Suggested words: cut nothing in half, drop what doesn't fit, and never pass on hashtags.
assert.deepEqual(parseSuggested('ok {"lines":["Smells like a good idea #ad","' + "x".repeat(60) + '"],"does":"Perfume"}'), { lines: ["Smells like a good idea ad", "", ""], does: "Perfume", mood: "clean" });
assert.equal(parseSuggested("nope"), null);
assert.equal(suggestWithRules({ name: "Odd Plum" }).lines[1], "This is Odd Plum");

assert.equal(spokenFrom(e), "20% off your first bottle. Go to oddplum.com!");
assert.equal(formatCreditRange(spokenCost([spokenFrom(e)])), "under 1 credit");
console.log("words and ending tests passed");
