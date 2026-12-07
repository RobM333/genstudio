import { NextResponse } from "next/server";
import { getMode } from "@/lib/config";
import { cleanBrand } from "@/lib/brand";
import { checkPrompt } from "@/lib/safety";
import { payForStep } from "@/lib/accounts/current";
import { CLIP_LENGTHS, momentCount, parsePicks, pickerInstructions, picksWithRules, transcriptForWriter, type ClipLength, type Segment } from "@/lib/clips";
import { WRITER_MODEL } from "@/lib/backups";

export const dynamic = "force-dynamic";

const TIMEOUT_MS = 24000;

// Clip my video: the AI writer reads the long video's transcript and picks the
// best moments for short clips. About half a cent; falls back to simple rules.
export async function POST(req: Request) {
  let body: { segments?: unknown; length?: string; seconds?: number; brand?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Bad request." }, { status: 400 });
  }
  const mode = getMode();
  if (mode === "locked") return NextResponse.json({ error: "Real generation is switched off." }, { status: 403 });
  const length: ClipLength = body.length && body.length in CLIP_LENGTHS ? (body.length as ClipLength) : "medium";
  const segs: Segment[] = (Array.isArray(body.segments) ? body.segments : [])
    .slice(0, 6000)
    .map((s) => {
      const o = (s ?? {}) as Record<string, unknown>;
      return { start: Number(o.start), end: Number(o.end), text: String(o.text ?? "").replace(/\s+/g, " ").trim().slice(0, 600) };
    })
    .filter((s) => Number.isFinite(s.start) && Number.isFinite(s.end) && s.end >= s.start && s.text);
  if (segs.length < 2) return NextResponse.json({ error: "We couldn't hear enough talking in this video to pick moments from." }, { status: 422 });
  const seconds = Math.max(segs[segs.length - 1].end, Number(body.seconds) || 0);
  const count = momentCount(seconds);
  const brand = cleanBrand(body.brand);

  // Signed-in people only (when accounts are on). The listening step was already charged.
  const pay = await payForStep(req, 0, "Finding the best moments");
  if (pay.error) return pay.error;

  if (mode === "live") {
    try {
      const { askWriter } = await import("@/lib/fal");
      let timer: ReturnType<typeof setTimeout> | undefined;
      const result = (await Promise.race([
        askWriter({ model: WRITER_MODEL(), system_prompt: pickerInstructions(length, count, brand), prompt: transcriptForWriter(segs) }),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error("clip picker timed out")), TIMEOUT_MS);
        }),
      ]).finally(() => clearTimeout(timer))) as { data?: { output?: string } };
      const picks = parsePicks(result?.data?.output ?? "", segs, length);
      // The writer's words go on the clip card and the post, so they're checked like any prompt.
      const safe = picks?.filter((m) => [m.title, m.caption].every((t) => !t || checkPrompt(t).ok));
      if (safe && safe.length) return NextResponse.json({ moments: safe.slice(0, count), by: "ai" });
    } catch (err) {
      console.warn("clip picker fell back to rules:", (err as Error)?.message);
    }
  }
  return NextResponse.json({ moments: picksWithRules(segs, length, count), by: "rules" });
}
