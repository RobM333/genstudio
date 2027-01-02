import { llmsText } from "@/lib/llms";

// A plain summary of the site for AI assistants. The words live in lib/llms.ts.
export const dynamic = "force-static";

export function GET() {
  return new Response(llmsText(), { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
