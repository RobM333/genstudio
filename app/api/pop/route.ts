import { NextResponse } from "next/server";
import { getMode } from "@/lib/config";
import { cleanBrand } from "@/lib/brand";
import { checkPrompt } from "@/lib/safety";
import { accountsOn, isAdminEmail } from "@/lib/accounts/config";
import { currentUser, signInNeeded } from "@/lib/accounts/current";
import { WRITER_MODEL } from "@/lib/backups";
import { FEELS, linesForWriter, MAX_POP_SECONDS, parsePlan, planWithRules, popInstructions, popOpenTo, type Feel } from "@/lib/pop";

export const dynamic = "force-dynamic";

const TIMEOUT_MS = 24000;

// Make it pop: the AI writer reads what was said and picks the opening line,
// the zooms and the music. About half a cent; falls back to simple rules.
// Only the owner can use it for now (lib/pop.ts, popOpenTo).
export async function POST(req: Request) {
  let body: { phrases?: unknown; seconds?: number; feel?: string; brand?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Bad request." }, { status: 400 });
  }
  const mode = getMode();
  if (mode === "locked") return NextResponse.json({ error: "Real generation is switched off." }, { status: 403 });
  if (accountsOn()) {
    const user = await currentUser(req);
    if (!user) return signInNeeded();
    if (!popOpenTo({ MAKE_IT_POP: process.env.MAKE_IT_POP }, Boolean(user.admin) || isAdminEmail(user.email))) return NextResponse.json({ error: "Make it pop isn't open yet." }, { status: 403 });
  }
  const feel: Feel = body.feel && Object.hasOwn(FEELS, body.feel) ? (body.feel as Feel) : "punchy";
  const phrases = (Array.isArray(body.phrases) ? body.phrases : [])
    .slice(0, 400)
    .map((p) => {
      const o = (p ?? {}) as Record<string, unknown>;
      return { start: Number(o.start), end: Number(o.end), text: String(o.text ?? "").replace(/\s+/g, " ").trim().slice(0, 300) };
    })
    .filter((p) => Number.isFinite(p.start) && Number.isFinite(p.end) && p.end >= p.start && p.text);
  if (!phrases.length) return NextResponse.json({ error: "We couldn't hear any talking in this video." }, { status: 422 });
  const seconds = Math.min(MAX_POP_SECONDS, Math.max(phrases[phrases.length - 1].end, Number(body.seconds) || 0));

  if (mode === "live") {
    try {
      const { askWriter } = await import("@/lib/fal");
      let timer: ReturnType<typeof setTimeout> | undefined;
      const result = (await Promise.race([
        askWriter({ model: WRITER_MODEL(), system_prompt: popInstructions(feel, seconds, cleanBrand(body.brand)), prompt: linesForWriter(phrases) }),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error("pop plan timed out")), TIMEOUT_MS);
        }),
      ]).finally(() => clearTimeout(timer))) as { data?: { output?: string } };
      const plan = parsePlan(result?.data?.output ?? "", phrases, seconds, feel);
      // The writer's words go on screen, so they're checked like any prompt.
      if (plan && checkPrompt(plan.hook).ok && checkPrompt(plan.music).ok) return NextResponse.json({ plan });
    } catch (err) {
      console.warn("pop plan fell back to rules:", (err as Error)?.message);
    }
  }
  return NextResponse.json({ plan: planWithRules(phrases, seconds, feel) });
}
