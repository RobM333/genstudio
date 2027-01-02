import Link from "next/link";
import { BRAND_LOGO, BRAND_LOGO_SIZE, BRAND_NAME, COPYRIGHT_NOTICE } from "@/lib/appBrand";
import { OFFER, TOTAL_SPOTS } from "@/lib/founding";
import { faqData } from "@/lib/seo";
import { WALL, type WallItem } from "@/lib/landing";
import { SEO_PAGES, type TopicPage as Topic } from "@/lib/seoPages";

// One public page about a topic people search for. The words live in lib/seoPages.ts.

export default function TopicPage({ page }: { page: Topic }) {
  const [first, ...rest] = page.examples.map((name) => WALL.find((w) => w.src.startsWith(`/showcase/${name}.`))).filter((w): w is WallItem => !!w);
  return (
    <div className="founding">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: faqData(page.faq) }} />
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
            <p className="founding-kicker">{page.kicker}</p>
            <h1>
              {page.h1} <em>{page.h1em}</em>
            </h1>
            <p className="founding-lede">{page.lede}</p>
            <ClaimButton />
          </div>
          {first ? <Shot item={first} big /> : null}
        </section>

        <section className="founding-section">
          <h2>{page.stepsTitle}</h2>
          <ol className="l-product-steps topic-steps">
            {page.steps.map((s) => (
              <li key={s.title}>
                <span>
                  <strong>{s.title}</strong>
                  {s.text}
                </span>
              </li>
            ))}
          </ol>
        </section>

        <section className="founding-section">
          <h2>{page.pointsTitle}</h2>
          <div className="founding-perks">
            {page.points.map((p) => (
              <div key={p.title} className="founding-perk">
                <h3>{p.title}</h3>
                <p className="muted">{p.text}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="founding-section">
          <h2>Made with {BRAND_NAME}</h2>
          <p className="muted">These examples, and the one at the top, were made in the app from a written description.</p>
          <div className="founding-gallery">
            {rest.map((item) => (
              <Shot key={item.src} item={item} />
            ))}
          </div>
        </section>

        <section className="founding-section">
          <h2>Questions people ask</h2>
          <div className="topic-faq">
            {page.faq.map((f) => (
              <div key={f.q}>
                <h3>{f.q}</h3>
                <p>{f.a}</p>
              </div>
            ))}
          </div>
        </section>

        <div className="founding-cta">
          <ClaimButton />
        </div>
      </main>

      <footer className="founding-foot muted small">
        <nav className="l-foot-guides" aria-label="More from ToastyFly">
          <Link href="/">Home</Link>
          {SEO_PAGES.filter((p) => p.path !== page.path).map((p) => (
            <Link key={p.path} href={p.path}>
              {p.name}
            </Link>
          ))}
          <Link href="/questions">Questions and answers</Link>
          <Link href="/checklist">Free photo checklist</Link>
        </nav>
        <Link href="/privacy">Privacy</Link> · <Link href="/terms">Terms</Link> · <Link href="/acceptable-use">Acceptable use</Link>
        <span className="l-foot-legal">{COPYRIGHT_NOTICE}</span>
      </footer>
    </div>
  );
}

function Shot({ item, big }: { item: WallItem; big?: boolean }) {
  return (
    <figure className={`founding-shot ${big ? "topic-shot" : ""}`}>
      {item.kind === "video" ? (
        <video src={item.src} muted playsInline autoPlay preload="metadata" aria-label={item.what} />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={item.src} alt={item.what} loading={big ? "eager" : "lazy"} />
      )}
      <figcaption>
        <span className="tag">{item.label}</span>
        {item.what}
      </figcaption>
    </figure>
  );
}

function ClaimButton() {
  return (
    <Link href="/founding#claim" className="founding-btn">
      <span className="founding-btn-text">
        <strong>Claim your founding spot</strong>
        <span>
          Founding {TOTAL_SPOTS}: {OFFER.freeMonths} month of {OFFER.freePlan} free, no card
        </span>
      </span>
      <span className="founding-btn-arrow" aria-hidden>
        →
      </span>
    </Link>
  );
}
