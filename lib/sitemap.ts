import { SITE_URL } from "./appBrand";
import { SEO_PAGES } from "./seoPages";

/** Every public page we want found. Pages behind sign-in don't belong here (see lib/publicPaths.ts). */
export const SITEMAP_PATHS = ["/", "/founding", ...SEO_PAGES.map((p) => p.path), "/questions", "/checklist", "/terms", "/privacy", "/acceptable-use"];

export const sitemapUrls = () => SITEMAP_PATHS.map((p) => ({ url: p === "/" ? SITE_URL : SITE_URL + p }));
