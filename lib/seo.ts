// What search engines and social apps read about each public page.
import type { Metadata } from "next";
import { BRAND_HANDLE, BRAND_NAME, SITE_URL } from "./appBrand";

/** The picture shown when someone shares a link to the site (1200 x 630). */
export const SHARE_IMAGE = {
  url: "/brand/toastyfly-share.jpg",
  width: 1200,
  height: 630,
  alt: `${BRAND_NAME}: AI images, videos and ads for small businesses and creators`,
};

/** Title, description, main address and share preview for one public page. */
export function pageMeta({ path, title, description }: { path: string; title: string; description: string }): Metadata {
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: { type: "website", siteName: BRAND_NAME, url: path, title, description, images: [SHARE_IMAGE] },
    twitter: { card: "summary_large_image", title, description, images: [SHARE_IMAGE.url] },
  };
}

/** The site's name, logo and social accounts, in the format search engines read. */
export function siteData(): string {
  const handle = BRAND_HANDLE;
  return JSON.stringify({
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": `${SITE_URL}/#org`,
        name: BRAND_NAME,
        url: SITE_URL,
        logo: `${SITE_URL}/brand/toastyfly-icon.png`,
        sameAs: [`https://www.instagram.com/${handle.slice(1)}/`, `https://www.youtube.com/${handle}`, `https://www.tiktok.com/${handle}`],
      },
      { "@type": "WebSite", name: BRAND_NAME, url: SITE_URL, publisher: { "@id": `${SITE_URL}/#org` } },
    ],
  });
}

/** Questions and answers in the format search engines and AI assistants read. Only for answers shown on the page itself. */
export function faqData(faq: { q: string; a: string }[]): string {
  return JSON.stringify({
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
  });
}
