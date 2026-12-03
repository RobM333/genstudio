import "server-only";
import { randomBytes } from "node:crypto";
import { isAdminEmail } from "../accounts/config";
import { readSocial, writeSocial, type User } from "../accounts/store";
import { isFalMediaUrl } from "../models";
import { errorNote, postInfo, readCreatorInfo, sourceInfo, TIKTOK_SCOPES, tiktokOpenTo, TT_MAX_BYTES, type CreatorInfo, type TikTokPostRequest } from "./tiktokRules";

// Posting to the person's own TikTok with TikTok's Content Posting API (Direct
// Post). The app's keys are TIKTOK_CLIENT_KEY and TIKTOK_CLIENT_SECRET in
// Netlify. TikTok's lasting token is kept encrypted with the account and
// deleted on Disconnect or account deletion.

export type TikTokLink = { refreshToken: string; accessToken?: string; accessUntil?: number; openId?: string; at: number };

const AUTH_URL = "https://www.tiktok.com/v2/auth/authorize/";
const API = "https://open.tiktokapis.com/v2";
export const STATE_COOKIE = "tf_tt_state";

function client() {
  const key = process.env.TIKTOK_CLIENT_KEY?.trim();
  const secret = process.env.TIKTOK_CLIENT_SECRET?.trim();
  return key && secret ? { key, secret } : null;
}

export function tiktokReady(): boolean {
  return client() !== null;
}

export function tiktokAllowed(user: User): boolean {
  return tiktokReady() && tiktokOpenTo({ TIKTOK_POSTING: process.env.TIKTOK_POSTING }, Boolean(user.admin) || isAdminEmail(user.email));
}

export function redirectUri(req: Request): string {
  return new URL("/api/social/tiktok/callback", req.url).toString();
}

export function newState(): string {
  return randomBytes(18).toString("base64url");
}

export function authUrl(req: Request, state: string): string {
  const c = client();
  if (!c) throw new Error("TikTok isn't set up yet.");
  const u = new URL(AUTH_URL);
  u.searchParams.set("client_key", c.key);
  u.searchParams.set("scope", TIKTOK_SCOPES.join(","));
  u.searchParams.set("response_type", "code");
  u.searchParams.set("redirect_uri", redirectUri(req));
  u.searchParams.set("state", state);
  return u.toString();
}

type TokenAnswer = { access_token?: string; refresh_token?: string; expires_in?: number; open_id?: string; scope?: string; error?: string };

async function tokenCall(params: Record<string, string>): Promise<TokenAnswer> {
  const c = client();
  if (!c) throw new Error("TikTok isn't set up yet.");
  const res = await fetch(`${API}/oauth/token/`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_key: c.key, client_secret: c.secret, ...params }),
  });
  const data = (await res.json().catch(() => ({}))) as TokenAnswer;
  if (!res.ok || !data.access_token) throw new Error(data.error === "invalid_grant" ? "reconnect" : "TikTok didn't accept the sign-in.");
  return data;
}

function linkFrom(t: TokenAnswer, old?: TikTokLink): TikTokLink {
  return {
    refreshToken: t.refresh_token || old?.refreshToken || "",
    accessToken: t.access_token,
    // Refresh a few minutes early.
    accessUntil: Date.now() + Math.max(0, (t.expires_in ?? 3600) - 300) * 1000,
    openId: t.open_id ?? old?.openId,
    at: old?.at ?? Date.now(),
  };
}

/** Swaps the code TikTok sent back for a lasting token and saves it with the account. */
export async function connectTikTok(req: Request, userId: string, code: string): Promise<void> {
  const t = await tokenCall({ grant_type: "authorization_code", code, redirect_uri: redirectUri(req) });
  if (!t.refresh_token) throw new Error("TikTok didn't give us lasting access. Please try Connect again.");
  if (!String(t.scope ?? "").includes("video.publish")) throw new Error("Please allow ToastyFly to post videos, then try again.");
  await writeSocial(userId, "tiktok", linkFrom(t));
}

export async function getTikTokLink(userId: string): Promise<TikTokLink | null> {
  return readSocial<TikTokLink>(userId, "tiktok");
}

/** A working access token, refreshed when needed. Throws "reconnect" when TikTok no longer accepts the link. */
async function accessToken(userId: string): Promise<string> {
  const link = await getTikTokLink(userId);
  if (!link?.refreshToken) throw new Error("reconnect");
  if (link.accessToken && (link.accessUntil ?? 0) > Date.now()) return link.accessToken;
  try {
    const fresh = linkFrom(await tokenCall({ grant_type: "refresh_token", refresh_token: link.refreshToken }), link);
    await writeSocial(userId, "tiktok", fresh);
    return fresh.accessToken!;
  } catch (e) {
    if ((e as Error).message === "reconnect") await writeSocial(userId, "tiktok", null);
    throw e;
  }
}

async function api(path: string, token: string, body: unknown) {
  const res = await fetch(`${API}${path}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json; charset=UTF-8" },
    body: JSON.stringify(body ?? {}),
  });
  const json = (await res.json().catch(() => ({}))) as { data?: Record<string, unknown>; error?: { code?: string; message?: string } };
  const code = json.error?.code ?? (res.ok ? "ok" : "unknown");
  if (code !== "ok") {
    console.error(`TikTok ${path} failed:`, code, json.error?.message);
    throw new Error(errorNote(code));
  }
  return json.data ?? {};
}

/** The connected account's latest settings, which TikTok asks us to load each time the post screen opens. */
export async function creatorInfo(userId: string): Promise<CreatorInfo> {
  const token = await accessToken(userId);
  return readCreatorInfo(await api("/post/publish/creator_info/query/", token, {}));
}

/** Removes the connection here and asks TikTok to cancel it too. */
export async function disconnectTikTok(userId: string): Promise<void> {
  const link = await getTikTokLink(userId);
  await writeSocial(userId, "tiktok", null);
  const c = client();
  if (!link || !c) return;
  const token = link.accessToken && (link.accessUntil ?? 0) > Date.now() ? link.accessToken : await tokenCall({ grant_type: "refresh_token", refresh_token: link.refreshToken }).then((t) => t.access_token).catch(() => undefined);
  if (!token) return;
  await fetch(`${API}/oauth/revoke/`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_key: c.key, client_secret: c.secret, token }),
  }).catch(() => {});
}

/** Sends the chosen video to the person's own TikTok. Returns TikTok's id for checking on it. */
export async function postToTikTok(userId: string, r: TikTokPostRequest): Promise<string> {
  if (!isFalMediaUrl(r.videoUrl)) throw new Error("That video can't be posted from here.");
  const token = await accessToken(userId);

  // Read the whole video first: fal's file host doesn't always say how big it is.
  const file = await fetch(r.videoUrl);
  if (!file.ok || !file.body) throw new Error("We couldn't open that video. Please try again.");
  if (Number(file.headers.get("content-length") ?? 0) > TT_MAX_BYTES) throw new Error("That video is too big to post from here.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const size = bytes.byteLength;
  if (!size) throw new Error("We couldn't open that video. Please try again.");
  if (size > TT_MAX_BYTES) throw new Error("That video is too big to post from here.");
  const type = /^video\/(mp4|quicktime|webm)/.test(file.headers.get("content-type") ?? "") ? file.headers.get("content-type")!.split(";")[0] : "video/mp4";

  const init = await api("/post/publish/video/init/", token, { post_info: postInfo(r), source_info: sourceInfo(size) });
  const publishId = String(init.publish_id ?? "");
  const uploadUrl = String(init.upload_url ?? "");
  if (!publishId || !uploadUrl) throw new Error("TikTok didn't accept the post. Please try again.");

  const put = await fetch(uploadUrl, {
    method: "PUT",
    headers: { "Content-Type": type, "Content-Length": String(size), "Content-Range": `bytes 0-${size - 1}/${size}` },
    body: bytes,
  });
  if (!put.ok) {
    console.error("TikTok upload failed:", put.status, (await put.text().catch(() => "")).slice(0, 300));
    throw new Error("TikTok didn't take the video. Please try again.");
  }
  return publishId;
}

/** Where a post is up to at TikTok. */
export async function postStatus(userId: string, publishId: string): Promise<{ status: string; failReason?: string }> {
  const token = await accessToken(userId);
  const d = await api("/post/publish/status/fetch/", token, { publish_id: publishId });
  return { status: String(d.status ?? ""), failReason: typeof d.fail_reason === "string" ? d.fail_reason : undefined };
}
