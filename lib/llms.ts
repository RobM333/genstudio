// The words of /llms.txt: a plain summary of the site for AI assistants
// (format: https://llmstxt.org). Built from the same lists as the pages, so the
// two can't say different things. Nobody promises that assistants read it.

import { BRAND_HANDLE, BRAND_NAME, SITE_URL } from "./appBrand";
import { TOOLS } from "./help";
import { ALL_QUESTIONS, SUMMARY } from "./questions";
import { SEO_PAGES } from "./seoPages";

export function llmsText(): string {
  const tools = TOOLS.filter((t) => !["gallery", "pricing"].includes(t.place));
  return [
    `# ${BRAND_NAME}`,
    `> ${SUMMARY}`,
    `## What it makes\n\n${tools.map((t) => `- ${t.name}: ${t.plain}`).join("\n")}`,
    `## Questions and answers\n\n${ALL_QUESTIONS.slice(1).map((f) => `### ${f.q}\n\n${f.a}`).join("\n\n")}`,
    `## Pages\n\n${[
      `- [Home](${SITE_URL}): examples and how it works`,
      `- [Founding members](${SITE_URL}/founding): the current offer and how to join`,
      `- [Questions and answers](${SITE_URL}/questions): what it is, what it costs, how product photos work`,
      ...SEO_PAGES.map((p) => `- [${p.name}](${SITE_URL}${p.path}): ${p.description}`),
      `- [Free photo checklist](${SITE_URL}/checklist): the 5 phone photos every product needs`,
      `- [Terms](${SITE_URL}/terms)`,
      `- [Privacy](${SITE_URL}/privacy)`,
    ].join("\n")}`,
    `## Contact\n\n- Email: hello@toastyfly.com\n- Instagram, TikTok and YouTube: ${BRAND_HANDLE}`,
  ].join("\n\n") + "\n";
}
