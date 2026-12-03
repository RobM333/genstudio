import assert from "node:assert/strict";
import { checkPostRequest, cleanTitle, isShortShape, suggestTitle, videoResource, youtubeOpenTo, YT_TITLE_MAX } from "../lib/social/youtubeRules";

const base = { videoUrl: "https://v3.fal.media/files/x.mp4", title: "Fresh bread", description: "Hot today", privacy: "public", madeForKids: false };

// Titles: no < or >, one line, at most 100 characters.
assert.equal(cleanTitle("  Best <toast>\n ever "), "Best toast ever");
assert.equal(cleanTitle("x".repeat(150)).length, YT_TITLE_MAX);

// A title is suggested from the post words, without hashtags.
assert.equal(suggestTitle("#ad\nOur new sourdough is here #bread #local\nCome by"), "Our new sourdough is here");
assert.equal(suggestTitle(""), "New video");

// The person must choose who can see it and answer "made for kids": no defaults.
assert.equal(checkPostRequest({ ...base, privacy: undefined }).ok, false);
assert.equal(checkPostRequest({ ...base, madeForKids: undefined }).ok, false);
assert.equal(checkPostRequest({ ...base, title: "  " }).ok, false);
assert.equal(checkPostRequest({ ...base, videoUrl: "" }).ok, false);
assert.equal(checkPostRequest({ ...base, privacy: "everyone" }).ok, false);
const ok = checkPostRequest(base);
assert.ok(ok.ok);

// Shorts get #Shorts added once.
const s = checkPostRequest({ ...base, short: true });
assert.ok(s.ok && s.req.description.endsWith("#Shorts"));
const s2 = checkPostRequest({ ...base, title: "Bread #shorts", short: true });
assert.ok(s2.ok && !s2.req.description.includes("#Shorts"));

// What YouTube is sent.
if (ok.ok) {
  const v = videoResource(ok.req);
  assert.equal(v.status.privacyStatus, "public");
  assert.equal(v.status.selfDeclaredMadeForKids, false);
  assert.equal(v.snippet.title, "Fresh bread");
}

assert.equal(isShortShape(1080, 1920, 60), true);
assert.equal(isShortShape(1080, 1920, 240), false);
assert.equal(isShortShape(1920, 1080, 30), false);

// Only the owner until YOUTUBE_POSTING=on.
assert.equal(youtubeOpenTo({}, false), false);
assert.equal(youtubeOpenTo({}, true), true);
assert.equal(youtubeOpenTo({ YOUTUBE_POSTING: "on" }, false), true);

console.log("youtube tests passed");
