import "server-only";
import { randomBytes } from "node:crypto";
import { isAdminEmail } from "../accounts/config";
import { readSocial, writeSocial, type User } from "../accounts/store";
import { isFalMediaUrl } from "../models";
import { videoResource, YOUTUBE_SCOPES, youtubeOpenTo, YT_MAX_BYTES, type YouTubePostRequest } from "./youtubeRules";

// Posting to the person's own YouTube channel. It uses the same Google sign-in
// client as "Continue with Google" (GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in
// Netlify) and asks only for permission to upload videos. The refresh token is
// kept encrypted with the account and deleted on Disconnect or account deletion.

export type YouTubeLink = { refreshToken: string; email?: string; at: number };

const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const REVOKE_URL = "https://oauth2.googleapis.com/revoke";
const UPLOAD_URL = "https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status";
export const STATE_COOKIE = "tf_yt_state";

function client() {
  const id = process.env.GOOGLE_CLIENT_ID?.trim();
  const secret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  return id && secret ? { id, secret } : null;
}

export function youtubeReady(): boolean {
  return client() !== null;
}

export function youtubeAllowed(user: User): boolean {
  return youtubeReady() && youtubeOpenTo({ YOUTUBE_POSTING: process.env.YOUTUBE_POSTING }, Boolean(user.admin) || isAdminEmail(user.email));
}

export function redirectUri(req: Request): string {
  return new URL("/api/social/youtube/callback", req.url).toString();
}

export function newState(): string {
  return randomBytes(18).toString("base64url");
}

export function authUrl(req: Request, state: string, loginHint?: string): string {
  const c = client();
  if (!c) throw new Error("YouTube isn't set up yet.");
  const u = new URL(AUTH_URL);
  u.searchParams.set("client_id", c.id);
  u.searchParams.set("redirect_uri", redirectUri(req));
  u.searchParams.set("response_type", "code");
  u.searchParams.set("scope", YOUTUBE_SCOPES.join(" "));
  u.searchParams.set("access_type", "offline");
  u.searchParams.set("prompt", "consent");
  u.searchParams.set("state", state);
  if (loginHint) u.searchParams.set("login_hint", loginHint);
  return u.toString();
}

async function tokenCall(params: Record<string, string>) {
  const c = client();
  if (!c) throw new Error("YouTube isn't set up yet.");
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: c.id, client_secret: c.secret, ...params }),
  });
  const data = (await res.json().catch(() => ({}))) as { access_token?: string; refresh_token?: string; id_token?: string; scope?: string; error?: string };
  if (!res.ok || !data.access_token) throw new Error(data.error === "invalid_grant" ? "reconnect" : "Google didn't accept the sign-in.");
  return data;
}

function emailFromIdToken(idToken?: string): string | undefined {
  try {
    const payload = JSON.parse(Buffer.from(String(idToken).split(".")[1], "base64url").toString("utf8")) as { email?: string };
    return typeof payload.email === "string" ? payload.email : undefined;
  } catch {
    return undefined;
  }
}

/** Swaps the code Google sent back for a lasting token and saves it with the account. */
export async function connectYouTube(req: Request, userId: string, code: string): Promise<YouTubeLink> {
  const t = await tokenCall({ grant_type: "authorization_code", code, redirect_uri: redirectUri(req) });
  if (!t.refresh_token) throw new Error("Google didn't give us lasting access. Please try Connect again.");
  if (!String(t.scope ?? "").includes("youtube.upload")) throw new Error("Please tick the box that lets ToastyFly upload videos, then try again.");
  // A brand channel signs in with a made-up address (…@pages.plusgoogle.com), which means nothing to people, so it isn't shown.
  const email = emailFromIdToken(t.id_token);
  const link: YouTubeLink = { refreshToken: t.refresh_token, email: email && !email.endsWith("@pages.plusgoogle.com") ? email : undefined, at: Date.now() };
  await writeSocial(userId, "youtube", link);
  return link;
}

export async function getYouTubeLink(userId: string): Promise<YouTubeLink | null> {
  return readSocial<YouTubeLink>(userId, "youtube");
}

/** Removes the connection here and asks Google to cancel the token too. */
export async function disconnectYouTube(userId: string): Promise<void> {
  const link = await getYouTubeLink(userId);
  await writeSocial(userId, "youtube", null);
  if (link) {
    await fetch(REVOKE_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ token: link.refreshToken }),
    }).catch(() => {});
  }
}

/** Uploads the chosen video to the person's own channel. Returns the new video's id. */
export async function uploadToYouTube(userId: string, r: YouTubePostRequest): Promise<string> {
  if (!isFalMediaUrl(r.videoUrl)) throw new Error("That video can't be posted from here.");
  const link = await getYouTubeLink(userId);
  if (!link) throw new Error("reconnect");
  let access: string;
  try {
    access = (await tokenCall({ grant_type: "refresh_token", refresh_token: link.refreshToken })).access_token!;
  } catch (e) {
    if ((e as Error).message === "reconnect") await writeSocial(userId, "youtube", null);
    throw e;
  }

  // fal's file host doesn't always say how big a file is, so the video is read in
  // full first (videos made here are well under the cap) and sent with its size.
  const file = await fetch(r.videoUrl);
  if (!file.ok || !file.body) throw new Error("We couldn't open that video. Please try again.");
  const said = Number(file.headers.get("content-length") ?? 0);
  if (said > YT_MAX_BYTES) throw new Error("That video is too big to post from here.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const size = bytes.byteLength;
  if (!size) throw new Error("We couldn't open that video. Please try again.");
  if (size > YT_MAX_BYTES) throw new Error("That video is too big to post from here.");
  const type = file.headers.get("content-type")?.startsWith("video/") ? file.headers.get("content-type")! : "video/mp4";

  const start = await fetch(UPLOAD_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${access}`,
      "Content-Type": "application/json; charset=UTF-8",
      "X-Upload-Content-Type": type,
      "X-Upload-Content-Length": String(size),
    },
    body: JSON.stringify(videoResource(r)),
  });
  const session = start.headers.get("location");
  if (!start.ok || !session) throw new Error(await youtubeError(start));

  const put = await fetch(session, {
    method: "PUT",
    headers: { "Content-Type": type, "Content-Length": String(size) },
    body: bytes,
  });
  const video = (await put.json().catch(() => ({}))) as { id?: string };
  if (!put.ok || !video.id) throw new Error(await youtubeError(put));
  return video.id;
}

async function youtubeError(res: Response): Promise<string> {
  const body = (await res.clone().json().catch(() => ({}))) as { error?: { errors?: { reason?: string }[]; message?: string } };
  const reason = body.error?.errors?.[0]?.reason ?? "";
  if (res.status === 401) return "reconnect";
  if (reason === "youtubeSignupRequired") return "This Google account doesn't have a YouTube channel yet. Make one on youtube.com, then try again.";
  if (reason === "quotaExceeded" || reason === "uploadLimitExceeded") return "YouTube's upload limit for today has been reached. Please try again tomorrow.";
  return "YouTube didn't accept the upload. Please try again.";
}
