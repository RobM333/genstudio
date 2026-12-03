import assert from "node:assert/strict";
import { agreeLine, checkPostRequest, labelNote, postBlocker, postInfo, readCreatorInfo, sourceInfo, statusNote, tiktokOpenTo } from "../lib/social/tiktokRules";

const creator = readCreatorInfo({
  creator_nickname: "Toasty",
  creator_username: "toastyfly",
  privacy_level_options: ["PUBLIC_TO_EVERYONE", "FOLLOWER_OF_CREATOR", "SELF_ONLY", "SOMETHING_NEW"],
  comment_disabled: false,
  duet_disabled: true,
  stitch_disabled: false,
  max_video_post_duration_sec: 60,
});
assert.deepEqual(creator.privacyOptions, ["PUBLIC_TO_EVERYONE", "FOLLOWER_OF_CREATOR", "SELF_ONLY"]);
assert.equal(creator.duetOff, true);

const base = { videoUrl: "https://v3.fal.media/files/x.mp4", title: "Fresh bread #bakery", privacy: "SELF_ONLY", seconds: 15, disclosure: { on: false } };

// Privacy must be chosen, with no default, and be one the account allows.
assert.equal(checkPostRequest({ ...base, privacy: undefined }, creator).ok, false);
assert.equal(checkPostRequest({ ...base, privacy: "MUTUAL_FOLLOW_FRIENDS" }, creator).ok, false);
assert.equal(checkPostRequest({ ...base, videoUrl: "" }, creator).ok, false);

// Interactions are off unless turned on, and stay off when the account has them off.
const ok = checkPostRequest({ ...base, allowDuet: true, allowComment: true }, creator);
assert.ok(ok.ok);
if (ok.ok) {
  const info = postInfo(ok.req);
  assert.equal(info.disable_duet, true);
  assert.equal(info.disable_comment, false);
  assert.equal(info.disable_stitch, true);
  assert.equal(info.privacy_level, "SELF_ONLY");
  assert.equal(info.brand_content_toggle, false);
  assert.equal(info.is_aigc, false);
}

// Too long for the account.
assert.match(postBlocker({ privacy: "SELF_ONLY", seconds: 90 }, creator), /up to 60 seconds/);

// Disclosure on needs at least one choice; branded content can't be private.
assert.equal(checkPostRequest({ ...base, disclosure: { on: true } }, creator).ok, false);
assert.match(postBlocker({ privacy: "SELF_ONLY", disclosure: { on: true, yourBrand: false, branded: true } }, creator), /cannot be set to private/);
const brand = checkPostRequest({ ...base, privacy: "PUBLIC_TO_EVERYONE", disclosure: { on: true, yourBrand: true, branded: true }, aiMade: true }, creator);
assert.ok(brand.ok);
if (brand.ok) {
  const info = postInfo(brand.req);
  assert.equal(info.brand_content_toggle, true);
  assert.equal(info.brand_organic_toggle, true);
  assert.equal(info.is_aigc, true);
}
// Choices under a switched-off disclosure are ignored.
const off = checkPostRequest({ ...base, disclosure: { on: false, branded: true } }, creator);
assert.ok(off.ok && !postInfo(off.req).brand_content_toggle);

// The agreement line and labels TikTok asks for.
assert.equal(agreeLine({ on: false, yourBrand: false, branded: false }).text, "By posting, you agree to TikTok's Music Usage Confirmation.");
assert.equal(agreeLine({ on: true, yourBrand: true, branded: false }).text, "By posting, you agree to TikTok's Music Usage Confirmation.");
assert.equal(agreeLine({ on: true, yourBrand: false, branded: true }).text, "By posting, you agree to TikTok's Branded Content Policy and Music Usage Confirmation.");
assert.equal(labelNote({ on: true, yourBrand: true, branded: false }), "Your video will be labeled as 'Promotional content'.");
assert.equal(labelNote({ on: true, yourBrand: true, branded: true }), "Your video will be labeled as 'Paid partnership'.");

// One piece upload.
assert.deepEqual(sourceInfo(1234), { source: "FILE_UPLOAD", video_size: 1234, chunk_size: 1234, total_chunk_count: 1 });

assert.equal(statusNote("PUBLISH_COMPLETE").done, true);
assert.equal(statusNote("FAILED", "file_format_check_failed").failed, true);
assert.equal(statusNote("PROCESSING_UPLOAD").done, false);

// Only the owner until TIKTOK_POSTING=on.
assert.equal(tiktokOpenTo({}, false), false);
assert.equal(tiktokOpenTo({}, true), true);
assert.equal(tiktokOpenTo({ TIKTOK_POSTING: "on" }, false), true);

console.log("tiktok tests passed");
