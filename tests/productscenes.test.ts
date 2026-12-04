import assert from "node:assert/strict";
import { LOOK_STYLES, lookPrompt, looksCost, PRODUCT_SCENES, PRODUCT_SIZES, productPrompt, scenesFor } from "../lib/productscenes";
import { getModel, PRODUCT_IMAGE_MODEL, REFERENCE_IMAGE_MODEL, referenceModelFor, estimateCost } from "../lib/models";
import { backupsFor, BACKUPS } from "../lib/backups";
import { checkPrompt } from "../lib/safety";

// A product or a person picks the faithful model; a logo or a style alone keeps the usual one
assert.equal(referenceModelFor(["product"]).id, "fal-ai/nano-banana-2/edit");
assert.equal(referenceModelFor(["person"]).id, PRODUCT_IMAGE_MODEL.id);
assert.equal(referenceModelFor(["logo", "product"]).id, PRODUCT_IMAGE_MODEL.id);
assert.equal(referenceModelFor(["logo"]).id, REFERENCE_IMAGE_MODEL.id);
assert.equal(referenceModelFor(["style"]).id, REFERENCE_IMAGE_MODEL.id);
assert.ok(getModel(PRODUCT_IMAGE_MODEL.id));
assert.ok(estimateCost(PRODUCT_IMAGE_MODEL) > estimateCost(REFERENCE_IMAGE_MODEL));
// If Nano Banana 2 is ever down, the job quietly goes to another reference model
assert.deepEqual(BACKUPS[PRODUCT_IMAGE_MODEL.id], ["fal-ai/nano-banana-pro/edit", "fal-ai/nano-banana/edit"]);
assert.ok(backupsFor(PRODUCT_IMAGE_MODEL, { prompt: "x", aspectRatio: "1:1", refUrls: ["u"] }).length >= 1);
assert.deepEqual(PRODUCT_IMAGE_MODEL.buildInput({ prompt: "p", aspectRatio: "9:16", refUrls: ["a"] }).image_urls, ["a"]);

// Scenes: unique, the waterfall Rob asked for is there, and object-only scenes are hidden for a person
assert.equal(new Set(PRODUCT_SCENES.map((s) => s.id)).size, PRODUCT_SCENES.length);
assert.ok(PRODUCT_SCENES.some((s) => /waterfall/i.test(s.name)));
assert.ok(scenesFor("person").length < scenesFor("product").length);
assert.ok(!scenesFor("person").some((s) => s.id === "hand"));
assert.deepEqual(PRODUCT_SIZES.map((s) => s.aspectRatio), ["1:1", "9:16", "16:9"]);

// Prompts: the product stays the hero and unchanged; every scene passes the safety check
for (const s of PRODUCT_SCENES) {
  for (const subject of ["product", "person"] as const) {
    for (const out of ["image", "video"] as const) {
      const p = productPrompt(subject, s.where, out);
      assert.ok(checkPrompt(p).ok, `${s.id} ${subject} ${out}: ${p}`);
      assert.ok(p.length < 600);
    }
  }
}
assert.match(productPrompt("product", "on wet rocks"), /the product on wet rocks.*label facing the camera/);
assert.match(productPrompt("product", "on wet rocks", "video"), /stays still and unchanged/);
assert.match(productPrompt("person", "on a beach."), /^Photo of the person on a beach,/);
assert.equal(productPrompt("product", "  "), "");
// No coloured words promising perfection (Rob: don't over-promise)
assert.ok(!/exact|perfect|guarantee/i.test(PRODUCT_SCENES.map((s) => s.where).join(" ")));

// 4 looks: four different styles, each a safe prompt; the price is four pictures plus making one bigger
assert.equal(LOOK_STYLES.length, 4);
assert.equal(new Set(LOOK_STYLES.map((l) => l.words)).size, 4);
for (const l of LOOK_STYLES) assert.ok(checkPrompt(lookPrompt(productPrompt("product", "on wet rocks"), l.id)).ok);
assert.match(lookPrompt("Base.", "golden"), /^Base\. Warm golden-hour/);
assert.equal(lookPrompt("Base.", "nope"), "Base.");
assert.ok(Math.abs(looksCost(0.09, 0.01) - 0.37) < 1e-9);
// Rob's rule: never the word "draft"
assert.ok(!/draft/i.test(JSON.stringify(LOOK_STYLES) + JSON.stringify(PRODUCT_SCENES)));

console.log("product scenes tests passed");
