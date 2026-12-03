import { NextResponse } from "next/server";
import { currentUser, signInNeeded } from "@/lib/accounts/current";
import { creatorInfo, tiktokAllowed } from "@/lib/social/tiktok";

export const dynamic = "force-dynamic";

/** The connected TikTok account's latest settings, loaded each time the post screen opens. */
export async function GET(req: Request) {
  const user = await currentUser(req);
  if (!user) return signInNeeded();
  if (!tiktokAllowed(user)) return NextResponse.json({ error: "TikTok posting isn't open yet." }, { status: 403 });
  try {
    return NextResponse.json(await creatorInfo(user.id), { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    const msg = (e as Error).message;
    if (msg === "reconnect") return NextResponse.json({ error: "Please connect TikTok again.", reconnect: true }, { status: 401 });
    return NextResponse.json({ error: msg }, { status: 502 });
  }
}
