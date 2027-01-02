import { NextResponse } from "next/server";
import { finishOpenTo } from "@/lib/finish";
import { popOpenTo } from "@/lib/pop";
import { accountsOn, isAdminEmail } from "@/lib/accounts/config";
import { currentUser, signInNeeded } from "@/lib/accounts/current";
import { deleteAccount, foundingStage, history } from "@/lib/accounts/store";
import { forgetReferrals, referralSummary } from "@/lib/accounts/referrals";
import { publicUser } from "@/lib/accounts/public";
import { SESSION_COOKIE } from "@/lib/accounts/session";
import { disconnectTikTok } from "@/lib/social/tiktok";
import { disconnectYouTube } from "@/lib/social/youtube";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  if (!accountsOn()) return NextResponse.json({ on: false }, { headers: { "Cache-Control": "no-store" } });
  const user = await currentUser(req);
  if (!user) return signInNeeded();
  const withHistory = new URL(req.url).searchParams.get("history") === "1";
  return NextResponse.json(
    {
      on: true,
      user: { ...publicUser(user), pop: popOpenTo({ MAKE_IT_POP: process.env.MAKE_IT_POP }, Boolean(user.admin) || isAdminEmail(user.email)), finish: finishOpenTo({ WORDS_AND_ENDING: process.env.WORDS_AND_ENDING }, Boolean(user.admin) || isAdminEmail(user.email)) },
      history: withHistory ? await history(user.id, 60) : undefined,
      // The account page also shows the invite link and where the free month is.
      referral: withHistory ? await referralSummary(user.email).catch(() => null) : undefined,
      founding: withHistory ? foundingStage(user) : undefined,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

/** Deletes the account and everything saved with it. */
export async function DELETE(req: Request) {
  const user = await currentUser(req);
  if (!user) return signInNeeded();
  const body = (await req.json().catch(() => ({}))) as { confirm?: string };
  if (String(body.confirm ?? "").trim().toUpperCase() !== "DELETE") return NextResponse.json({ error: "Type DELETE to confirm." }, { status: 400 });
  await forgetReferrals(user.email).catch(() => {});
  await disconnectYouTube(user.id).catch(() => {});
  await disconnectTikTok(user.id).catch(() => {});
  await deleteAccount(user.id);
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, "", { httpOnly: true, sameSite: "lax", path: "/", maxAge: 0 });
  return res;
}
