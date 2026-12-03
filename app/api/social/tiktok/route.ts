import { NextResponse } from "next/server";
import { currentUser, signInNeeded } from "@/lib/accounts/current";
import { disconnectTikTok, getTikTokLink, tiktokAllowed } from "@/lib/social/tiktok";

export const dynamic = "force-dynamic";

/** Whether TikTok posting is open to this person and whether their TikTok is connected. */
export async function GET(req: Request) {
  const user = await currentUser(req);
  if (!user) return signInNeeded();
  if (!tiktokAllowed(user)) return NextResponse.json({ open: false });
  const link = await getTikTokLink(user.id);
  return NextResponse.json({ open: true, connected: !!link }, { headers: { "Cache-Control": "no-store" } });
}

/** Disconnect: deletes the saved token and cancels it at TikTok. */
export async function DELETE(req: Request) {
  const user = await currentUser(req);
  if (!user) return signInNeeded();
  await disconnectTikTok(user.id);
  return NextResponse.json({ ok: true });
}
