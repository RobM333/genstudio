import assert from "node:assert/strict";
import { cleanHex, hexToHsv, hsvToHex, placeColour, QUICK_COLOURS } from "../lib/colorpick";

assert.equal(cleanHex("#ABC"), "#aabbcc");
assert.equal(cleanHex(" f5a623 "), "#f5a623");
assert.equal(cleanHex("#12345"), "");
assert.equal(cleanHex("gold"), "");

for (const c of [...QUICK_COLOURS, "#f5a623", "#8b3dff", "#000000", "#7f7f7f"]) assert.equal(hsvToHex(hexToHsv(c)), c, c);
assert.equal(hsvToHex({ h: 0, s: 1, v: 1 }), "#ff0000");
assert.equal(hsvToHex({ h: 360, s: 1, v: 1 }), "#ff0000");

assert.deepEqual(placeColour([], "#F5A623"), ["#f5a623"]);
assert.deepEqual(placeColour(["#f5a623"], "#f5a623"), ["#f5a623"]);
assert.deepEqual(placeColour(["#a", "#b", "#c"].map((x) => x + "00000"), "#123456"), ["#a00000", "#b00000", "#c00000"]);
assert.deepEqual(placeColour(["#111111", "#222222"], "#333333", 1), ["#111111", "#333333"]);
assert.deepEqual(placeColour(["#111111"], "nope"), ["#111111"]);
console.log("colour picker tests passed");
