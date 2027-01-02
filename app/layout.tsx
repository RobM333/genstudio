import type { Metadata, Viewport } from "next";
import "./globals.css";
import { BRAND_NAME, SITE_URL } from "@/lib/appBrand";
import { SHARE_IMAGE } from "@/lib/seo";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: BRAND_NAME,
  applicationName: BRAND_NAME,
  description: "Create images and videos with the best AI models, in one place.",
  openGraph: { siteName: BRAND_NAME, images: [SHARE_IMAGE] },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = { themeColor: "#0b0b10" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
