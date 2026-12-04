import { NextResponse } from "next/server";
import { accountsOn } from "@/lib/accounts/config";
import { currentUser, signInNeeded } from "@/lib/accounts/current";
import { feedbackAlertEmail, sendEmail } from "@/lib/accounts/mail";
import { cleanFeedback, feedbackCsv, newestFirst, pageName } from "@/lib/testerFeedback";
import { addFeedback, listFeedback } from "@/lib/testerFeedbackStore";

// Feedback from the Founding 100 testers (Rob, 2026-12-04).
// POST: a signed-in tester posts one piece of feedback. Free: no AI is called.
// GET: the owner reads them all (newest first); ?csv=1 downloads a spreadsheet.

export const dynamic = "force-dynamic";

/** Where the "new feedback" note goes. Change it with FEEDBACK_ALERT_EMAIL in Netlify, or set it to "off". */
const alertTo = () => process.env.FEEDBACK_ALERT_EMAIL?.trim() || "hello@toastyfly.com";

export async function POST(req: Request) {
  const user = await currentUser(req);
  if (accountsOn() && !user) return signInNeeded();
  const body = await req.json().catch(() => null);
  const clean = cleanFeedback(body);
  if (!clean.ok) return NextResponse.json({ error: clean.error }, { status: 400 });
  const entry = { feature: clean.feature, rating: clean.rating, comment: clean.comment, page: clean.page };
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
  if (accountsOn() && to.toLowerCase() !== "off") {
    const mail = feedbackAlertEmail({ ...entry, page: entry.page ? pageName(entry.page) : "", email: saved.email, link: `${new URL(req.url).origin}/admin#feedback` });
    await sendEmail(to, mail.subject, mail.text, mail.html).catch(() => null);
  }
  return NextResponse.json({ ok: true });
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
