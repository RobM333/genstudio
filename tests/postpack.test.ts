import assert from "node:assert/strict";
import { centreCrop, chooseMethod, cleanBox, cropAround, fillDir, packCost, packFiles, parseLook, PLACES, postText, VIDEO_FILL_READY, videoExpand } from "../lib/postpack";
import { hasBars } from "../components/postPackRunner";

// Ten places, but places with the same size share one file.
const all = PLACES.map((p) => p.id);
assert.equal(all.length, 10);
const pics = packFiles(all, "image");
assert.equal(pics.length, 5); // 9:16, 4:5, 16:9, 1:1, 2:3
assert.deepEqual(pics.find((f) => f.w === 1080 && f.h === 1920)?.places, ["tiktok", "reels", "story", "shorts"]);
// A 90-second video: Stories take 60s, so the tall ones split by length.
const vids = packFiles(all, "video", 90);
assert.ok(vids.some((f) => f.h === 1920 && f.seconds === 60 && f.places.includes("story")));
assert.ok(vids.some((f) => f.h === 1920 && f.seconds === 90 && f.places.includes("tiktok")));

// Boxes from the checker in other scales come back to 0-1.
assert.deepEqual(cleanBox([100, 200, 600, 800]), { x0: 0.1, y0: 0.2, x1: 0.6, y1: 0.8 });
assert.deepEqual(cleanBox([10, 20, 60, 80]), { x0: 0.1, y0: 0.2, x1: 0.6, y1: 0.8 });
assert.deepEqual(cleanBox("nonsense"), { x0: 0.2, y0: 0.15, x1: 0.8, y1: 0.85 });

// A wide picture with a person on the left: a tall crop follows them, not the middle.
const left = { x0: 0.1, y0: 0.1, x1: 0.3, y1: 0.9 };
const c = cropAround(1920, 1080, 1080, 1920, left)!;
assert.ok(c && c.sx < 200);
assert.ok(centreCrop(1920, 1080, 1080, 1920).sx > 600);
// A wide group shot doesn't fit any tall crop.
assert.equal(cropAround(1920, 1080, 1080, 1920, { x0: 0.05, y0: 0.2, x1: 0.95, y1: 0.8 }), null);

// Methods: same shape is a crop; a cut-off subject gets AI fill if allowed; videos over 15s can't be filled.
assert.equal(chooseMethod("image", 1080, 1920, { w: 1080, h: 1920 }, left, true).method, "crop");
const wide = { x0: 0.05, y0: 0.2, x1: 0.95, y1: 0.8 };
assert.equal(chooseMethod("image", 1920, 1080, { w: 1080, h: 1920 }, wide, true).method, "fill");
assert.equal(chooseMethod("image", 1920, 1080, { w: 1080, h: 1920 }, wide, false).warn !== undefined, true);
// (AI fill for videos is off for now, so a video that a crop would cut is cropped with a warning.)
assert.equal(chooseMethod("video", 1920, 1080, { w: 1080, h: 1920 }, wide, true, 10).method, VIDEO_FILL_READY ? "fill" : "crop");
assert.equal(chooseMethod("video", 1920, 1080, { w: 1080, h: 1920 }, wide, true, 40).method, "crop");
// Video crops are from the middle, so an off-centre subject needs a fill.
assert.equal(chooseMethod("video", 1920, 1080, { w: 1080, h: 1920 }, left, true, 8).method, VIDEO_FILL_READY ? "fill" : "crop");

// Video fill: one fill per direction, sized for the most extreme shape (at most 100% per side).
assert.deepEqual(videoExpand(1920, 1080, [{ w: 1080, h: 1920 }, { w: 1080, h: 1350 }]), { dir: "tall", ratio: 1 });
assert.deepEqual(videoExpand(1920, 1080, [{ w: 1080, h: 1350 }]), { dir: "tall", ratio: 0.61 });
assert.deepEqual(videoExpand(1080, 1920, [{ w: 1920, h: 1080 }]), { dir: "wide", ratio: 1 });
assert.equal(videoExpand(1920, 1080, [{ w: 1920, h: 1080 }]), null);
assert.equal(fillDir(1920, 1080, 1080, 1080), "tall");

// Prices: pictures are cents at most; a 10s video's high end includes the AI fill.
const [lo, hi] = packCost("image", 1920, 1080, pics, { allowFill: true, captions: false });
assert.ok(lo <= 0.02 && hi > lo && hi < 0.25);
const v10 = packFiles(all, "video", 10);
const [vlo, vhi] = packCost("video", 1920, 1080, v10, { allowFill: true, captions: false, videoSeconds: 10 });
assert.ok(vlo < 0.2, `low ${vlo}`);
if (VIDEO_FILL_READY) assert.ok(vhi > 0.8 && vhi < 1.2, `high ${vhi}`); // one tall fill serves 9:16, 4:5, 1:1 and 2:3
else assert.ok(vhi >= vlo * 1.25 - 1e-9 && vhi < vlo * 2, `range ${vlo}-${vhi}`); // always a range, never one figure
const [nflo, noFill] = packCost("video", 1920, 1080, v10, { allowFill: false, captions: false, videoSeconds: 10 });
assert.equal(nflo, vlo);
assert.ok(noFill > nflo);

// The quick look's answer.
const look = parseLook('Here: {"box":[0.2,0.1,0.8,0.9],"hook":"Fresh bread daily","caption":"Our sourdough is out of the oven.","hashtags":["#bakery","sourdough","x"],"title":"Fresh sourdough"}');
assert.ok(look && look.words);
assert.deepEqual(look!.words!.hashtags, ["bakery", "sourdough"]);
assert.equal(parseLook("no json"), null);
assert.match(postText("tiktok", look!.words), /Fresh bread daily\n\n#bakery #sourdough/);
assert.equal(postText("story", look!.words), "Fresh bread daily");
const longX = postText("x", { ...look!.words!, caption: "a".repeat(400) });
assert.ok(longX.length <= 280);

// Bars: a bright middle with a black left column.
const sign = Array.from({ length: 144 }, (_, i) => (i % 16 === 0 ? 0 : 120));
assert.ok(hasBars(sign));
assert.ok(!hasBars(Array(144).fill(120)));



// Other ways checkers write a box.
assert.deepEqual(cleanBox({ left: 0.1, top: 0.2, right: 0.6, bottom: 0.8 }), { x0: 0.1, y0: 0.2, x1: 0.6, y1: 0.8 });
assert.deepEqual(cleanBox({ x: 0.1, y: 0.2, width: 0.5, height: 0.6 }), { x0: 0.1, y0: 0.2, x1: 0.6, y1: 0.8 });
assert.deepEqual(cleanBox("[0.1, 0.2, 0.6, 0.8]"), { x0: 0.1, y0: 0.2, x1: 0.6, y1: 0.8 });
assert.deepEqual(parseLook('{"bbox":[0.1,0.2,0.6,0.8],"hook":"Hi"}')!.box, { x0: 0.1, y0: 0.2, x1: 0.6, y1: 0.8 });
console.log("postpack box tests passed");
// Gemini's own box habit: box_2d as [top, left, bottom, right] out of 1000.
assert.deepEqual(parseLook('{"box_2d":[200,100,800,600],"hook":"Hi"}')!.box, { x0: 0.1, y0: 0.2, x1: 0.6, y1: 0.8 });
