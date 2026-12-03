// The rules for posting a video to someone's own TikTok, kept apart from the
// network calls so they can be tested. TikTok's Content Sharing Guidelines ask
// for: the latest creator info on the post screen (their nickname, the privacy
// choices their account allows, which interactions are switched off, the
// longest video allowed), a privacy choice with no default, Comment/Duet/Stitch
// all off until the person turns them on, a commercial content disclosure that
// starts off, the right "By posting, you agree…" line, and nothing added to the
// video itself (no watermark).

export const TIKTOK_SCOPES = ["user.info.basic", "video.publish"];
export const TT_TITLE_MAX = 2200;
/** One upload piece is at most 64 MB; videos made here are far smaller. */
export const TT_MAX_BYTES = 64 * 1024 * 1024;
export const TT_MUSIC_URL = "https://www.tiktok.com/legal/page/global/music-usage-confirmation/en";
export const TT_BRANDED_URL = "https://www.tiktok.com/legal/page/global/bc-policy/en";

export type TikTokPrivacy = "PUBLIC_TO_EVERYONE" | "MUTUAL_FOLLOW_FRIENDS" | "FOLLOWER_OF_CREATOR" | "SELF_ONLY";

const PRIVACY_NAMES: Record<TikTokPrivacy, string> = {
  PUBLIC_TO_EVERYONE: "Everyone",
  MUTUAL_FOLLOW_FRIENDS: "Friends",
  FOLLOWER_OF_CREATOR: "Followers",
  SELF_ONLY: "Only me",
};

export function privacyName(p: string): string {
  return PRIVACY_NAMES[p as TikTokPrivacy] ?? p;
}

/** What TikTok's creator_info call tells us about the connected account, right now. */
export type CreatorInfo = {
  nickname: string;
  username?: string;
  avatar?: string;
  privacyOptions: TikTokPrivacy[];
  commentOff: boolean;
  duetOff: boolean;
  stitchOff: boolean;
  maxSeconds: number;
};

export function readCreatorInfo(data: Record<string, unknown> | undefined): CreatorInfo {
  const d = data ?? {};
  const options = Array.isArray(d.privacy_level_options) ? d.privacy_level_options.filter((o): o is TikTokPrivacy => typeof o === "string" && o in PRIVACY_NAMES) : [];
  return {
    nickname: typeof d.creator_nickname === "string" && d.creator_nickname ? d.creator_nickname : "your TikTok account",
    username: typeof d.creator_username === "string" ? d.creator_username : undefined,
    avatar: typeof d.creator_avatar_url === "string" ? d.creator_avatar_url : undefined,
    privacyOptions: options,
    commentOff: d.comment_disabled === true,
    duetOff: d.duet_disabled === true,
    stitchOff: d.stitch_disabled === true,
    maxSeconds: typeof d.max_video_post_duration_sec === "number" && d.max_video_post_duration_sec > 0 ? d.max_video_post_duration_sec : 60,
  };
}

export type Disclosure = { on: boolean; yourBrand: boolean; branded: boolean };

export type TikTokPostRequest = {
  videoUrl: string;
  title: string;
  privacy: TikTokPrivacy;
  allowComment: boolean;
  allowDuet: boolean;
  allowStitch: boolean;
  disclosure: Disclosure;
  /** Adds TikTok's "Creator labeled as AI-generated" tag. */
  aiMade: boolean;
  seconds?: number;
};

/** The "By posting, you agree…" line TikTok asks for, which changes with branded content. */
export function agreeLine(d: Disclosure): { text: string; branded: boolean } {
  const branded = d.on && d.branded;
  return {
    branded,
    text: branded ? "By posting, you agree to TikTok's Branded Content Policy and Music Usage Confirmation." : "By posting, you agree to TikTok's Music Usage Confirmation.",
  };
}

/** The label TikTok will put on the post, said before posting. */
export function labelNote(d: Disclosure): string {
  if (!d.on) return "";
  if (d.branded) return "Your video will be labeled as 'Paid partnership'.";
  if (d.yourBrand) return "Your video will be labeled as 'Promotional content'.";
  return "";
}

/** Why the Post button is off, or "" when the person can post. Shared by the screen and the server. */
export function postBlocker(r: Partial<TikTokPostRequest>, c: CreatorInfo): string {
  if (!r.privacy) return "Please choose who can see it.";
  if (!c.privacyOptions.includes(r.privacy)) return "That privacy choice isn't available for this TikTok account.";
  if (r.disclosure?.on && !r.disclosure.yourBrand && !r.disclosure.branded) return "You need to indicate if your content promotes yourself, a third party, or both.";
  if (r.disclosure?.on && r.disclosure.branded && r.privacy === "SELF_ONLY") return "Branded content visibility cannot be set to private.";
  if (r.seconds && r.seconds > c.maxSeconds) return `This TikTok account can post videos up to ${Math.floor(c.maxSeconds)} seconds long. This one is ${Math.round(r.seconds)} seconds.`;
  return "";
}

export function cleanTitle(raw: string): string {
  return raw.trim().slice(0, TT_TITLE_MAX);
}

/** Checks what the browser sent against the account's latest settings. */
export function checkPostRequest(body: unknown, c: CreatorInfo): { ok: true; req: TikTokPostRequest } | { ok: false; error: string } {
  const b = (body ?? {}) as Record<string, unknown>;
  if (typeof b.videoUrl !== "string" || !b.videoUrl) return { ok: false, error: "Pick a video to post." };
  const d = (b.disclosure ?? {}) as Record<string, unknown>;
  const disclosure: Disclosure = { on: d.on === true, yourBrand: d.on === true && d.yourBrand === true, branded: d.on === true && d.branded === true };
  const req: TikTokPostRequest = {
    videoUrl: b.videoUrl,
    title: cleanTitle(typeof b.title === "string" ? b.title : ""),
    privacy: b.privacy as TikTokPrivacy,
    // An interaction the person switched off in TikTok stays off whatever was sent.
    allowComment: b.allowComment === true && !c.commentOff,
    allowDuet: b.allowDuet === true && !c.duetOff,
    allowStitch: b.allowStitch === true && !c.stitchOff,
    disclosure,
    aiMade: b.aiMade === true,
    seconds: typeof b.seconds === "number" && b.seconds > 0 ? b.seconds : undefined,
  };
  const blocker = postBlocker(req, c);
  return blocker ? { ok: false, error: blocker } : { ok: true, req };
}

/** The post details TikTok is sent. */
export function postInfo(r: TikTokPostRequest) {
  return {
    title: r.title,
    privacy_level: r.privacy,
    disable_comment: !r.allowComment,
    disable_duet: !r.allowDuet,
    disable_stitch: !r.allowStitch,
    brand_content_toggle: r.disclosure.on && r.disclosure.branded,
    brand_organic_toggle: r.disclosure.on && r.disclosure.yourBrand,
    is_aigc: r.aiMade,
  };
}

/** How the video is sent: in one piece (TikTok allows one piece up to 64 MB). */
export function sourceInfo(size: number) {
  return { source: "FILE_UPLOAD", video_size: size, chunk_size: size, total_chunk_count: 1 };
}

/** What a post's status means, in plain words. done: TikTok has it; failed: it didn't go. */
export function statusNote(status: string, failReason?: string): { done: boolean; failed: boolean; text: string } {
  if (status === "PUBLISH_COMPLETE") return { done: true, failed: false, text: "Posted to TikTok. It may take a few minutes to show on your profile." };
  if (status === "SEND_TO_USER_INBOX") return { done: true, failed: false, text: "Sent to your TikTok inbox. Open TikTok to finish posting." };
  if (status === "FAILED") return { done: false, failed: true, text: failReason ? `TikTok couldn't post it (${failReason.replace(/_/g, " ")}).` : "TikTok couldn't post it. Please try again." };
  return { done: false, failed: false, text: "TikTok is processing your video. It may take a few minutes to show on your profile." };
}

/** What a TikTok error code means for the person. */
export function errorNote(code: string): string {
  if (code === "access_token_invalid" || code === "scope_not_authorized") return "reconnect";
  if (code === "spam_risk_too_many_posts") return "This TikTok account can't post any more today. Please try again later.";
  if (code === "spam_risk_user_banned_from_posting") return "TikTok isn't letting this account post right now.";
  if (code === "reached_active_user_cap") return "Too many people are posting to TikTok from ToastyFly today. Please try again tomorrow.";
  if (code === "unaudited_client_can_only_post_to_private_accounts") return "While TikTok is still checking ToastyFly, posts only work for private TikTok accounts with 'Only me' chosen.";
  if (code === "privacy_level_option_mismatch") return "That privacy choice isn't available for this TikTok account.";
  if (code === "rate_limit_exceeded") return "TikTok asked us to slow down. Please try again in a minute.";
  return "TikTok didn't accept the post. Please try again.";
}

/** Who can use it: while TikTok is still checking the app, only the owner; TIKTOK_POSTING=on opens it to everyone. */
export function tiktokOpenTo(env: { TIKTOK_POSTING?: string }, isAdmin: boolean): boolean {
  return (env.TIKTOK_POSTING ?? "").trim().toLowerCase() === "on" || isAdmin;
}
