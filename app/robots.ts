import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/appBrand";

// Tells search engines which addresses to skip and where the list of pages is.
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: "/", disallow: "/api/" }, sitemap: `${SITE_URL}/sitemap.xml` };
}
