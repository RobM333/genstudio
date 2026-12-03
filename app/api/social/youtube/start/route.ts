import { NextResponse } from "next/server";
import { currentUser, signInNeeded } from "@/lib/accounts/current";
import { authUrl, newState, STATE_COOKIE, youtubeAllowed } from "@/lib/social/youtube";

export const dynamic = "force-dynamic";

/** Sends the person to Google to let ToastyFly upload to their channel. */
export async function GET(req: Request) {
  const user = await currentUser(req);
  if (!user) return signInNeeded();
  if (!youtubeAllowed(user)) return NextResponse.json({ error: "YouTube posting isn't open yet." }, { status: 403 });
  const back = new URL(req.url).searchParams.get("back") ?? "/studio";
  const safeBack = back.startsWith("/") && !back.startsWith("//") ? back.slice(0, 300) : "/studio";
  const state = newState();
  const res = NextResponse.redirect(authUrl(req, state));
  res.cookies.set(STATE_COOKIE, `${state}|${user.id}|${safeBack}`, { httpOnly: true, secure: true, sameSite: "lax", path: "/api/social/youtube", maxAge: 600 });
  return res;
}
