"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { creditExamples, PLANS, planPrice, YEARLY_DISCOUNT } from "@/lib/pricing";
import { ADVERTISE_PROMISE, FAULTS, MONTHLY_CAP, NOT_COVERED } from "@/lib/promise";
import { remakeAllowance, remakeDetail, REMAKE_HEADLINE, rolloverCap, rolloverDetail, ROLLOVER_HEADLINE } from "@/lib/remake";
import { InlineIcon, IconText } from "./GlassIcon";

// The proposed plans. Nothing can be bought yet: there are no accounts or
// payments, so the buttons only say so.

const PACKAGES = [
  { name: "Product ad", price: "from $299", text: "Concept, script, storyboard, several scenes and the final edit, made with you." },
  { name: "Brand campaign", price: "from $599", text: "Several ad versions and shapes, consistent with your brand, plus campaign pictures." },
  { name: "Professional production", price: "from $1,499", text: "Longer multi-scene productions with advanced editing and delivery." },
];

export default function Pricing() {
  const [yearly, setYearly] = useState(false);
  const examples = creditExamples();
  // The promise is only shown once its checks are tested; until then it can be previewed with ?preview=promise.
  const [showPromise, setShowPromise] = useState(ADVERTISE_PROMISE);
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("preview") === "promise") setShowPromise(true);
  }, []);
  return (
    <div className="pricing">
      <Link href="/studio" className="legal-back">
        ← Back to ToastyFly
      </Link>
      <div className="notice warn">
        <strong>Not on sale yet.</strong> These are the plans we plan to offer. Accounts and payments are coming, so nothing can be bought or charged today.
      </div>
      <header className="pricing-head">
        <h1>
          Create without <em>limits</em>
        </h1>
        <p className="muted">Product photos and ads for what you sell, from your first picture to finished video ads.</p>
        <div className="fair-cards">
          <a className="fair-card" href="#fair">
            <span className="fair-icon" aria-hidden>↺</span>
            <span>
              <strong>{REMAKE_HEADLINE}</strong>
              <span className="muted small">Tap <InlineIcon name="thumbdown" />, say what&apos;s off, and we make it again on us. Once per result.</span>
            </span>
          </a>
          <a className="fair-card" href="#fair">
            <span className="fair-icon" aria-hidden>⇥</span>
            <span>
              <strong>{ROLLOVER_HEADLINE}</strong>
              <span className="muted small">Quiet month? What you don&apos;t use carries over, up to one month&apos;s worth.</span>
            </span>
          </a>
        </div>
        <div className="tabs pricing-toggle" role="tablist" aria-label="Billing">
          <button role="tab" aria-selected={!yearly} className={!yearly ? "tab active" : "tab"} onClick={() => setYearly(false)}>
            Monthly
          </button>
          <button role="tab" aria-selected={yearly} className={yearly ? "tab active" : "tab"} onClick={() => setYearly(true)}>
            Yearly <span className="tag tag-rec">Save {Math.round(YEARLY_DISCOUNT * 100)}%</span>
          </button>
        </div>
      </header>

      <div className="plans">
        {PLANS.map((p) => {
          const price = planPrice(p, yearly);
          return (
            <section key={p.id} className={p.popular ? "plan popular" : "plan"}>
              <div className="plan-name">
                <h2>{p.name}</h2>
                {p.popular && <span className="tag tag-rec">Popular</span>}
              </div>
              <p className="muted small">{p.for}</p>
              <p className="plan-price">
                <strong>${price % 1 ? price.toFixed(2) : price}</strong> <span className="muted">/ month</span>
              </p>
              <p className="muted small plan-billed">
                {p.monthly === 0 ? "Free forever" : yearly ? `$${Math.round(price * 12)} billed once a year` : "Billed monthly, cancel any time"}
              </p>
              <p className="plan-credits">{p.credits.toLocaleString("en-US")} credits a month</p>
              <p className="muted small plan-fair">
                Rolls over up to {rolloverCap(p.id).toLocaleString("en-US")}. Free remakes worth up to {remakeAllowance(p.id).toLocaleString("en-US")} credits a month.
              </p>
              <ul className="plan-features">
                {p.features.map((f) => (
                  <li key={f.text} className={f.soon ? "soon" : ""}>
                    <span aria-hidden>{f.soon ? "○" : "✓"}</span> {f.text}
                    {f.soon && <span className="soon-tag">Soon</span>}
                  </li>
                ))}
              </ul>
              <button className={p.popular ? "generate small" : "btn"} disabled>
                Coming soon
              </button>
            </section>
          );
        })}
      </div>

      <section className="pricing-section">
        <h2>What credits buy</h2>
        <p className="muted small">
          Worked out from what each job costs to make today. Before anything is made, ToastyFly shows how many credits it uses. AI service prices change, so these can
          change too.
        </p>
        <table className="credit-table">
          <thead>
            <tr>
              <th>What you make</th>
              <th>About</th>
            </tr>
          </thead>
          <tbody>
            {examples.map((r) => (
              <tr key={r.what}>
                <td>{r.what}</td>
                <td>
                  {r.credits} credit{r.credits > 1 ? "s" : ""}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="pricing-section" id="fair">
        <h2>Fair with your credits</h2>
        <div className="fair-detail">
          <div>
            <h3>↺ {REMAKE_HEADLINE}</h3>
            <p className="muted small"><IconText text={remakeDetail()} /></p>
          </div>
          <div>
            <h3>⇥ {ROLLOVER_HEADLINE}</h3>
            <p className="muted small">{rolloverDetail()}</p>
          </div>
        </div>
        <p className="muted small">Jobs that fail never use credits, and every job shows its estimated price before it starts.</p>
      </section>

      {showPromise && (
        <section className="pricing-section promise" id="promise">
          {!ADVERTISE_PROMISE && <p className="notice warn small">Preview only. This isn&apos;t shown to visitors until the checks are tested.</p>}
          <h2><InlineIcon name="shield" /> Pay only for videos that work</h2>
          <p className="muted small">
            If a job doesn&apos;t finish, it uses no credits. Every finished video is checked automatically, and if the check finds one of these clear faults, the
            credits for it come back by themselves. You don&apos;t have to ask.
          </p>
          <ul className="promise-list">
            {FAULTS.map((f) => (
              <li key={f.code}>
                <strong>{f.text}.</strong> <span className="muted">{f.example}</span>
              </li>
            ))}
          </ul>
          <p className="muted small">
            Spotted one the check missed? Press <strong>Find what&apos;s wrong</strong> on the result for a closer look. If the check spots a serious problem that
            isn&apos;t on the list, you get one remake on us instead.
          </p>
          <p className="muted small">
            <strong>Not covered:</strong> {NOT_COVERED.join("; ").toLowerCase()}. Refunds for faults and free remakes are limited to {MONTHLY_CAP} a month per
            account. Failed jobs are always free and don&apos;t count toward that.
          </p>
        </section>
      )}

      {/*
        Commercial use, stated plainly (Rob, 2026-12-04). Based on our own Terms (section 4), fal.ai's Terms of Service
        (updated 2026-09-08) and API Services terms, the "Commercial use" label on each fal.ai model page we call (all
        checked 2026-12-04), Google's Gemini API terms ("Google won't claim ownership") and the Pexels and Pixabay
        licences for stock clips. Kept conservative on purpose. NEEDS A LAWYER'S REVIEW BEFORE LAUNCH.
      */}
      <section className="pricing-section" id="commercial">
        <h2>What you can do with what you make</h2>
        <div className="fair-detail">
          <div>
            <h3>On paid plans (Creator, Pro, Studio)</h3>
            <p className="muted small">
              You can use the pictures, videos and voiceovers you make to sell and promote your business: ads, product listings, your shop and website,
              emails and social posts. As between you and us, you own what you make, as far as the law allows. We don&apos;t claim it, and we don&apos;t
              use it to train AI.
            </p>
          </div>
          <div>
            <h3>On the Free plan</h3>
            <p className="muted small">
              Free credits are for trying things out and personal projects. Founding members&apos; free month is on Creator, so it counts as a paid plan. Anything
              made while on a paid plan can still be used for your business after you move to Free.
            </p>
          </div>
        </div>
        <ul className="muted small commercial-list">
          <li>
            <strong>Use what you have the right to use.</strong> Your product photos, logos and voice are yours to upload. Only upload a person with their
            OK, and don&apos;t copy other brands, logos or famous people.
          </li>
          <li>
            <strong>Check before you post.</strong> AI can get details wrong, so check prices, labels and claims in an ad before it goes out.
          </li>
          <li>
            <strong>Label it as AI where it&apos;s needed.</strong> Some apps (like TikTok, Instagram and Facebook) and some laws ask you to say when
            realistic content was made with AI.
          </li>
          <li>
            <strong>It may not be one of a kind.</strong> AI can make something similar for someone else, and the law may not give AI-made work the same
            copyright protection as work made by a person.
          </li>
          <li>
            <strong>Stock clips and AI providers.</strong> Script to Video can add free stock clips from Pexels or Pixabay, under their licences. Every AI
            model we use is offered for commercial use by our AI provider, and their terms apply too.
          </li>
        </ul>
        <p className="muted small">
          The full rules are in our <Link href="/terms">Terms</Link> and <Link href="/acceptable-use">Acceptable Use Policy</Link>.
        </p>
      </section>

      <section className="pricing-section">
        <h2>Done for you</h2>
        <p className="muted small">Prefer we make it? Our team plans and produces it with you. Coming soon.</p>
        <div className="packages">
          {PACKAGES.map((k) => (
            <div key={k.name} className="package">
              <strong>{k.name}</strong>
              <span className="package-price">{k.price}</span>
              <p className="small muted">{k.text}</p>
            </div>
          ))}
        </div>
      </section>

      <p className="muted small pricing-foot">
        Commercial use follows our <Link href="/terms">Terms</Link> and the licences of the AI services we use (<a href="#commercial">details</a>). Credits are
        estimates and the final use may vary slightly. Plans, prices and credits are proposals and may change before launch.
      </p>
    </div>
  );
}
