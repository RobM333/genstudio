import assert from "node:assert/strict";
import { cleanFeedback, featureForPage, featureSummary, feedbackCsv, FEEDBACK_FEATURES, type TesterFeedback } from "../lib/testerFeedback";

// The ten features Rob listed, in his order.
assert.deepEqual([...FEEDBACK_FEATURES], ["My Product Studio", "Create", "Templates", "Film Set", "Script to Video", "Clip My Video", "Post Everywhere", "Brand kit", "Pricing", "Account and sign-in", "Other"]);

// Opening Feedback from a page picks that feature first.
assert.equal(featureForPage("film"), "Film Set");
assert.equal(featureForPage("sizes"), "Post Everywhere");
assert.equal(featureForPage("gallery"), "");

// A feature is needed, plus a comment or some stars.
assert.equal(cleanFeedback({ comment: "hi" }).ok, false);
assert.equal(cleanFeedback({ feature: "Create" }).ok, false);
assert.equal(cleanFeedback({ feature: "Nope", comment: "hi" }).ok, false);
assert.equal(cleanFeedback({ feature: "Create", rating: 6, comment: "hi" }).ok, false);
assert.equal(cleanFeedback({ feature: "Create", rating: 2.5, comment: "hi" }).ok, false);
assert.equal(cleanFeedback({ feature: "Create", comment: "x".repeat(4001) }).ok, false);
const ok = cleanFeedback({ feature: "Pricing", rating: 4, comment: "  Nice\r\nclear prices\u0007 ", page: "create<script>" });
assert.ok(ok.ok);
if (ok.ok) {
  assert.equal(ok.rating, 4);
  assert.equal(ok.comment, "Nice\nclear prices");
  assert.equal(ok.page, "createscript");
}
const starsOnly = cleanFeedback({ feature: "Other", rating: 5 });
assert.ok(starsOnly.ok && starsOnly.comment === "" && starsOnly.rating === 5);
const noStars = cleanFeedback({ feature: "Other", rating: null, comment: "hello" });
assert.ok(noStars.ok && noStars.rating === null);

// The spreadsheet: newest first, quotes doubled, formulas can't run.
const list: TesterFeedback[] = [
  { id: "1", at: "2026-12-01T10:00:00.000Z", feature: "Create", rating: 5, comment: 'Loved it, "wow"', email: "a@x.com", page: "create" },
  { id: "2", at: "2026-12-02T10:00:00.000Z", feature: "Create", rating: null, comment: "=HYPERLINK(\"bad\")", email: "b@x.com", page: "" },
  { id: "3", at: "2026-12-03T10:00:00.000Z", feature: "Pricing", rating: 2, comment: "Too dear", email: "c@x.com", page: "pricing" },
];
const csv = feedbackCsv(list);
const lines = csv.replace(/^﻿/, "").trim().split("\r\n");
assert.equal(lines[0], '"Date","Feature","Stars","Comment","Tester email","Page they were on"');
assert.ok(lines[1].includes('"Pricing"'));
assert.ok(lines[2].includes(`"'=HYPERLINK(""bad"")"`));
assert.ok(lines[3].includes('"Loved it, ""wow"""') && lines[3].includes('"Create"'));

// Summary: count and average stars per feature.
assert.deepEqual(featureSummary(list), [
  { feature: "Create", count: 2, avg: 5 },
  { feature: "Pricing", count: 1, avg: 2 },
]);

console.log("tester feedback tests passed");
