import { NextResponse } from "next/server";
import { getMode } from "@/lib/config";
import { cleanBrand } from "@/lib/brand";
import { checkPrompt } from "@/lib/safety";
import { accountsOn, isAdminEmail } from "@/lib/accounts/config";
import { currentUser, signInNeeded } from "@/lib/accounts/current";
import { WRITER_MODEL } from "@/lib/backups";
import { isFalMediaUrl } from "@/lib/models";
import { finishOpenTo, parseSuggested, suggestInstructions, suggestWithRules } from "@/lib/finish";

export const dynamic = "force-dynamic";

const TIMEOUT_MS = 20000;

// Words and ending: the AI writer looks at one frame, then suggests three short
// lines, what the brand does and the light effects. About a cent to us, free to the person; falls back to plain words.
// Only the owner can use it for now (lib/finish.ts, finishOpenTo).
export async function POST(req: Request) {
  let body: { about?: unknown; brand?: unknown; frame?: unknown };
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
    if (!finishOpenTo({ WORDS_AND_ENDING: process.env.WORDS_AND_ENDING }, Boolean(user.admin) || isAdminEmail(user.email))) return NextResponse.json({ error: "Words and ending isn't open yet." }, { status: 403 });
  }
  const about = String(body.about ?? "").replace(/\s+/g, " ").trim().slice(0, 1200);
  const brand = cleanBrand(body.brand);
  // One small frame, so the words and effects suit what is really there.
  const frame = typeof body.frame === "string" && isFalMediaUrl(body.frame) ? body.frame : "";
  if (!about && !frame) return NextResponse.json({ error: "Tell us what the video is about first." }, { status: 400 });
  if (!checkPrompt(about).ok) return NextResponse.json({ error: "Please describe the video in other words." }, { status: 422 });

  if (mode === "live") {
    try {
      const { askLooker, askWriter } = await import("@/lib/fal");
      let timer: ReturnType<typeof setTimeout> | undefined;
      const result = (await Promise.race([
        frame
          ? askLooker({ model: WRITER_MODEL(), system_prompt: suggestInstructions(brand, true), prompt: about ? `Description: ${about}` : "No description was given.", image_urls: [frame] })
          : askWriter({ model: WRITER_MODEL(), system_prompt: suggestInstructions(brand), prompt: about }),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error("finish words timed out")), TIMEOUT_MS);
        }),
      ]).finally(() => clearTimeout(timer))) as { data?: { output?: string } };
      const words = parseSuggested(result?.data?.output ?? "");
      if (words && checkPrompt([...words.lines, words.does].join(". ")).ok) return NextResponse.json({ ...words, by: "ai" });
    } catch (err) {
      console.warn("finish words fell back to rules:", (err as Error)?.message);
    }
  }
  return NextResponse.json({ ...suggestWithRules(brand, about), by: "rules" });
}
