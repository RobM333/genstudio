import type { Metadata } from "next";
import Founding from "@/components/Founding";
import { pageMeta } from "@/lib/seo";
import { BRAND_NAME, OFFER, TOTAL_SPOTS } from "@/lib/founding";

export const metadata: Metadata = pageMeta({
  path: "/founding",
  title: `Founding ${TOTAL_SPOTS} · ${BRAND_NAME}`,
  description: `Claim one of ${TOTAL_SPOTS} founding spots in ${BRAND_NAME}: 1 month of Creator free, with ${OFFER.freeCredits} credits to create with, and a founding price after that.`,
});

export default function FoundingPage() {
  return <Founding />;
}
