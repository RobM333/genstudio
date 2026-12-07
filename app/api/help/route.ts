import { NextResponse } from "next/server";
import { getMode } from "@/lib/config";
import { checkPrompt } from "@/lib/safety";
import { DAILY_HELP_LIMIT, HELP_MAX_QUESTION, HELP_SORRY, helpGuide, offlineAnswer, parseHelp, type HelpTurn } from "@/lib/help";
import { formatCost, getModel, MODELS, estimateCost } from "@/lib/models";
import { AD_PRICES, checkCost, sceneCount } from "@/lib/adplan";
import { WRITER_MODEL } from "@/lib/backups";

export const dynamic = "force-dynamic";

const TIMEOUT_MS = 15000;

// Toasty the helper: answers "how do I..." questions from the help guide.
// About a tenth to half a cent per question, paid by us (no credits taken).
// Each signed-in person gets DAILY_HELP_LIMIT questions a day; after that, simple rules answer.
export async function POST(req: Request) {
  let body: { question?: unknown; page?: unknown; history?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Bad request." }, { status: 400 });
  }
  const question = String(body.question ?? "").trim().slice(0, HELP_MAX_QUESTION);
  const page = String(body.page ?? "home").replace(/[^a-z]/gi, "").slice(0, 20) || "home";
  if (!question) return NextResponse.json({ error: "Ask me something first." }, { status: 400 });
  const history = (Array.isArray(body.history) ? body.history : [])
    .slice(-6)
    .map((t) => {
      const o = (t ?? {}) as Record<string, unknown>;
      return { role: o.role === "toasty" ? "toasty" : "user", text: String(o.text ?? "").slice(0, 600) } as HelpTurn;
    })
    .filter((t) => t.text);

  const safe = checkPrompt(question);
  if (!safe.ok) {
    return NextResponse.json({ answer: "That's not something ToastyFly can help make. Ask me anything else about the studio, though." });
  }

  const rule = offlineAnswer(question);
  if (rule.answer.startsWith("No famous")) return NextResponse.json({ ...rule, by: "rules" });
  if (getMode() !== "live") return NextResponse.json({ ...offlineAnswer(question), by: "rules" });
  if (!(await withinDailyLimit(req))) return NextResponse.json({ ...offlineAnswer(question), by: "rules" });

  try {
    const { askWriter } = await import("@/lib/fal");
    const convo = history.map((t) => `${t.role === "toasty" ? "Toasty" : "Person"}: ${t.text}`).join("\n");
    let timer: ReturnType<typeof setTimeout> | undefined;
    const result = (await Promise.race([
      askWriter({
        model: WRITER_MODEL(),
        system_prompt: helpGuide(prices(), page),
        prompt: `${convo ? `Earlier in this chat:\n${convo}\n\n` : ""}The person asks: ${question}`,
      }),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("help timed out")), TIMEOUT_MS);
      }),
    ]).finally(() => clearTimeout(timer))) as { data?: { output?: string } };
    const reply = parseHelp(result?.data?.output ?? "");
    if (reply) return NextResponse.json({ ...reply, by: "ai" });
  } catch (err) {
    console.warn("help couldn't answer:", (err as Error)?.message);
  }
  // A famous-person question gets the clear "no"; anything else gets an honest "couldn't answer", never a guess.
  return NextResponse.json({ ...(rule.go === undefined && !rule.answer.startsWith("Good question") ? rule : HELP_SORRY), by: "rules" });
}

function prices() {
  const img = MODELS.filter((m) => m.kind === "image").map((m) => estimateCost(m));
  const cheapVideo = getModel("fal-ai/minimax/hailuo-02/standard/text-to-video");
  const goodVideo = getModel("fal-ai/kling-video/v2.5-turbo/pro/text-to-video");
  const low = (usd: number) => formatCost(usd).split("–")[0];
  const high = (usd: number) => formatCost(usd).split("–").pop();
  const n = sceneCount(15);
  const ad = n * (AD_PRICES.scene + AD_PRICES.picture) + 0.1 + checkCost(n); // the same sum Create shows for a 15-second ad
  return {
    image: `${Math.min(...img) < 0.01 ? "under 1 cent" : `about ${low(Math.min(...img))}`} to ${high(Math.max(...img))}`,
    video: cheapVideo && goodVideo ? `about ${low(estimateCost(cheapVideo, 5))} to ${high(estimateCost(goodVideo, 5))}` : "about $0.25 to $0.60",
    ad: `about ${formatCost(ad).replace("–", " to ")}`,
  };
}

/** Counts today's questions for the signed-in person. With accounts off, the app password already guards it. */
async function withinDailyLimit(req: Request): Promise<boolean> {
  try {
    const { accountsOn } = await import("@/lib/accounts/config");
    if (!accountsOn()) return true;
    const { currentUser } = await import("@/lib/accounts/current");
    const user = await currentUser(req);
    if (!user) return false;
    const { kv } = await import("@/lib/accounts/kv");
    const store = await kv();
    const key = `help/${user.id}/${new Date().toISOString().slice(0, 10)}`;
    const used = (await store.get<number>(key)) ?? 0;
    if (used >= DAILY_HELP_LIMIT) return false;
    await store.set(key, used + 1);
    return true;
  } catch {
    return true;
  }
}
