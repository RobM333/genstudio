import assert from "node:assert/strict";
import { cleanFeedback, featureForPage, featureSummary, feedbackCsv, FEEDBACK_FEATURES, missionSummary, surveySummary, type TesterFeedback } from "../lib/testerFeedback";
import { doneCount, isDone, MISSIONS, readProgress, waitingQuestions } from "../lib/missions";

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
assert.equal(
  lines[0],
  '"Date","Type","Feature","Mission","Stars","Right first time (1-5)","What was wrong","Would use it for real","Price they\'d pay","What almost made them quit","Tool they\'d miss most","Comment","Tester email","Page they were on","Job (attached)","Device"',
);
assert.ok(lines[1].includes('"Pricing"'));
assert.ok(lines[2].includes(`"'=HYPERLINK(""bad"")"`));
assert.ok(lines[3].includes('"Loved it, ""wow"""') && lines[3].includes('"Create"'));

// Summary: count and average stars per feature.
assert.deepEqual(featureSummary(list), [
  { feature: "Create", count: 2, avg: 5 },
  { feature: "Pricing", count: 1, avg: 2 },
]);

// ---------- First missions (2026-12-14) ----------
assert.deepEqual(MISSIONS.map((m) => m.id), ["product", "ad", "post", "check"]);

// Mission check-in: needs a known mission, a 1-5 score and yes/maybe/no.
assert.equal(cleanFeedback({ kind: "mission", mission: "nope", rightFirstTime: 3, useForReal: "yes" }).ok, false);
assert.equal(cleanFeedback({ kind: "mission", mission: "ad", rightFirstTime: 0, useForReal: "yes" }).ok, false);
assert.equal(cleanFeedback({ kind: "mission", mission: "ad", rightFirstTime: 4 }).ok, false);
const m = cleanFeedback({ kind: "mission", mission: "product", rightFirstTime: 2, whatWrong: " Label blurry ", useForReal: "no", page: "product" });
assert.ok(m.ok && m.kind === "mission" && m.feature === "My Product Studio" && m.rightFirstTime === 2 && m.whatWrong === "Label blurry" && m.useForReal === "no");

// End survey: unknown choices are dropped, at least one answer needed.
assert.equal(cleanFeedback({ kind: "survey" }).ok, false);
const sv = cleanFeedback({ kind: "survey", price: "About $19 a month", missMost: "Hacked", almostQuit: "Sign-in code took ages" });
assert.ok(sv.ok && sv.price === "About $19 a month" && sv.missMost === "" && sv.almostQuit === "Sign-in code took ages");

// Something broke: needs words; page and job attached, job squashed to one line.
assert.equal(cleanFeedback({ kind: "broke", comment: "  " }).ok, false);
const br = cleanFeedback({ kind: "broke", comment: "Stuck", page: "sizes", job: "video,\nKling, failed", device: "Edge on Windows" });
assert.ok(br.ok && br.feature === "Post Everywhere" && br.job === "video, Kling, failed" && br.device === "Edge on Windows");

// Summaries and the spreadsheet.
const answers: TesterFeedback[] = [
  { id: "a", at: "2026-12-15T10:00:00.000Z", feature: "My Product Studio", rating: null, comment: "", email: "a@x.com", page: "product", kind: "mission", mission: "product", rightFirstTime: 5, whatWrong: "", useForReal: "yes" },
  { id: "b", at: "2026-12-15T11:00:00.000Z", feature: "My Product Studio", rating: null, comment: "", email: "b@x.com", page: "product", kind: "mission", mission: "product", rightFirstTime: 2, whatWrong: "Wrong colour", useForReal: "maybe" },
  { id: "c", at: "2026-12-15T12:00:00.000Z", feature: "Other", rating: null, comment: "", email: "a@x.com", page: "home", kind: "survey", price: "About $19 a month", almostQuit: "Slow", missMost: "Ads" },
  ...list,
];
const ms = missionSummary(answers);
assert.deepEqual(ms[0], { mission: "product", name: "Product photo", count: 2, avgRight: 3.5, yes: 1, maybe: 1, no: 0 });
assert.equal(ms[1].count, 0);
assert.deepEqual(surveySummary(answers), { count: 1, prices: [{ choice: "About $19 a month", count: 1 }], miss: [{ choice: "Ads", count: 1 }] });
assert.equal(featureSummary(answers).find((f) => f.feature === "My Product Studio"), undefined); // star summary is for notes only
const rows = feedbackCsv(answers).replace(/^\ufeff/, "").trim().split("\r\n");
assert.ok(rows[2].includes('"Mission check-in"') && rows[2].includes('"Product photo"') && rows[2].includes('"Wrong colour"') && rows[2].includes('"Maybe"'));
assert.ok(rows[1].includes('"End survey"') && rows[1].includes('"Slow"'));

// Progress in the browser.
const p = readProgress(JSON.stringify({ done: { product: 1 }, answered: { ad: true } }));
assert.equal(doneCount(p), 2);
assert.ok(isDone(p, "ad") && !isDone(p, "post"));
assert.deepEqual(waitingQuestions(p), ["product"]);
assert.equal(doneCount(readProgress("not json")), 0);

console.log("tester feedback tests passed");
