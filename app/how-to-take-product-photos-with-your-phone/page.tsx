import type { Metadata } from "next";
import TopicPage from "@/components/TopicPage";
import { pageMeta } from "@/lib/seo";
import { topicPage } from "@/lib/seoPages";

const page = topicPage("/how-to-take-product-photos-with-your-phone");

export const metadata: Metadata = pageMeta(page);

export default function Page() {
  return <TopicPage page={page} />;
}
