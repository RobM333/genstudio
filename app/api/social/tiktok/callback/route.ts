import { NextResponse } from "next/server";
import { currentUser, signInNeeded } from "@/lib/accounts/current";
import { cookieFrom } from "@/lib/accounts/session";
import { connectTikTok, STATE_COOKIE, tiktokAllowed } from "@/lib/social/tiktok";

export const dynamic = "force-dynamic";

/** TikTok sends the person back here after they allow (or cancel) access. */
export async function GET(req: Request) {
  const user = await currentUser(req);
  if (!user) return signInNeeded();
  const url = new URL(req.url);
  const [state, userId, back = "/studio"] = (cookieFrom(req.headers.get("cookie"), STATE_COOKIE) ?? "").split("|");
  const done = (result: string) => {
    const to = new URL(back, req.url);
    to.searchParams.set("tiktok", result);
    const res = NextResponse.redirect(to);
    res.cookies.set(STATE_COOKIE, "", { path: "/api/social/tiktok", maxAge: 0 });
    return res;
  };
  if (!state || state !== url.searchParams.get("state") || userId !== user.id || !tiktokAllowed(user)) return done("failed");
  if (url.searchParams.get("error")) return done("cancelled");
  const code = url.searchParams.get("code");
  if (!code) return done("failed");
  try {
    await connectTikTok(req, user.id, code);
    return done("connected");
  } catch (e) {
    console.error("TikTok connect failed:", (e as Error).message);
    return done((e as Error).message.includes("allow ToastyFly") ? "nopost" : "failed");
  }
}
