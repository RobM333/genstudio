import { NextResponse } from "next/server";
import { getMode } from "@/lib/config";
import { checkPrompt } from "@/lib/safety";
import { safeFetch } from "@/lib/safefetch";
import { brandReadInstructions, parseBrandGuess, readBrandPage, type BrandGuess } from "@/lib/brandbrain";
import { WRITER_MODEL } from "@/lib/backups";

export const dynamic = "force-dynamic";

const TIMEOUT_MS = 15000;

// Brand brain: "Learn my brand from my website". Reading the page is free
// (no AI): name, colours, description. When the app is live, a small AI step
// (about a tenth of a cent) suggests the style, tone, audience and music feel
// from the page's words. Nothing is saved here: the browser shows what was
// found and the user chooses what to keep.
export async function POST(req: Request) {
  let body: { url?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Bad request." }, { status: 400 });
  }
  if (getMode() === "locked") return NextResponse.json({ error: "Real generation is switched off." }, { status: 403 });
  const raw = String(body.url ?? "").trim().slice(0, 500);
  if (!raw) return NextResponse.json({ error: "Type your website first, like glowcandles.com." }, { status: 400 });
  let site;
  try {
    const page = await safeFetch(/^https?:\/\//i.test(raw) ? raw.replace(/^http:/i, "https:") : `https://${raw}`, { maxBytes: 1_500_000, accept: "text/html,application/xhtml+xml" });
    if (!/html|xml/i.test(page.type)) return NextResponse.json({ error: "That link isn't a web page." }, { status: 400 });
    site = readBrandPage(new TextDecoder().decode(page.bytes), page.url);
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message || "That website couldn't be opened." }, { status: 400 });
  }
  if (!site.name && !site.description && !site.colors.length) return NextResponse.json({ error: "We couldn't read much on that page. You can fill in the boxes yourself." }, { status: 422 });
  const name = site.name && checkPrompt(site.name).ok ? site.name : undefined;
  const description = site.description && checkPrompt(site.description).ok ? site.description : undefined;

  let guess: BrandGuess | null = null;
  if (getMode() === "live" && site.text.length > 40) {
    try {
      const { askWriter } = await import("@/lib/fal");
      let timer: ReturnType<typeof setTimeout> | undefined;
      const result = (await Promise.race([
        askWriter({ model: WRITER_MODEL(), system_prompt: brandReadInstructions(), prompt: `Website text:\n${site.text}` }),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error("brand read timed out")), TIMEOUT_MS);
        }),
      ]).finally(() => clearTimeout(timer))) as { data?: { output?: string } };
      guess = parseBrandGuess(result?.data?.output ?? "");
    } catch (err) {
      console.warn("brand read fell back to the page only:", (err as Error)?.message);
    }
  }
  return NextResponse.json({
    found: {
      name,
      colors: site.colors,
      business: guess?.business || description?.slice(0, 160),
      style: guess?.style,
      tone: guess?.tone,
      audience: guess?.audience,
      music: guess?.music,
      website: site.name || site.description ? raw.replace(/^https?:\/\//i, "").replace(/\/$/, "").slice(0, 80) : undefined,
    },
    by: guess ? "ai" : "page",
  });
}
