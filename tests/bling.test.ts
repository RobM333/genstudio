import assert from "node:assert/strict";
import { blingCues, brightSpots, flashAt, flashTimes, GLINT_SECONDS, glintAt, glintsFrom, glintTimes, moodFor, pushAt, steadySpots, sweepTimes, wordPop, type Mood } from "../lib/bling";
import { parseSuggested, suggestWithRules, timedLines } from "../lib/finish";

// The light suits the thing.
const suits: [string, Mood][] = [["A perfume bottle by plums", "sparkle"], ["Hand-poured candle in a kitchen", "glow"], ["Red supercar in a tunnel", "energy"], ["A plain notebook", "clean"], ["", "clean"]];
for (const [about, mood] of suits) assert.equal(moodFor(about), mood, about);
assert.equal(parseSuggested('{"lines":["Hi"],"mood":"energy"}')!.mood, "energy");
assert.equal(parseSuggested('{"lines":["Gold rings"],"mood":"rainbow"}')!.mood, "sparkle");
assert.equal(suggestWithRules(undefined, "sneakers").mood, "energy");

// Shiny spots: a small highlight counts, a white wall and a dark picture don't.
const W = 90, H = 160;
const pic = (f: (x: number, y: number) => number) => Array.from({ length: W * H * 4 }, (_, i) => (i % 4 === 3 ? 255 : f((i >> 2) % W, Math.floor((i >> 2) / W))));
assert.deepEqual(brightSpots(pic(() => 250), W, H), []);
assert.deepEqual(brightSpots(pic(() => 20), W, H), []);
const two = brightSpots(pic((x, y) => (Math.hypot(x - 45, y - 80) < 2 || Math.hypot(x - 20, y - 120) < 2 ? 255 : 60)), W, H);
assert.equal(two.length, 2);
assert.ok(Math.abs(two[0].x - 0.5) < 0.04 && Math.abs(two[0].y - 0.5) < 0.04);

// Something that has moved away doesn't get a glint.
assert.deepEqual(steadySpots([{ x: 0.5, y: 0.5 }, { x: 0.2, y: 0.2 }], [{ x: 0.51, y: 0.5 }, { x: 0.3, y: 0.3 }]), [{ x: 0.5, y: 0.5 }]);

// Glints move between spots and always finish before the video does.
for (const s of [1, 5, 6, 30, 180]) {
  const times = glintTimes(s);
  assert.ok(times.length <= 22 && times.every((t) => t + 0.6 <= s));
  assert.ok(sweepTimes("sparkle", s).every((t) => t + 1 <= s));
}
const gl = glintsFrom([{ t: 1, spots: [{ x: 0.5, y: 0.5, score: 9 }, { x: 0.2, y: 0.7, score: 5 }] }, { t: 3, spots: [{ x: 0.5, y: 0.5, score: 9 }, { x: 0.2, y: 0.7, score: 5 }] }, { t: 5, spots: [] }]);
assert.equal(gl.length, 4);
assert.notEqual(gl[0].x, gl[2].x);
assert.equal(glintAt(gl[0], 1), 0);
assert.ok(glintAt(gl[0], 1 + GLINT_SECONDS / 2) > 0.99);

// Flashes: never on the first frame, at most three in any second (the safe limit for flashing).
const lines = timedLines(["One two", "Three", "Four"], 6);
for (const s of [1, 5, 60]) {
  const f = flashTimes("energy", timedLines(["a", "b", "c"], s), s);
  for (const t of f) assert.ok(t > 0.3 && f.filter((x) => x >= t && x < t + 1).length <= 3);
}
assert.equal(flashAt(0, flashTimes("energy", [], 6)), 0);
assert.deepEqual(flashTimes("glow", lines, 6), []);
assert.equal(pushAt(3, 6, [], false), 1);
assert.ok(pushAt(6, 6, [5.9], true) < 1.21 && pushAt(0, 6, [], true) >= 1);

// Words: the first line is there on the cover; later ones pop in one after another and settle.
assert.equal(wordPop(lines[0], 1, 0).show, 1);
assert.equal(wordPop(lines[1], 0, 2).show, 0);
assert.ok(wordPop(lines[1], 0, 2.1).show > wordPop(lines[1], 1, 2.1).show);
assert.deepEqual(wordPop(lines[1], 0, 3.5), { show: 1, scale: 1 });
assert.deepEqual(wordPop(lines[0], 0, 1.5), { show: 1, scale: 1 });

// Sounds: at most one in the video and one at the ending, however long it is.
for (const mood of ["sparkle", "glow", "energy", "clean", "none"] as Mood[])
  for (const s of [6, 180]) {
    const cues = blingCues(mood, gl, sweepTimes(mood, s), flashTimes(mood, lines, s), s, 5);
    assert.ok(cues.filter((c) => c.at < s).length <= 1 && cues.filter((c) => c.at > s).length === 1, mood);
    assert.equal(blingCues(mood, gl, [], [], s, 0).filter((c) => c.at > s).length, 0);
  }
console.log("bling tests passed");
