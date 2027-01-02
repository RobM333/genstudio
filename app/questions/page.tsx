import type { Metadata } from "next";
import Link from "next/link";
import { BRAND_LOGO, BRAND_LOGO_SIZE, BRAND_NAME, COPYRIGHT_NOTICE } from "@/lib/appBrand";
import { OFFER, TOTAL_SPOTS } from "@/lib/founding";
import { ALL_QUESTIONS, QUESTION_GROUPS } from "@/lib/questions";
import { faqData, pageMeta } from "@/lib/seo";
import { SEO_PAGES } from "@/lib/seoPages";

// Plain questions and answers about the app. The words live in lib/questions.ts.
export const metadata: Metadata = pageMeta({
  path: "/questions",
  title: `Questions and answers · ${BRAND_NAME}`,
  description: `What ${BRAND_NAME} is, who it's for, what it costs, and how to make product photos and video ads with AI. Short, plain answers.`,
});

export default function QuestionsPage() {
  return (
    <div className="founding">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: faqData(ALL_QUESTIONS) }} />
      <div className="aurora" aria-hidden />
      <header className="founding-top">
        <Link href="/" aria-label={`${BRAND_NAME}: see examples`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="founding-logo founding-logo-named" src={BRAND_LOGO} alt={BRAND_NAME} {...BRAND_LOGO_SIZE} />
        </Link>
      </header>

      <main>
        <section className="founding-hero topic-hero">
          <div className="founding-intro">
            <p className="founding-kicker">Short, plain answers</p>
            <h1>
              Questions <em>and answers</em>
            </h1>
            <p className="founding-lede">What {BRAND_NAME} is, what it costs, and how to make product photos and ads with AI.</p>
          </div>
        </section>

        {QUESTION_GROUPS.map((g) => (
          <section key={g.title} className="founding-section">
            <h2>{g.title}</h2>
            <div className="topic-faq">
              {g.items.map((f) => (
                <div key={f.q}>
                  <h3>{f.q}</h3>
                  <p>{f.a}</p>
                </div>
              ))}
            </div>
          </section>
        ))}

        <div className="founding-cta">
          <Link href="/founding#claim" className="founding-btn">
            <span className="founding-btn-text">
              <strong>Claim your founding spot</strong>
              <span>
                Founding {TOTAL_SPOTS}: {OFFER.freeMonths} month free, {OFFER.freeCredits} credits, no card
              </span>
            </span>
            <span className="founding-btn-arrow" aria-hidden>
              →
            </span>
          </Link>
        </div>
      </main>

      <footer className="founding-foot muted small">
        <nav className="l-foot-guides" aria-label={`More from ${BRAND_NAME}`}>
          <Link href="/">Home</Link>
          {SEO_PAGES.map((p) => (
            <Link key={p.path} href={p.path}>
              {p.name}
            </Link>
          ))}
          <Link href="/checklist">Free photo checklist</Link>
        </nav>
        <Link href="/privacy">Privacy</Link> · <Link href="/terms">Terms</Link> · <Link href="/acceptable-use">Acceptable use</Link>
        <span className="l-foot-legal">{COPYRIGHT_NOTICE}</span>
      </footer>
    </div>
  );
}
