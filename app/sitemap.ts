import type { MetadataRoute } from "next";
import { sitemapUrls } from "@/lib/sitemap";

export default function sitemap(): MetadataRoute.Sitemap {
  return sitemapUrls();
}
