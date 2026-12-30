import assert from "node:assert/strict";
import { checkedNote, lengthProblem, quotedWords, remakePrompt, shapeProblem, shouldRemake, trustProduct, trustText, withTechnical } from "../lib/finalcheck";
import { checksPicture, extraCost, jobCost } from "../lib/quality";
import { estimateCost, getModel } from "../lib/models";
import { analysisInstructions, parseAnalysis, productCheckInstructions, type Analysis } from "../lib/analyze";

const m = (id: string) => getModel(id)!;

// Shape: close enough passes, the wrong shape is caught, unknowns never block.
assert.equal(shapeProblem(1280, 720, "16:9"), null);
assert.equal(shapeProblem(1344, 768, "16:9"), null, "nano banana's 16:9 is a little off and still fine");
assert.equal(shapeProblem(768, 1344, "9:16"), null);
assert.match(shapeProblem(1024, 1024, "9:16")!, /wrong shape/);
assert.equal(shapeProblem(0, 0, "9:16"), null);
assert.equal(shapeProblem(1024, 1024, "7:3"), null);

// Length: only far too short, or empty.
assert.equal(lengthProblem(5.04, 5), null);
assert.equal(lengthProblem(4.2, 6), null);
assert.match(lengthProblem(2, 10)!, /2s long, but 10s/);
assert.match(lengthProblem(0, 5)!, /empty/);
assert.equal(lengthProblem(NaN, 5), null);

// The free checks fold into the AI's result. A broken video is a clear fault; a picture's shape isn't a promise fault.
const clean: Analysis = { problems: [], fix: "", prompt: "p" };
const v = withTechnical(clean, ["The video is empty or won't play."], "video")!;
assert.deepEqual(v.faults, ["broken_video"]);
assert.ok(v.serious && v.technical);
const i = withTechnical(null, ["It came out in the wrong shape (1024×1024, not 9:16)."], "image")!;
assert.deepEqual(i.faults, []);
assert.equal(withTechnical(clean, [], "image"), clean);

// When to remake. Pictures: any serious problem. Videos: only clear faults. Never for shape or length.
const garbled: Analysis = { problems: ["The sign says SUMR SAEL."], fix: "Spell it SUMMER SALE.", prompt: "Better prompt", serious: true, faults: ["garbled_text"] };
const hands: Analysis = { problems: ["The hand has six fingers."], fix: "Five fingers.", prompt: "Better", serious: true, faults: [] };
const small: Analysis = { problems: ["The light is a bit flat."], fix: "", prompt: "x", serious: false, faults: [] };
assert.ok(shouldRemake(garbled, "video"));
assert.ok(shouldRemake(garbled, "image"));
assert.ok(shouldRemake(hands, "image"));
assert.ok(!shouldRemake(hands, "video"), "a video remake costs more, so only clear faults");
// From the real test (1 Dec 2026): "serious" alone isn't enough for a remake.
const piano: Analysis = { problems: ["The image only shows one pair of hands (from one person) playing the piano, not two hands from two separate people."], fix: "", prompt: "", serious: true, faults: [] };
assert.ok(!shouldRemake(piano, "image"));
assert.ok(shouldRemake({ ...piano, problems: ["The left hand has six fingers."] }, "image"));
assert.ok(shouldRemake({ ...piano, problems: ["The woman's face is distorted."] }, "image"));
assert.ok(!shouldRemake(small, "image"));
assert.ok(!shouldRemake(null, "image"));
assert.ok(!shouldRemake(v, "video"), "the same model would repeat a length problem");
assert.ok(!shouldRemake(withTechnical(garbled, ["It came out in the wrong shape (1024×1024, not 9:16)."], "image"), "image"));

// Words: trust what the checker itself read.
assert.deepEqual(quotedWords('A sign that reads "FRESH CROISSANTS $3" and “OPEN”'), ["FRESH CROISSANTS $3", "OPEN"]);
const croissant: Analysis = { problems: ['The word "CROISSANTS" is misspelled as "CROISSANTS".', "The light is flat."], fix: "Fix the spelling.", prompt: "", serious: true, faults: ["garbled_text"], seen: "FRESH\nCROISSANTS\n$3" };
const trusted = trustText(croissant, 'A bakery sign that reads "FRESH CROISSANTS $3"')!;
assert.deepEqual(trusted.problems, ["The light is flat."]);
assert.deepEqual(trusted.faults, []);
assert.ok(!shouldRemake(trusted, "image"));
const banner: Analysis = { problems: ["The balloons look flat."], fix: "", prompt: "", serious: false, faults: [], seen: "GRAND OPENING" };
const missingWord = trustText(banner, 'A banner that says "GRAND OPENING SATURDAY"')!;
assert.deepEqual(missingWord.faults, ["garbled_text"]);
assert.match(missingWord.problems[0], /should read "GRAND OPENING SATURDAY"/);
assert.ok(shouldRemake(missingWord, "image"));
assert.equal(trustText(banner, 'A banner that says "GRAND OPENING SATURDAY"', "video"), banner, "video readings are too rough to add faults");
const unread = { ...banner, seen: undefined };
assert.equal(trustText(unread, 'A banner that says "X"'), unread, "nothing read, nothing changed");
assert.equal(trustText(croissant, "no quotes here"), croissant);

// A person's own product, from the real false alarm (29 Dec 2026): a good candle picture with four "problems".
const candleAsked = "Advertising photo: the product on soft green moss in a quiet forest. The product is sharp, the hero of the frame, shown whole with its label facing the camera. Premium product photography. Soft natural daylight, bright and fresh.";
const candle: Analysis = {
  problems: [
    "The product is centered, not slightly right of center.",
    "The label text is not fully visible facing the camera; only the upper part of the label is clearly readable, but the lower part is cropped.",
    "The candle lid is placed on the moss next to the product but is not described in the user request (they only mentioned the product, not an open lid).",
    "The camera angle is slightly above eye level rather than exactly at eye level as requested.",
  ],
  fix: "Move the product right and remove the lid.",
  prompt: "",
  serious: true,
  faults: ["product_changed"],
  seen: "DEWY MOSS soy candle",
  label: "DEWY MOSS\nsoy candle",
};
assert.ok(shouldRemake(candle, "image"), "before: a good picture was remade and flagged");
const calm = trustProduct(candle, candleAsked)!;
assert.deepEqual(calm.problems, []);
assert.ok(!shouldRemake(calm, "image"));
assert.equal(checkedNote({ state: "done", result: calm }), "Checked by our AI before you saw it.");
// Without proof that the whole label was read, a cropped label is still reported.
assert.equal(trustProduct({ ...candle, label: undefined }, candleAsked)!.problems.length, 1);
assert.equal(trustProduct({ ...candle, seen: "DEWY MOSS" }, candleAsked)!.problems.length, 1);
// Real faults always stay, alone or among small stuff, and the remake is only about them.
for (const real of [
  "The black lid from the reference picture is missing.",
  "The lid is missing, though it was not mentioned in the request.",
  "The product has no lid next to it, unlike the reference.",
  "The label is a different colour from the reference photo.",
  "The label text is cropped and in a different font.",
  "The label at the center of the jar is blank.",
  "The jar is a different shape.",
  "The product is centered but the wax is white instead of amber.",
  "A second lid lies on the moss, which was not requested.",
  "The band around the center of the jar is thinner.",
  "The candle floats above the moss.",
]) {
  const r = trustProduct({ ...candle, problems: [...candle.problems, real] }, candleAsked)!;
  assert.deepEqual(r.problems, [real], real);
  assert.ok(shouldRemake(r, "image"), real);
  assert.doesNotMatch(remakePrompt("x", r, "image"), /remove the lid/);
}
// Placement counts when the person asked for it themselves.
assert.equal(trustProduct({ ...candle, problems: ["The product is off-center."] }, "The product centered on a table")!.problems.length, 1);
assert.equal(trustProduct(null, candleAsked), null);

// The checker is told to compare parts with the photo and to read the photo's label; other checks aren't asked for a label.
assert.match(analysisInstructions("image", candleAsked, true), /any lid, cap[\s\S]*"label_text"/);
assert.doesNotMatch(analysisInstructions("image", "a dog"), /label_text|lid, cap/);
assert.doesNotMatch(analysisInstructions("video", "a dog"), /eye level/);
assert.equal(parseAnalysis('{"problems": ["The lid is missing."], "seen_text": "DEWY MOSS", "label_text": "DEWY MOSS", "faults": ["product_changed"], "serious": true, "fix": "Add the lid.", "prompt": "p"}')?.label, "DEWY MOSS");

// The product check looks at the result before the photo, and a good answer from the live test (30 Dec 2026) reads as clean.
const pc = productCheckInstructions(candleAsked);
assert.ok(pc.includes(candleAsked) && pc.indexOf('- "result_parts"') < pc.indexOf('- "photo_parts"'));
const cleanLive = parseAnalysis('{"scene": "on moss in a forest", "result_parts": ["jar, centre", "lid, right"], "photo_parts": ["jar, centre", "lid, right"], "label_text": "DEWY MOSS soy candle", "seen_text": "DEWY MOSS soy candle", "cut_by_frame": [], "problems": [], "faults": [], "serious": false, "fix": ""}');
assert.ok(cleanLive && !shouldRemake(cleanLive, "image"));
assert.equal(checkedNote({ state: "done", result: trustProduct(cleanLive, candleAsked) }), "Checked by our AI before you saw it.");
// Its real answers for the look with no lid lead to a remake with the lid put back.
for (const [problem, fault] of [["lid missing in result", "missing_item"], ["lid present in photo but missing in result", "product_changed"]]) {
  const lost = trustProduct(parseAnalysis(JSON.stringify({ label_text: "DEWY MOSS soy candle", seen_text: "DEWY MOSS soy candle", problems: [problem], faults: [fault], serious: true, fix: "Add the black lid next to the jar as shown in the photo." })), candleAsked);
  assert.ok(shouldRemake(lost, "image"), problem);
  assert.match(remakePrompt("x", lost!, "image"), /Add the black lid/);
}

// The remake's words.
assert.equal(remakePrompt("a sale sign", garbled, "video"), "Better prompt");
assert.equal(remakePrompt("a sale sign", garbled, "image"), "a sale sign\nImportant: Spell it SUMMER SALE.");
const speech: Analysis = { problems: ["Someone talks."], fix: "", prompt: "Better", serious: true, faults: ["unwanted_speech"] };
assert.match(remakePrompt("waves", speech, "video"), /^waves\nImportant: Someone talks\. No one speaks/);

// The short line under the result.
assert.equal(checkedNote({ state: "done", result: clean }), "Checked by our AI before you saw it.");
assert.match(checkedNote({ state: "done", found: garbled.problems, fixed: true, result: clean })!, /^Our checker spotted a problem \(the sign says SUMR SAEL\), so we made it again before showing you\. The remake was on us\.$/);
assert.equal(checkedNote({ state: "done", result: null }), null, "say nothing when the check didn't run");
assert.equal(checkedNote({ state: "done", result: small }), null);
assert.equal(checkedNote({ state: "checking" }), null);
assert.equal(checkedNote(undefined), null);

// Which pictures are checked, and the check is in the price. Quick drafts skip it.
assert.ok(checksPicture(m("fal-ai/nano-banana")));
assert.ok(!checksPicture(m("fal-ai/flux/schnell")), "the check would cost more than a quick draft");
assert.ok(!checksPicture(m("fal-ai/kling-video/v2.5-turbo/pro/text-to-video")));
assert.ok(Math.abs(extraCost(m("fal-ai/nano-banana")) - 0.01) < 1e-9);
assert.ok(Math.abs(jobCost(m("fal-ai/nano-banana")) - (estimateCost(m("fal-ai/nano-banana")) + 0.01)) < 1e-9);
assert.equal(extraCost(m("fal-ai/flux/schnell")), 0);

// A clean answer with no improved prompt is still a clean check, not a failed one.
assert.deepEqual(parseAnalysis('{"problems": [], "seen_text": "", "faults": [], "serious": false}')?.problems, []);
assert.equal(parseAnalysis('{"fix": ""}'), null);

console.log("finalcheck tests passed");
