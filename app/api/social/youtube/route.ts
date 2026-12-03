import { NextResponse } from "next/server";
import { currentUser, signInNeeded } from "@/lib/accounts/current";
import { disconnectYouTube, getYouTubeLink, youtubeAllowed } from "@/lib/social/youtube";

export const dynamic = "force-dynamic";

/** Whether YouTube posting is open to this person and which Google account is connected. */
export async function GET(req: Request) {
  const user = await currentUser(req);
  if (!user) return signInNeeded();
  if (!youtubeAllowed(user)) return NextResponse.json({ open: false });
  const link = await getYouTubeLink(user.id);
  return NextResponse.json({ open: true, connected: !!link, email: link?.email && !link.email.endsWith("@pages.plusgoogle.com") ? link.email : null }, { headers: { "Cache-Control": "no-store" } });
}

/** Disconnect: deletes the saved token and cancels it at Google. */
export async function DELETE(req: Request) {
  const user = await currentUser(req);
  if (!user) return signInNeeded();
  await disconnectYouTube(user.id);
  return NextResponse.json({ ok: true });
}
