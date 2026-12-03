import { NextResponse } from "next/server";
import { currentUser, signInNeeded } from "@/lib/accounts/current";
import { creatorInfo, postToTikTok, tiktokAllowed } from "@/lib/social/tiktok";
import { checkPostRequest } from "@/lib/social/tiktokRules";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Sends one finished video to the person's own TikTok. Costs no credits. */
export async function POST(req: Request) {
  const user = await currentUser(req);
  if (!user) return signInNeeded();
  if (!tiktokAllowed(user)) return NextResponse.json({ error: "TikTok posting isn't open yet." }, { status: 403 });
  const body = await req.json().catch(() => null);
  try {
    // The account's settings are checked again right before posting.
    const check = checkPostRequest(body, await creatorInfo(user.id));
    if (!check.ok) return NextResponse.json({ error: check.error }, { status: 400 });
    const publishId = await postToTikTok(user.id, check.req);
    return NextResponse.json({ publishId });
  } catch (e) {
    const msg = (e as Error).message;
    if (msg === "reconnect") return NextResponse.json({ error: "Please connect TikTok again.", reconnect: true }, { status: 401 });
    console.error("TikTok post failed:", msg);
    return NextResponse.json({ error: msg || "TikTok didn't accept the post. Please try again." }, { status: 502 });
  }
}
