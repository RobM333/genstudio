import { NextResponse } from "next/server";
import { getMode } from "@/lib/config";
import { checkPrompt } from "@/lib/safety";
import { cleanBrand } from "@/lib/brand";
import { AD_LENGTHS, AD_TONES, PLAN_REF_KINDS, adLanguage, type AdBrief, type AdPlan } from "@/lib/adplan";
import { hookInstructions, hookPrompt, hooksWithRules, parseHooks, versionCount } from "@/lib/versions";

export const dynamic = "force-dynamic";

const TIMEOUT_MS = 20000;

// "Make versions" of a finished ad: writes 3 or 5 new openings (scene 1 and its
// line) for the person to read and edit before anything is made. About a tenth
// of a cent per call. Falls back to plain rules.
export async function POST(req: Request) {
  let body: { brief?: Partial<AdBrief>; plan?: AdPlan; count?: number };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Bad request." }, { status: 400 });
  }
  const b = body.brief ?? {};
  const plan = body.plan;
  if (!plan || !Array.isArray(plan.scenes) || !plan.scenes.length) return NextResponse.json({ error: "Open a finished ad first." }, { status: 400 });
  const brief: AdBrief = {
    product: String(b.product ?? "").trim().slice(0, 600),
    audience: String(b.audience ?? "").trim().slice(0, 300),
    seconds: AD_LENGTHS.includes(Number(b.seconds) as 15) ? Number(b.seconds) : 15,
    tone: (AD_TONES as readonly string[]).includes(String(b.tone)) ? String(b.tone) : "Friendly",
    refKinds: Array.isArray(b.refKinds) ? b.refKinds.map(String).filter((k) => PLAN_REF_KINDS.includes(k)).slice(0, 4) : [],
    brand: cleanBrand(b.brand),
    language: adLanguage(b.language),
  };
  const count = versionCount(body.count);
  for (const text of [brief.product, brief.audience]) {
    const s = checkPrompt(text);
    if (text && !s.ok) return NextResponse.json({ error: s.reason, blocked: true }, { status: 422 });
  }

  if (getMode() === "live") {
    try {
      const { askWriter } = await import("@/lib/fal");
      let timer: ReturnType<typeof setTimeout> | undefined;
      const result = (await Promise.race([
        askWriter({
          model: process.env.ENHANCER_MODEL || "google/gemini-2.5-flash",
          system_prompt: hookInstructions(brief, plan, count),
          prompt: hookPrompt(brief, plan),
        }),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error("hook writer timed out")), TIMEOUT_MS);
        }),
      ]).finally(() => clearTimeout(timer))) as { data?: { output?: string } };
      const hooks = parseHooks(result?.data?.output ?? "", plan, count, brief.language);
      if (hooks && hooks.every((h) => [h.visual, h.camera, h.text, h.voice].every((t) => !t || checkPrompt(t).ok))) return NextResponse.json({ hooks, by: "ai" });
    } catch (err) {
      console.warn("hook writer fell back:", (err as Error)?.message);
    }
  }
  return NextResponse.json({ hooks: hooksWithRules(brief, plan, count), by: "rules" });
}
