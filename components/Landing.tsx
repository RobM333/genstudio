"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { BRAND_LOGO, BRAND_LOGO_SIZE, BRAND_NAME, LOGO_HAS_NAME, OFFER, TOTAL_SPOTS } from "@/lib/founding";
import { COPYRIGHT_NOTICE } from "@/lib/appBrand";
import { GlassIcon, type GlassName } from "@/components/GlassIcon";
import { TOOLS } from "@/lib/help";
import { dealColumns, HERO_WALL, makeLink, STUDIO_OPEN, STUDIO_PATH, templateLink, WALL, WALL_FILTERS, wallIn, type WallGroup, type WallItem } from "@/lib/landing";
import { SEO_PAGES } from "@/lib/seoPages";
import { TEMPLATE_MEDIA } from "@/lib/showcase";
import { sizeLabel, TEMPLATES } from "@/lib/templates";

// Public landing page: a moving wall of real results first, then My Product
// Studio (the front door, Rob 2026-12-04) and why it's different, then a wall to
// scroll through, then templates and the Create page one step further in.
// Wall videos are silent and play once each time they scroll into view (the
// wall behind the headline loops them quietly and slowly moves its pictures);
// the viewer plays them once with sound and a Replay button (never on a loop).

const CLAIM = "/founding#claim";
const START = STUDIO_OPEN ? `${STUDIO_PATH}?view=create` : CLAIM;
const PRODUCT_START = STUDIO_OPEN ? `${STUDIO_PATH}?view=product` : CLAIM;

/**
 * What's different, in claims we can stand behind (see lib/remake.ts, lib/finalcheck.ts,
 * lib/promise.ts). Keep these honest: no "perfect", no "never", no "no wasted credits".
 */
const EDGE: { icon: GlassName; title: string; text: string }[] = [
  {
    icon: "check",
    title: "Checked before you see it",
    text: "Every result gets a final check before it reaches you. Product pictures are also compared with your own photo, and if something clear is off, like a changed label, we remake it first.",
  },
  {
    icon: "refresh",
    title: "Not right? The remake is free",
    text: "Tap thumbs down, say what's wrong, and the remake costs you nothing (within a day, up to a monthly allowance). Jobs that fail are refunded automatically.",
  },
  {
    icon: "tag",
    title: "Price shown first",
    text: "Every job shows an estimated price before anything is made. Unused credits roll over for a month.",
  },
  {
    icon: "mascot",
    title: "Built for people serious about content",
    text: "Studio-level results without the studio. Clear steps, plain words, no design degree required. Toasty has your back, and you get a direct line to the people who build it.",
  },
];
/** The other tools, introduced after the key features and My Product Studio (Rob, 2026-12-04). */
const MAIN_TOOLS = TOOLS.filter((t) => !t.more && !["product", "gallery", "pricing"].includes(t.place));
const EXTRA_TOOLS = TOOLS.filter((t) => t.more);
const HERO_COLUMNS = 5;

export default function Landing({ signIn = false }: { signIn?: boolean }) {
  const [filter, setFilter] = useState<WallGroup | "all">("all");
  const [open, setOpen] = useState<WallItem | null>(null);
  const shown = wallIn(filter);
  const columns = dealColumns(HERO_WALL, HERO_COLUMNS);

  return (
    <div className="landing">
      <header className="l-top">
        <Link href="/" className="l-brand" aria-label={`${BRAND_NAME} home`}>
          {BRAND_LOGO ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img className={LOGO_HAS_NAME ? "l-brand-logo" : undefined} src={BRAND_LOGO} alt="" {...BRAND_LOGO_SIZE} />
          ) : null}
          {!(BRAND_LOGO && LOGO_HAS_NAME) && <span>{BRAND_NAME}</span>}
        </Link>
        <nav className="l-nav" aria-label="Page sections">
          <a href="#product">My Product Studio</a>
          <a href="#examples">Examples</a>
          <a href="#templates">Templates</a>
          <a href="#create">Create</a>
        </nav>
        {signIn && (
          <Link href="/signin" className="l-signin">
            Sign in
          </Link>
        )}
        <Link href={CLAIM} className="generate small l-top-cta">
          Claim a founding spot
        </Link>
      </header>

      <section className="l-hero">
        <div className="l-wall" aria-hidden>
          {columns.map((col, c) => (
            <div className={`l-col l-col-${c}`} key={c} style={{ animationDuration: `${70 + ((c * 17) % 40)}s` }}>
              {[...col, ...col].map((item, i) => (
                <WallMedia key={`${item.src}-${i}`} item={item} eager={i < 3} className="l-wall-tile" alive drift={(c + i) % 3} />
              ))}
            </div>
          ))}
        </div>
        <div className="l-scrim" aria-hidden />
        <div className="l-hero-text">
          <p className="l-kicker">AI images, videos and ads for small businesses and creators</p>
          <h1>
            Your AI content producer. <em>Pictures and videos for your brand, checked before you see them.</em>
          </h1>
          <p className="l-lede">
            <span className="l-hl">{BRAND_NAME} checks the result before you see it, and if it&apos;s still not right, the remake is free.</span>
            <br />
            <span className="l-hl">You see an estimated price before anything is made.</span>
          </p>
          <div className="l-hero-actions">
            <FoundingButton />
            <a href="#why" className="l-ghost">
              See how it works ↓
            </a>
          </div>
          <p className="l-fine">
            Invite only for now. Claim a spot and we email you when yours is ready.
          </p>
        </div>
      </section>

      <section className="l-section l-why" id="why">
        <div className="l-head">
          <div>
            <h2>Why people pick {BRAND_NAME}</h2>
            <p className="muted">Whatever you&apos;re making, these come with it.</p>
          </div>
        </div>
        <div className="l-edge">
          {EDGE.map((e) => (
            <div key={e.title} className="l-edge-card">
              <GlassIcon name={e.icon} size={20} tile />
              <strong>{e.title}</strong>
              <p>{e.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="l-section l-product" id="product">
        <div className="l-head">
          <div>
            <h2>Start with My Product Studio</h2>
            <p className="muted">Your real product, in any scene. Three steps, and you see the price before the last one.</p>
          </div>
        </div>
        <ol className="l-product-steps">
          <li>
            <GlassIcon name="upload" size={22} tile />
            <span>
              <strong>Upload a photo of your product</strong>
              A phone photo is fine. Or upload yourself, with your OK.
            </span>
          </li>
          <li>
            <GlassIcon name="product" size={22} tile />
            <span>
              <strong>Pick a scene</strong>
              A marble kitchen counter, a beach at sunset, a clean studio shot, or describe your own. Or see 4 looks and pick a favourite.
            </span>
          </li>
          <li>
            <GlassIcon name="download" size={22} tile />
            <span>
              <strong>Get a picture or a video</strong>
              Sized for Instagram, TikTok and Reels, YouTube or your website.
            </span>
          </li>
        </ol>
        <div className="l-product-cta">
          {STUDIO_OPEN ? (
            <Link href={PRODUCT_START} className="generate small">
              Put my product in a scene
            </Link>
          ) : (
            <FoundingButton />
          )}
        </div>
      </section>

      <section className="l-section l-tools" id="tools">
        <div className="l-head">
          <div>
            <h2>And everything else you need</h2>
            <p className="muted">Pictures, videos and full ads from a few words, plus the tools to brand them and fit them to every app.</p>
          </div>
        </div>
        <div className="l-tool-grid">
          {MAIN_TOOLS.map((t) => (
            <div key={t.place} className="l-tool-card">
              <GlassIcon name={t.place as GlassName} size={20} tile />
              <span>
                <strong>{t.name}</strong>
                <p>{t.plain}</p>
              </span>
            </div>
          ))}
        </div>
        <div className="l-tool-more">
          <span className="l-tool-more-label">More tools</span>
          {EXTRA_TOOLS.map((t) => (
            <span key={t.place} className="l-tool-chip" title={t.plain}>
              <GlassIcon name={t.place as GlassName} size={16} />
              {t.name}
            </span>
          ))}
        </div>
      </section>

      <section className="l-section" id="examples">
        <div className="l-head">
          <div>
            <h2>Made with {BRAND_NAME}</h2>
            <p className="muted">Real results, straight from the app. Tap any one to see it bigger.</p>
          </div>
          <div className="pills" role="tablist" aria-label="Show examples">
            {WALL_FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                role="tab"
                aria-selected={filter === f.id}
                className={`pill ${filter === f.id ? "active" : ""}`}
                onClick={() => setFilter(f.id)}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
        <div className="l-masonry">
          {shown.map((item) => (
            <button key={item.src} type="button" className="l-card" onClick={() => setOpen(item)}>
              <WallMedia item={item} className="l-card-media" />
              <span className="l-card-cap">
                <span className="tag">{item.kind === "video" ? "▶ Video" : item.label}</span>
                <span className="l-card-what">{item.what}</span>
              </span>
            </button>
          ))}
        </div>
        {filter === "video" && shown.length < 4 ? (
          <p className="muted l-more">More videos are on the way.</p>
        ) : null}
      </section>

      <section className="l-section" id="templates">
        <div className="l-head">
          <div>
            <h2>Start from a template</h2>
            <p className="muted">Fill in a blank or two and it comes out at the right size for where it&apos;s going.</p>
          </div>
        </div>
        <div className="l-templates">
          {TEMPLATES.map((t) => {
            const media = TEMPLATE_MEDIA[t.id];
            return (
              <Link key={t.id} href={templateLink(t.id)} className="l-tpl">
                <span className="l-tpl-art">
                  {media?.kind === "video" ? (
                    <video src={media.src} muted playsInline preload="metadata" />
                  ) : media ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={media.src} alt="" loading="lazy" />
                  ) : null}
                  {t.size ? <span className="tag l-tpl-size">{sizeLabel(t.size)}</span> : null}
                </span>
                <span className="l-tpl-name">{t.name}</span>
                <span className="muted l-tpl-use">{t.use}</span>
              </Link>
            );
          })}
        </div>
      </section>

      <section className="l-section l-create" id="create">
        <div>
          <h2>Or just describe it</h2>
          <p className="muted">The Create page keeps it to four steps, and you always know whether you&apos;re making a picture or a video.</p>
          <ol className="l-steps">
            <li>
              <strong>Picture, video or a full ad.</strong> A full ad plans the scenes with you, then adds a voiceover and music.
            </li>
            <li>
              <strong>Describe it, or pick a template.</strong> Add your product photo or logo if you want it in the result.
            </li>
            <li>
              <strong>Check the options.</strong> Shape, length and sound are set for you, and you can change them.
            </li>
            <li>
              <strong>See the estimated price, then make it.</strong> Ask for changes in plain words afterwards.
            </li>
          </ol>
          <Link href={START} className="generate small l-create-cta">
            {STUDIO_OPEN ? "Start creating" : "Claim a founding spot to start"}
          </Link>
        </div>
        <div className="l-mock" aria-hidden>
          <div className="l-mock-kinds">
            <span className="pill">Picture</span>
            <span className="pill active">Video</span>
            <span className="pill">Full ad</span>
          </div>
          <div className="l-mock-prompt">
            A sneaker turning slowly on a neon-lit stand, rain running down the window behind it<span className="l-caret" />
          </div>
          <div className="l-mock-result">
            <WallMedia item={WALL[0]} className="l-mock-media" />
          </div>
        </div>
      </section>

      <section className="l-band">
        <h2>Be one of the Founding {TOTAL_SPOTS}</h2>
        <p className="muted">
          Founding members get {OFFER.freeMonths} month of {OFFER.freePlan} free ({OFFER.freeCredits} credits), a founding
          price if they stay, and a direct line to the people building it.
        </p>
        <FoundingButton />
      </section>

      <footer className="l-foot muted small">
        <nav className="l-foot-guides" aria-label="What you can make">
          {SEO_PAGES.map((p) => (
            <Link key={p.path} href={p.path}>
              {p.name}
            </Link>
          ))}
        </nav>
        <Link href="/privacy">Privacy</Link> · <Link href="/terms">Terms</Link> ·{" "}
        <Link href="/acceptable-use">Acceptable use</Link> · <a href={STUDIO_PATH}>Members: open the studio</a>
        <span className="l-foot-legal">{COPYRIGHT_NOTICE}</span>
      </footer>

      {open ? <Viewer item={open} onClose={() => setOpen(null)} /> : null}
    </div>
  );
}

/**
 * The "Claim your founding spot" button (Rob, 2026-12-04: make it more exciting). Dark glass with a slow shimmer
 * running round its cyan-to-violet edge, a silver spark, and the offer underneath. The shimmer stops for people
 * who turn motion off.
 */
function FoundingButton() {
  return (
    <Link href={CLAIM} className="founding-btn">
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
  );
}

/**
 * A picture, or a silent video that plays once each time it scrolls into view.
 * `alive` is for the moving wall behind the headline (Rob, 2026-12-04: the site
 * should feel alive): videos there loop silently, and pictures slowly drift and
 * zoom like a camera move. `drift` picks one of three moves so tiles differ.
 */
function WallMedia({ item, className, eager, alive, drift = 0 }: { item: WallItem; className?: string; eager?: boolean; alive?: boolean; drift?: number }) {
  const ref = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const v = ref.current;
    if (!v || typeof IntersectionObserver === "undefined") return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          if (v.ended) v.currentTime = 0;
          v.loop = !!alive;
          v.play().catch(() => {});
        } else {
          v.pause();
        }
      },
      { threshold: 0.4 },
    );
    io.observe(v);
    return () => io.disconnect();
  }, []);

  if (item.kind === "video") {
    return <video ref={ref} className={className} src={item.src} muted playsInline preload="metadata" loop={alive} />;
  }
  if (alive) {
    return (
      <span className={`${className ?? ""} l-drift-frame`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className={`l-drift l-drift-${drift}`} src={item.src} alt={item.what} loading={eager ? "eager" : "lazy"} decoding="async" />
      </span>
    );
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img className={className} src={item.src} alt={item.what} loading={eager ? "eager" : "lazy"} decoding="async" />;
}

/** The bigger view: videos play once with sound and offer Replay. */
function Viewer({ item, onClose }: { item: WallItem; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [ended, setEnded] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  function replay() {
    const v = video.current;
    if (!v) return;
    v.currentTime = 0;
    setEnded(false);
    v.play().catch(() => {});
  }

  return (
    <div className="l-viewer" role="dialog" aria-modal="true" aria-label={item.label} onClick={onClose}>
      <div className="l-viewer-box" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="l-viewer-close" onClick={onClose} aria-label="Close">
          ×
        </button>
        <div className="l-viewer-media">
          {item.kind === "video" ? (
            <>
              <video ref={video} src={item.src} autoPlay playsInline controls onEnded={() => setEnded(true)} onPlay={() => setEnded(false)} />
              {ended ? (
                <button type="button" className="l-replay" onClick={replay}>
                  ↻ Replay
                </button>
              ) : null}
            </>
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={item.src} alt={item.what} />
          )}
        </div>
        <div className="l-viewer-side">
          <span className="tag">{item.kind === "video" ? "Video" : item.label}</span>
          <p>{item.what}</p>
          <Link href={makeLink(item)} className="generate small">
            Make one like this
          </Link>
          {!STUDIO_OPEN ? <p className="muted small">We&apos;re opening to founding members first. Claim a spot and we&apos;ll email you when yours is ready.</p> : null}
        </div>
      </div>
    </div>
  );
}
