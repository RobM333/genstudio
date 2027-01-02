import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { WALL } from "../lib/landing";
import { isPublicPath } from "../lib/publicPaths";
import robots from "../app/robots";
import { llmsText } from "../lib/llms";
import { ALL_QUESTIONS } from "../lib/questions";
import { faqData, pageMeta, SHARE_IMAGE, siteData } from "../lib/seo";
import { SEO_PAGES } from "../lib/seoPages";
import { SITEMAP_PATHS } from "../lib/sitemap";

// Everything we ask search engines to visit opens without signing in, and has a page.
for (const p of SITEMAP_PATHS) {
  assert.ok(isPublicPath(p), `${p} is in the sitemap but behind sign-in`);
  assert.ok(existsSync(`app${p === "/" ? "" : p}/page.tsx`), `${p} has no page`);
}
assert.ok(isPublicPath("/robots.txt") && isPublicPath("/sitemap.xml"));
assert.ok(!SITEMAP_PATHS.includes("/pricing"), "pricing stays behind sign-in until Rob says so");

// Each topic page is complete, short enough for search results, and keeps our promises honest.
for (const p of SEO_PAGES) {
  assert.ok(p.title.length <= 60, `${p.path} title is ${p.title.length} long`);
  assert.ok(p.description.length <= 160, `${p.path} description is ${p.description.length} long`);
  for (const e of p.examples) assert.ok(WALL.some((w) => w.src.startsWith(`/showcase/${e}.`)), `${p.path}: no example ${e}`);
  assert.ok(!/perfect|beginner|no wasted|guarantee|runway|higgsfield|canva|\$\d/i.test(JSON.stringify(p)), p.path);
}
assert.equal(new Set(SEO_PAGES.map((p) => p.title)).size, SEO_PAGES.length);

assert.equal(pageMeta(SEO_PAGES[0]).alternates?.canonical, SEO_PAGES[0].path);
assert.ok(existsSync(`public${SHARE_IMAGE.url}`), "the share picture is missing");
assert.equal(JSON.parse(siteData())["@graph"].length, 2);

// Questions page and the summary for AI assistants: open to everyone, honest, and saying the same thing.
assert.ok(isPublicPath("/llms.txt") && existsSync("app/llms.txt/route.ts"));
const llms = llmsText();
assert.ok(llms.startsWith("# ToastyFly\n\n> "));
for (const f of ALL_QUESTIONS) assert.ok(llms.includes(f.a), `llms.txt is missing: ${f.q}`);
for (const p of SEO_PAGES) assert.ok(llms.includes(p.path), p.path);
assert.ok(!/perfect|beginner|no wasted|guarantee|runway|higgsfield|canva|undefined/i.test(llms));
assert.ok(!llms.includes("/pricing"), "pricing stays behind sign-in until Rob says so");
assert.equal(JSON.parse(faqData(ALL_QUESTIONS)).mainEntity.length, ALL_QUESTIONS.length);

// The AI assistants' readers are let in, but kept out of the app's own requests.
const rules = [robots().rules].flat();
const named = rules.find((r) => Array.isArray(r.userAgent));
for (const bot of ["OAI-SearchBot", "Claude-SearchBot", "PerplexityBot"]) assert.ok(named?.userAgent?.includes(bot), bot);
assert.ok(rules.every((r) => r.allow === "/" && r.disallow === "/api/"));
console.log("seo tests passed");
