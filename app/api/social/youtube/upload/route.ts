import { NextResponse } from "next/server";
import { currentUser, signInNeeded } from "@/lib/accounts/current";
import { uploadToYouTube, youtubeAllowed } from "@/lib/social/youtube";
import { checkPostRequest } from "@/lib/social/youtubeRules";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Uploads one finished video to the person's own YouTube channel. Costs no credits. */
export async function POST(req: Request) {
  const user = await currentUser(req);
  if (!user) return signInNeeded();
  if (!youtubeAllowed(user)) return NextResponse.json({ error: "YouTube posting isn't open yet." }, { status: 403 });
  const check = checkPostRequest(await req.json().catch(() => null));
  if (!check.ok) return NextResponse.json({ error: check.error }, { status: 400 });
  try {
    const id = await uploadToYouTube(user.id, check.req);
    return NextResponse.json({ id, url: `https://youtu.be/${id}` });
  } catch (e) {
    const msg = (e as Error).message;
    if (msg === "reconnect") return NextResponse.json({ error: "Please connect YouTube again.", reconnect: true }, { status: 401 });
    console.error("YouTube upload failed:", msg);
    return NextResponse.json({ error: msg || "YouTube didn't accept the upload. Please try again." }, { status: 502 });
  }
}
