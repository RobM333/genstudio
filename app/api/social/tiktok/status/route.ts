import { NextResponse } from "next/server";
import { currentUser, signInNeeded } from "@/lib/accounts/current";
import { postStatus, tiktokAllowed } from "@/lib/social/tiktok";
import { statusNote } from "@/lib/social/tiktokRules";

export const dynamic = "force-dynamic";

/** Where a TikTok post is up to, so the screen can tell the person. */
export async function GET(req: Request) {
  const user = await currentUser(req);
  if (!user) return signInNeeded();
  if (!tiktokAllowed(user)) return NextResponse.json({ error: "TikTok posting isn't open yet." }, { status: 403 });
  const id = new URL(req.url).searchParams.get("id") ?? "";
  if (!id || id.length > 64) return NextResponse.json({ error: "Missing post id." }, { status: 400 });
  try {
    const s = await postStatus(user.id, id);
    return NextResponse.json(statusNote(s.status, s.failReason), { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}
