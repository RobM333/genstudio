import type { Metadata } from "next";
import Landing from "@/components/Landing";
import { BRAND_LINE, BRAND_NAME } from "@/lib/appBrand";
import { pageMeta, siteData } from "@/lib/seo";
import { accountsOn } from "@/lib/accounts/config";

// The public landing page: a wall of real results first. The studio itself
// moved to /studio (behind sign-in, or the app password before accounts).
export const metadata: Metadata = pageMeta({
  path: "/",
  title: `AI image and video generator for creators · ${BRAND_NAME}`,
  description: `${BRAND_LINE}. ${BRAND_NAME} checks each result before you see it, and shows an estimated price first.`,
});

export default function Home() {
  // Invited members get a "Sign in" link once accounts are switched on.
  return (
    <>
      {/* Tells search engines the site's name, logo and social accounts. */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: siteData() }} />
      <Landing signIn={accountsOn()} />
    </>
  );
}
