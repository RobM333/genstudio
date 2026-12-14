import { NextResponse } from "next/server";
import { accountsOn } from "@/lib/accounts/config";
import { currentUser, signInNeeded } from "@/lib/accounts/current";
import { feedbackAlertEmail, sendEmail, testerAnswerEmail } from "@/lib/accounts/mail";
import { missionById, USE_WORDS } from "@/lib/missions";
import { cleanFeedback, feedbackCsv, newestFirst, pageName, type CleanFeedback } from "@/lib/testerFeedback";
import { addFeedback, listFeedback } from "@/lib/testerFeedbackStore";

// Feedback from the Founding 100 testers (Rob, 2026-12-04).
// POST: a signed-in tester posts one piece of feedback. Free: no AI is called.
// GET: the owner reads them all (newest first); ?csv=1 downloads a spreadsheet.
// Since 2026-12-14 a post can also be a mission check-in, the end survey or a
// "something broke" report (lib/testerFeedback.ts).

export const dynamic = "force-dynamic";

/** Where the "new feedback" note goes. Change it with FEEDBACK_ALERT_EMAIL in Netlify, or set it to "off". */
const alertTo = () => process.env.FEEDBACK_ALERT_EMAIL?.trim() || "hello@toastyfly.com";

export async function POST(req: Request) {
  const user = await currentUser(req);
  if (accountsOn() && !user) return signInNeeded();
  const body = await req.json().catch(() => null);
  const clean = cleanFeedback(body);
  if (!clean.ok) return NextResponse.json({ error: clean.error }, { status: 400 });
  const { ok: _ok, ...entry } = clean;
  void _ok;
  let saved;
  try {
    saved = await addFeedback({ ...entry, email: user?.email ?? "" }, user?.id ?? "");
  } catch (err) {
    console.error("tester feedback not saved:", (err as Error)?.message);
    return NextResponse.json({ error: "Sorry, that didn't save. Please try again in a moment." }, { status: 500 });
  }
  if (saved === "too-many") return NextResponse.json({ error: "Thanks, that's a lot of feedback for one day! Please send the rest tomorrow." }, { status: 429 });

  // A short note to the team inbox. If it can't be sent, the feedback is still saved.
  const to = alertTo();
  if (accountsOn() && to.toLowerCase() !== "off" && worthAnEmail(entry)) {
    const link = `${new URL(req.url).origin}/admin#feedback`;
    const page = entry.page ? pageName(entry.page) : "";
    const mail =
      entry.kind === "note" || !entry.kind
        ? feedbackAlertEmail({ feature: entry.feature, rating: entry.rating, comment: entry.comment, page, email: saved.email, link })
        : testerAnswerEmail({ ...answerLines(entry, page), email: saved.email, link });
    await sendEmail(to, mail.subject, mail.text, mail.html).catch(() => null);
  }
  return NextResponse.json({ ok: true });
}

/**
 * Mission check-ins only email the team when something went wrong (2 or less
 * out of 5, or "no" to using it for real), so 100 testers doing 4 missions
 * don't bury the inbox. Everything is still on the Owner page.
 */
function worthAnEmail(e: CleanFeedback): boolean {
  if (e.kind !== "mission") return true;
  return (e.rightFirstTime ?? 5) <= 2 || e.useForReal === "no";
}

function answerLines(e: CleanFeedback, page: string): { title: string; lines: string[]; body: string } {
  if (e.kind === "mission") {
    const m = missionById(e.mission!)!;
    return {
      title: `Mission check-in: ${m.short} (${e.rightFirstTime} of 5)`,
      lines: [`Mission: ${m.title}`, `Right first time: ${e.rightFirstTime} of 5`, `Would use it for real: ${e.useForReal ? USE_WORDS[e.useForReal] : "-"}`],
      body: e.whatWrong || "",
    };
  }
  if (e.kind === "survey") {
    return {
      title: "End survey answered",
      lines: [`Price they'd pay: ${e.price || "-"}`, `Tool they'd miss most: ${e.missMost || "-"}`],
      body: [e.almostQuit ? `What almost made them quit: ${e.almostQuit}` : "", e.comment].filter(Boolean).join("\n\n"),
    };
  }
  return {
    title: `Something broke: ${e.feature}`,
    lines: [page ? `They were on: ${page}` : "", e.job ? `Job: ${e.job}` : "", e.device ? `Device: ${e.device}` : ""],
    body: e.comment,
  };
}

export async function GET(req: Request) {
  if (accountsOn()) {
    const user = await currentUser(req);
    if (!user) return signInNeeded();
    if (!user.admin) return NextResponse.json({ error: "Only the owner can see this." }, { status: 403 });
  }
  const list = newestFirst(await listFeedback());
  if (new URL(req.url).searchParams.get("csv")) {
    const day = new Date().toISOString().slice(0, 10);
    return new NextResponse(feedbackCsv(list), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="toastyfly-feedback-${day}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  }
  return NextResponse.json({ feedback: list }, { headers: { "Cache-Control": "no-store" } });
}
