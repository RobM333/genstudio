import type { Metadata } from "next";
import Link from "next/link";
import { GlassIcon } from "@/components/GlassIcon";
import { COPYRIGHT_NOTICE } from "@/lib/appBrand";
import { BRAND_LOGO, BRAND_LOGO_SIZE, BRAND_NAME, OFFER, TOTAL_SPOTS } from "@/lib/founding";

const FILE = "/brand/toasty-5-phone-photos-checklist";
const TITLE = "5 phone photos every product needs";

export const metadata: Metadata = {
  title: `${TITLE} · ${BRAND_NAME}`,
  description: "A free one-page checklist for anyone who sells things online. Just your phone and a window.",
  alternates: { canonical: "/checklist" },
  openGraph: { title: TITLE, siteName: BRAND_NAME, images: [{ url: `https://toastyfly.com${FILE}.png`, width: 1080, height: 1920 }] },
};

// Public page our videos point to: the free photo checklist. No email asked, nothing here can spend credit.
export default function ChecklistPage() {
  return (
    <div className="founding">
      <div className="aurora" aria-hidden />
      <header className="founding-top">
        <Link href="/" aria-label={`${BRAND_NAME}: see examples`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="founding-logo founding-logo-named" src={BRAND_LOGO} alt={BRAND_NAME} {...BRAND_LOGO_SIZE} />
        </Link>
      </header>

      <main className="founding-hero checklist-hero">
        <div className="founding-intro">
          <p className="founding-kicker">Free checklist</p>
          <h1>
            5 phone photos <em>every product needs</em>
          </h1>
          <p className="founding-lede">
            No studio. No fancy camera. Just you, your phone and a window. Save it, then tick as you go.
          </p>
          <div className="checklist-actions">
            <a className="btn" href={`${FILE}.png`} download>
              Save the picture
            </a>
            <a className="btn" href={`${FILE}.pdf`} download>
              Save the PDF
            </a>
          </div>
          <p className="muted small">It&apos;s free. We don&apos;t ask for your email.</p>

          <div className="checklist-next">
            <p>Photo still looks like toast? Toasty can remake it.</p>
            <Link href="/founding#claim" className="founding-btn">
              <span className="founding-btn-edge" aria-hidden />
              <GlassIcon name="spark" size={22} />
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
          </div>
        </div>

        <a className="checklist-sheet" href={`${FILE}.png`} target="_blank" rel="noreferrer">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={`${FILE}.webp`}
            width={1080}
            height={1920}
            alt="The checklist. Before you start: wipe the lens, stand near a window with lamps off, clear everything else away, hold the phone level with the product, tap the product so it's sharp. The five photos: 1, the whole product straight on against a plain background. 2, in a hand or next to something everyone knows the size of. 3, a close-up of texture, stitching or label. 4, being used where your customer would use it. 5, everything that arrives in the box, laid out neatly."
          />
        </a>
      </main>

      <footer className="founding-foot muted small">
        <Link href="/privacy">Privacy</Link> · <Link href="/terms">Terms</Link> ·{" "}
        <Link href="/acceptable-use">Acceptable use</Link>
        <span className="l-foot-legal">{COPYRIGHT_NOTICE}</span>
      </footer>
    </div>
  );
}
