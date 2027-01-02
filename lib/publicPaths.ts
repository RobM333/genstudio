// Pages anyone can open without the app password. Only add pages that can't
// spend AI credit. The owner's sign-up download (/api/founding/list) stays private.
const PUBLIC_PATHS = new Set(["/", "/founding", "/checklist", "/ai-product-photos", "/ai-product-photos-for-etsy", "/ai-product-photos-for-amazon", "/ai-product-photos-for-shopify", "/change-product-photo-background", "/how-to-take-product-photos-with-your-phone", "/ai-video-ads", "/ai-tools-for-creators", "/questions", "/robots.txt", "/llms.txt", "/sitemap.xml", "/api/founding", "/privacy", "/terms", "/acceptable-use", "/data-deletion", "/__forms.html", "/icon.svg", "/google5320f74b0c219ef2.html", "/tiktok1RRIHUxnG3QhhYSpyYeNNHt6yUPP5758.txt"]);

// With accounts on, the sign-in page and its two steps are public too (they can't spend credit).
const SIGN_IN_PATHS = new Set(["/signin", "/api/auth/start", "/api/auth/verify", "/api/auth/signout"]);

// The daily jobs' own addresses. They check their own key; the health check spends at most a tiny AI writer question.
const CRON_PATHS = new Set(["/api/cron/founding", "/api/cron/health"]);

export function isCronPath(pathname: string): boolean {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  return CRON_PATHS.has(path);
}

export function isSignInPath(pathname: string): boolean {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  return SIGN_IN_PATHS.has(path);
}

export function isPublicPath(pathname: string): boolean {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  return PUBLIC_PATHS.has(path);
}
