import assert from "node:assert/strict";
import { checkSound, frozenShots, lengthFits, shapeFits } from "../components/scriptCheck";

// Shapes: Kling's 1904x1088 and a 1280x704 still pass in a wide film; a tall stock video doesn't.
assert.ok(shapeFits({ width: 1904, height: 1088 }, "16:9"));
assert.ok(shapeFits({ width: 1280, height: 704 }, "16:9"));
assert.ok(!shapeFits({ width: 720, height: 1280 }, "16:9"));
assert.ok(shapeFits({ width: 0, height: 0 }, "16:9")); // unknown never blocks

assert.ok(lengthFits(2.71, 2.69));
assert.ok(!lengthFits(10.3, 2.69));

// Sound, in half-second windows: three lines of two seconds each.
const starts = [0, 2, 4];
const lengths = [2, 2, 2];
const even = Array(12).fill(0.05);
assert.deepEqual(checkSound(even, starts, lengths, [true, true, true]), []);
const loudEnd = [...Array(8).fill(0.05), ...Array(4).fill(0.4)];
assert.deepEqual(checkSound(loudEnd, starts, lengths, [true, true, true]), [{ kind: "loud", line: 2 }]);
const silentMiddle = [...Array(4).fill(0.05), ...Array(4).fill(0), ...Array(4).fill(0.05)];
assert.deepEqual(checkSound(silentMiddle, starts, lengths, [true, true, true]), [{ kind: "silent", line: 1 }]);
// A clip that keeps its own (quiet) sound isn't expected to have a voice.
assert.deepEqual(checkSound(silentMiddle, starts, lengths, [true, false, true]), []);
// The real test video's levels (per half second, roughly) pass.
const real = [0.045, 0.043, 0.054, 0.039, 0.034, 0.062, 0.047, 0.046, 0.042, 0.065, 0.044, 0.043, 0.039, 0.053];
assert.deepEqual(checkSound(real, [0, 2.3, 5], [2.3, 2.7, 2], [true, true, true]), []);

// Freezes: the same frame across shots from different clips.
const a = Array(144).fill(100);
const b = Array(144).fill(180);
assert.deepEqual(frozenShots([a, b, b], () => false), [2]);
assert.deepEqual(frozenShots([a, b, b], (i) => i === 2), []); // the same clip used twice is fine
assert.deepEqual(frozenShots([a, b, a], () => false), []);

console.log("scriptcheck tests passed");
