import { NextResponse } from "next/server";
import { getMode } from "@/lib/config";
import { isFalMediaUrl } from "@/lib/models";
import { checkPrompt } from "@/lib/safety";
import { IMAGE_ANALYZER } from "@/lib/analyze";
import { fal, submitCheck } from "@/lib/fal";
import { lookInstructions, parseLook, peopleInstructions } from "@/lib/postpack";
import { WRITER_MODEL } from "@/lib/backups";

export const dynamic = "force-dynamic";

// One post becomes ten: the quick look (about a cent). It finds what must stay
// in view when the post is cropped to other shapes, and writes the words to
// post with it. POST starts it, GET checks on it, like /api/analyze.
export async function POST(req: Request) {
  let body: { url?: string; prompt?: string; kind?: string; find?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Bad request." }, { status: 400 });
  }
  const url = String(body.url ?? "");
  const kind = body.kind === "video" ? "video" : "image";
  const prompt = String(body.prompt ?? "").trim().slice(0, 2000) || "A social media post";
  if (!url) return NextResponse.json({ error: "Bad request." }, { status: 400 });
  if (!checkPrompt(prompt).ok) return NextResponse.json({ error: "This post can't be used." }, { status: 422 });

  const mode = getMode();
  if (mode === "demo") {
    await new Promise((r) => setTimeout(r, 800));
    return NextResponse.json({
      status: "COMPLETED",
      demo: true,
      look: {
        box: { x0: 0.3, y0: 0.2, x1: 0.7, y1: 0.8 },
        words: {
          hook: "Demo mode: your hook line goes here",
          caption: "Demo mode: in live mode, a friendly caption written for your post goes here.",
          hashtags: ["smallbusiness", "madewithtoastyfly", "newpost"],
          title: "Demo mode: your title",
        },
      },
    });
  }
  if (mode === "locked") return NextResponse.json({ error: "Real generation is switched off." }, { status: 403 });
  if (!isFalMediaUrl(url)) return NextResponse.json({ error: "Only results made in ToastyFly can be used." }, { status: 400 });
  try {
    const { request_id } = await submitCheck(IMAGE_ANALYZER, { model: WRITER_MODEL(), prompt: body.find === "people" ? peopleInstructions() : lookInstructions(prompt, kind), image_urls: [url] });
    return NextResponse.json({ status: "IN_QUEUE", requestId: request_id });
  } catch (err) {
    console.error("postpack look submit failed", err);
    return NextResponse.json({ error: "Couldn't start the quick look. Please try again." }, { status: 502 });
  }
}

export async function GET(req: Request) {
  const requestId = new URL(req.url).searchParams.get("requestId") ?? "";
  if (!/^[\w-]{8,100}$/.test(requestId)) return NextResponse.json({ error: "Bad request." }, { status: 400 });
  if (getMode() !== "live") return NextResponse.json({ error: "Real generation is not switched on." }, { status: 403 });
  try {
    const status = await fal.queue.status(IMAGE_ANALYZER, { requestId });
    if (status.status !== "COMPLETED") return NextResponse.json({ status: status.status });
    const result = await fal.queue.result(IMAGE_ANALYZER, { requestId });
    const output = String((result.data as { output?: string })?.output ?? "");
    const look = parseLook(output);
    // A box we couldn't read falls back to the middle; log what came back so the reader can be taught it.
    const unread = !look || (look.box.x0 === 0.2 && look.box.y0 === 0.15 && look.box.x1 === 0.8 && look.box.y1 === 0.85);
    if (unread) console.warn("postpack look: no box read", output.slice(0, 400));
    // Without a usable answer the versions are still made: crops from the middle, and no words.
    return NextResponse.json({ status: "COMPLETED", look, ...(unread ? { unread: output.slice(0, 600) } : {}) });
  } catch (err) {
    console.error("postpack look failed", err);
    return NextResponse.json({ status: "COMPLETED", look: null });
  }
}
