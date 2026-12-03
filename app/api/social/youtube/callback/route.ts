import { NextResponse } from "next/server";
import { currentUser, signInNeeded } from "@/lib/accounts/current";
import { cookieFrom } from "@/lib/accounts/session";
import { connectYouTube, STATE_COOKIE, youtubeAllowed } from "@/lib/social/youtube";

export const dynamic = "force-dynamic";

/** Google sends the person back here after they allow (or cancel) YouTube access. */
export async function GET(req: Request) {
  const user = await currentUser(req);
  if (!user) return signInNeeded();
  const url = new URL(req.url);
  const [state, userId, back = "/studio"] = (cookieFrom(req.headers.get("cookie"), STATE_COOKIE) ?? "").split("|");
  const done = (result: string) => {
    const to = new URL(back, req.url);
    to.searchParams.set("youtube", result);
    const res = NextResponse.redirect(to);
    res.cookies.set(STATE_COOKIE, "", { path: "/api/social/youtube", maxAge: 0 });
    return res;
  };
  if (!state || state !== url.searchParams.get("state") || userId !== user.id || !youtubeAllowed(user)) return done("failed");
  if (url.searchParams.get("error")) return done("cancelled");
  const code = url.searchParams.get("code");
  if (!code) return done("failed");
  try {
    await connectYouTube(req, user.id, code);
    return done("connected");
  } catch (e) {
    console.error("YouTube connect failed:", (e as Error).message);
    return done((e as Error).message.includes("tick the box") ? "noupload" : "failed");
  }
}
