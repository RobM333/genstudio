import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/appBrand";

/**
 * AI assistants' readers, named so it's clear they're welcome (Rob, 2027-01-02:
 * get ToastyFly picked up by Claude, ChatGPT and the rest). The "*" rule already
 * lets them in; this keeps them in if that rule is ever tightened.
 * Names from each company's crawler notes, January 2027.
 */
export const AI_READERS = [
  "OAI-SearchBot", // ChatGPT search
  "ChatGPT-User", // ChatGPT opening a page for someone
  "GPTBot", // OpenAI training
  "Claude-SearchBot", // Claude search
  "Claude-User", // Claude opening a page for someone
  "ClaudeBot", // Anthropic training
  "PerplexityBot",
  "Perplexity-User",
  "Google-Extended", // Gemini
  "Applebot-Extended", // Apple Intelligence
];

// Tells search engines and AI assistants which addresses to skip and where the list of pages is.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: "*", allow: "/", disallow: "/api/" },
      { userAgent: AI_READERS, allow: "/", disallow: "/api/" },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
