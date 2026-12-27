"use client";

import type { AppMode } from "@/lib/config";
import { useState } from "react";
import { isOwnVoice, looksLikeKey, needsConsent, voiceKind } from "@/lib/elevenlabs";
import { fetchVoices, saveEleven, type ElevenConnection } from "./elevenConnect";
import { OwnVoiceOptions } from "./VoiceOptions";
import { BRAND_FONTS, brandLine, brandVoiceLine, colorName, FONT_CSS, FONT_LABELS, type BrandFont, type BrandInfo } from "@/lib/brand";
import { addNote, cleanBrain, EMPTY_BRAIN, removeNote, rememberWish, type Brain } from "@/lib/brandbrain";
import ReferencesBox, { type RefItem } from "./ReferencesBox";
import { useAccount } from "./account/Account";
import { WeekPlan } from "./IdeaHelpers";
import type { Idea } from "@/lib/ideas";
import Characters from "./Characters";
import ColourPicker from "./ColourPicker";
import { MAX_CHARACTERS, type Character } from "@/lib/characters";
import { GlassIcon, InlineIcon } from "./GlassIcon";
import type { Place } from "@/lib/help";
import { AD_VOICES } from "@/lib/adplan";

// The brand kit page: save the brand once, then switch it on in any project.
// It lives in this browser until accounts arrive.

export type Brand = Omit<BrandInfo, "notes"> & { business?: string; voice?: string; pictures: RefItem[]; characters?: Character[]; brain?: Brain };

const STORE = "genstudio.brand.v1";
export const KIT_PICTURES = 12;

export function loadBrand(): Brand {
  try {
    const raw = localStorage.getItem(STORE);
    const b = raw ? (JSON.parse(raw) as Brand) : null;
    if (b && typeof b === "object")
      return {
        ...b,
        pictures: Array.isArray(b.pictures) ? b.pictures.filter((r) => r && r.url && r.kind && r.token).slice(0, KIT_PICTURES) : [],
        characters: Array.isArray(b.characters) ? b.characters.filter((c) => c && c.id && c.name).slice(0, MAX_CHARACTERS) : [],
        brain: cleanBrain(b.brain),
      };
  } catch {
    // nothing saved, or storage blocked
  }
  return { pictures: [] };
}

export function saveBrand(b: Brand) {
  try {
    localStorage.setItem(STORE, JSON.stringify(b));
  } catch {
    // storage full or blocked: the kit just won't be remembered
  }
}

/** True when the kit has something to use. */
export function hasBrand(b: Brand): boolean {
  return Boolean(
    b.name || b.website || b.style || b.colors?.length || b.voice || b.pictures.length || b.characters?.some((c) => c.sheetUrl) || b.audience || b.tone || b.avoid || b.brain?.notes.length,
  );
}

/** The words part of the kit (the Brand brain), sent to planners and added to prompts. */
export function brandInfo(b: Brand): BrandInfo | undefined {
  const notes = (b.brain?.notes ?? []).map((n) => n.text).filter(Boolean);
  const t = (v?: string) => v?.trim() || undefined;
  const out: BrandInfo = {
    name: t(b.name),
    colors: b.colors?.length ? b.colors : undefined,
    style: t(b.style),
    website: t(b.website),
    audience: t(b.audience),
    tone: t(b.tone),
    avoid: t(b.avoid),
    music: t(b.music),
    font: b.font,
    notes: notes.length ? notes : undefined,
  };
  return Object.values(out).some((v) => v !== undefined) ? out : undefined;
}

type Found = { name?: string; colors?: string[]; business?: string; style?: string; tone?: string; audience?: string; music?: string; website?: string };

export default function BrandKit({
  brand,
  onChange,
  mode,
  onUseIdea,
  eleven,
  onEleven,
  tab,
  onTab,
  onMake,
}: {
  brand: Brand;
  onChange: (b: Brand) => void;
  mode: AppMode;
  onUseIdea: (i: Idea) => void;
  eleven: ElevenConnection | null;
  onEleven: (c: ElevenConnection | null) => void;
  /** Which half of the page is open: set up the brand, or make things with it. */
  tab: BrandTab;
  onTab: (t: BrandTab) => void;
  /** Opens a maker with the brand switched on. */
  onMake: (p: Place) => void;
}) {
  const account = useAccount();
  const colors = brand.colors ?? [];
  // Which colour the picker is open for: "new" to add one, a number to change one, null when closed.
  const [picking, setPicking] = useState<"new" | number | null>(null);
  const info = brandInfo(brand);
  const line = brandLine(info);
  const voiceLine = brandVoiceLine(info);
  const brain = brand.brain ?? EMPTY_BRAIN;
  const logo = brand.pictures.find((r) => r.kind === "logo");

  return (
    <div className="guided brand-kit" aria-label="Brand kit">
      <div className="guided-head">
        <h1>
          Your <em>brand kit</em>
        </h1>
        <p className="muted">
          Save your brand once and your <strong>Brand brain</strong> remembers it. Every picture, video, ad and Script to Video then uses your name, colours,
          style, voice and pictures, so everything looks like it comes from one brand, without typing it again.
        </p>
      </div>

      <div className="tabs brand-tabs" role="tablist" aria-label="Brand kit sections">
        <button role="tab" aria-selected={tab === "learn"} className={tab === "learn" ? "tab active" : "tab"} onClick={() => onTab("learn")}>
          <GlassIcon name="brain" size={18} />
          <span>Learn and understand my brand</span>
        </button>
        <button role="tab" aria-selected={tab === "create"} className={tab === "create" ? "tab active" : "tab"} onClick={() => onTab("create")}>
          <GlassIcon name="spark" size={18} />
          <span>Create for my brand</span>
        </button>
      </div>

      {tab === "create" ? (
        <CreateForBrand brand={brand} mode={mode} onUseIdea={onUseIdea} onEdit={() => onTab("learn")} onMake={onMake} eleven={eleven} />
      ) : (
      <>
      <LearnMyBrand brand={brand} onChange={onChange} mode={mode} />

      <section className="g-step">
        <div className="g-head">
          <span className="g-num">1</span>
          <h2>Help us understand your brand</h2>
          <span className="step-opt">optional, fill in what you like</span>
        </div>
        <p className="muted small g-hint">Your name, colours, style and the way you talk. The more we know, the more every result looks like you.</p>
        <label className="sub-label" htmlFor="brand-name">
          Brand name
        </label>
        <input
          id="brand-name"
          className="text-input"
          maxLength={60}
          placeholder="e.g. Glow"
          value={brand.name ?? ""}
          onChange={(e) => onChange({ ...brand, name: e.target.value })}
        />
        <label className="sub-label" htmlFor="brand-business">
          What you sell <span className="step-opt">used for ideas and the week plan</span>
        </label>
        <input
          id="brand-business"
          className="text-input"
          maxLength={400}
          placeholder="e.g. handmade soy candles in glass jars, sold online"
          value={brand.business ?? ""}
          onChange={(e) => onChange({ ...brand, business: e.target.value })}
        />
        <label className="sub-label" htmlFor="brand-website">
          Website <span className="step-opt">shown on the end card of your ads</span>
        </label>
        <input
          id="brand-website"
          className="text-input"
          maxLength={80}
          placeholder="e.g. glowcandles.com"
          value={brand.website ?? ""}
          onChange={(e) => onChange({ ...brand, website: e.target.value })}
        />
        <div className="sub-label">Brand colours (up to 3)</div>
        <div className="brand-colors">
          {colors.map((c, i) => (
            <span key={i} className={`brand-color${picking === i ? " on" : ""}`}>
              <button
                className="brand-color-swatch"
                style={{ background: c }}
                aria-label={`Change colour ${i + 1} (${colorName(c)})`}
                title="Change this colour"
                onClick={() => setPicking(picking === i ? null : i)}
              />
              <span className="small">{colorName(c)}</span>
              <button
                className="link-btn"
                aria-label="Remove this colour"
                onClick={() => {
                  setPicking(null);
                  onChange({ ...brand, colors: colors.filter((_, j) => j !== i) });
                }}
              >
                ✕
              </button>
            </span>
          ))}
          {colors.length < 3 && (
            <button className={`pill${picking === "new" ? " active" : ""}`} aria-expanded={picking === "new"} onClick={() => setPicking(picking === "new" ? null : "new")}>
              ＋ Add a colour
            </button>
          )}
        </div>
        {picking !== null && (
          <ColourPicker
            key={String(picking)}
            colors={colors}
            editAt={picking === "new" ? undefined : picking}
            onColors={(c) => onChange({ ...brand, colors: c })}
            onClose={() => setPicking(null)}
            website={brand.website}
            logoUrl={logo?.url}
            locked={mode === "locked"}
          />
        )}
        <label className="sub-label" htmlFor="brand-style">
          Style in a few words
        </label>
        <input
          id="brand-style"
          className="text-input"
          maxLength={160}
          placeholder="e.g. clean, bright and minimal, lots of natural light"
          value={brand.style ?? ""}
          onChange={(e) => onChange({ ...brand, style: e.target.value })}
        />
        <MoreAboutBrand brand={brand} onChange={onChange} />
        <label className="sub-label" htmlFor="brand-voice">
          Voiceover voice for ads
        </label>
        <select id="brand-voice" className="text-input" value={brand.voice ?? ""} onChange={(e) => onChange({ ...brand, voice: e.target.value || undefined })}>
          <option value="">Let the planner pick</option>
          <OwnVoiceOptions eleven={eleven} current={brand.voice} />
        </select>
        <ElevenLabsConnect
          eleven={eleven}
          onEleven={(c) => {
            onEleven(c);
            // A voice that is no longer connected (or lost its consent tick) stops being the brand voice.
            if (isOwnVoice(brand.voice) && !(c?.voices.some((v) => `el:${v.id}` === brand.voice && (!needsConsent(v.category) || c.consented.includes(v.id)))))
              onChange({ ...brand, voice: undefined });
          }}
          mode={mode}
        />
      </section>

      <section className="g-step">
        <div className="g-head">
          <span className="g-num">2</span>
          <h2>Pictures and people</h2>
          <span className="step-opt">your product, logo and people you use again</span>
        </div>
        <ReferencesBox refs={brand.pictures} onChange={(pictures) => onChange({ ...brand, pictures })} mode={mode} max={KIT_PICTURES} library />
        <p className="muted small g-hint">
          A saved person keeps the same face in every project: that is how you reuse a presenter or a character. Only add people who agreed, and adults only.
        </p>
      </section>

      <section className="g-step" id="characters">
        <div className="g-head">
          <span className="g-num">3</span>
          <h2>Your characters</h2>
          <span className="step-opt">the same face in every post, video and film</span>
        </div>
        <p className="muted small char-intro">
          Make a person once, like a presenter or your brand&apos;s own face, and they look the same every time. Clothes, places and camera angles can change;
          their face doesn&apos;t. Use them in Film Set, or switch on your brand kit in Create and add them like a reference picture.
        </p>
        <Characters
          characters={brand.characters ?? []}
          onChange={(characters) => onChange({ ...brand, characters })}
          mode={mode}
          kitPeople={brand.pictures.filter((r) => r.kind === "person")}
        />
        <p className="muted small g-hint">
          Invented people, or you (or an adult who agreed) from a photo. Never a real or famous person, and never someone made to look like one. Realistic AI people
          should be labelled as AI when you post them.
        </p>
      </section>

      <section className="g-step" id="brand-brain">
        <div className="g-head">
          <span className="g-num">4</span>
          <h2>What your Brand brain remembers</h2>
          <span className="step-opt">used in everything you make</span>
        </div>
        <BrainNotes brain={brain} onChange={(b) => onChange({ ...brand, brain: b })} />
      </section>


      {line && (
        <p className="muted small g-hint brand-preview">
          What we add to pictures and videos when the kit is on: <em>{line}</em>
        </p>
      )}
      {voiceLine && (
        <p className="muted small g-hint brand-preview">
          What we tell the writer for voiceovers, ideas and end cards: <em>{voiceLine}</em>
        </p>
      )}
      <p className="muted small g-hint">{account ? "Saved automatically to your account, so it’s there on any device you sign in on." : "Saved automatically in this browser."}</p>
      {hasBrand(brand) && (
        <button className="btn brand-done" onClick={() => onTab("create")}>
          Done, start creating for my brand →
        </button>
      )}
      </>
      )}
    </div>
  );
}

export type BrandTab = "learn" | "create";

/** The makers offered on "Create for my brand". Each opens with the brand already switched on. */
const BRAND_MAKERS: { place: Place; title: string; sub: string }[] = [
  { place: "product", title: "Put my product in a scene", sub: "Your saved product photos are ready to pick" },
  { place: "ad", title: "A video ad", sub: "Your name, voice and website on the end card" },
  { place: "image", title: "A picture for a post", sub: "In your colours and style" },
  { place: "video", title: "A short video", sub: "In your colours and style" },
  { place: "templates", title: "A design from a template", sub: "Business designs fill in your name, colours and logo" },
  { place: "script", title: "Script to Video", sub: "Your style and voice for every shot" },
];

/**
 * "Create for my brand": the brand is already saved, so this half shows what will be used
 * and goes straight to making. Nothing here asks for the brand again.
 */
function CreateForBrand({
  brand,
  mode,
  onUseIdea,
  onEdit,
  onMake,
  eleven,
}: {
  brand: Brand;
  mode: AppMode;
  onUseIdea: (i: Idea) => void;
  onEdit: () => void;
  onMake: (p: Place) => void;
  eleven: ElevenConnection | null;
}) {
  if (!hasBrand(brand))
    return (
      <section className="g-step brand-empty">
        <h2>Tell us about your brand first</h2>
        <p className="muted">It takes a couple of minutes, and you only do it once. After that, everything you make here uses your brand automatically.</p>
        <button className="btn" onClick={onEdit}>
          Set up my brand →
        </button>
      </section>
    );
  const logo = brand.pictures.find((r) => r.kind === "logo");
  const colors = brand.colors ?? [];
  const voice = brand.voice
    ? (AD_VOICES.find((v) => v.id === brand.voice)?.label ?? eleven?.voices.find((v) => `el:${v.id}` === brand.voice)?.name ?? "Your own voice")
    : "";
  const pics = brand.pictures.length;
  const chars = (brand.characters ?? []).length;
  const notes = (brand.brain?.notes ?? []).length;
  const bits = [
    pics ? `${pics} saved picture${pics === 1 ? "" : "s"}` : "",
    chars ? `${chars} character${chars === 1 ? "" : "s"}` : "",
    notes ? `${notes} thing${notes === 1 ? "" : "s"} remembered` : "",
  ].filter(Boolean);
  return (
    <>
      <section className="g-step brand-using">
        <div className="brand-using-row">
          {logo ? <img className="brand-using-logo" src={logo.url} alt="" /> : <GlassIcon name="brand" size={28} tile />}
          <div className="brand-using-text">
            <div className="muted small">Using your brand</div>
            <strong className="brand-using-name">{brand.name || "Your brand"}</strong>
            {colors.length > 0 && (
              <span className="brand-using-colors">
                {colors.map((c) => (
                  <span key={c} className="brand-dot" style={{ background: c }} title={colorName(c)} />
                ))}
              </span>
            )}
          </div>
          <button className="btn btn-small" onClick={onEdit}>
            <InlineIcon name="pencil" /> Edit my brand
          </button>
        </div>
        {(brand.business || colors.length > 0 || brand.style || voice || bits.length > 0) && (
          <ul className="brand-using-list muted small">
            {brand.business && <li>What you sell: {brand.business}</li>}
            {colors.length > 0 && <li>Colours: {colors.map(colorName).join(", ")}</li>}
            {brand.style && <li>Style: {brand.style}</li>}
            {voice && <li>Voiceover: {voice}</li>}
            {bits.length > 0 && <li>{bits.join(", ")}</li>}
          </ul>
        )}
        <p className="muted small g-hint">Everything you make from here uses this automatically. No need to type it again.</p>
      </section>

      <section className="g-step">
        <div className="g-head">
          <span className="g-num">1</span>
          <h2>What do you want to make?</h2>
        </div>
        <div className="start-cards brand-makers" role="list">
          {BRAND_MAKERS.map((m) => (
            <button key={m.place} role="listitem" className="start-card" onClick={() => onMake(m.place)}>
              <GlassIcon name={m.place} size={19} tile />
              <span className="start-text">
                <strong>{m.title}</strong>
                <span>{m.sub}</span>
              </span>
              <span className="start-arrow" aria-hidden>
                →
              </span>
            </button>
          ))}
        </div>
      </section>

      <section className="g-step">
        <div className="g-head">
          <span className="g-num">2</span>
          <h2>Or plan my week</h2>
          <span className="step-opt">a post for each day, ready to make</span>
        </div>
        <WeekPlan brand={brand} mode={mode} onUse={onUseIdea} />
      </section>
    </>
  );
}

/**
 * Optional: connect the user's own ElevenLabs account to use their voices,
 * including a cloned brand voice. The key stays in this browser.
 */
function ElevenLabsConnect({ eleven, onEleven, mode }: { eleven: ElevenConnection | null; onEleven: (c: ElevenConnection | null) => void; mode: AppMode }) {
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const update = (c: ElevenConnection | null) => {
    saveEleven(c);
    onEleven(c);
  };

  async function connect(k: string) {
    setError("");
    if (!looksLikeKey(k)) {
      setError("That doesn't look like an ElevenLabs key. Copy it again from your ElevenLabs settings.");
      return;
    }
    setBusy(true);
    try {
      const voices = await fetchVoices(k);
      update({ key: k, voices, consented: eleven?.key === k ? eleven.consented.filter((id) => voices.some((v) => v.id === id)) : [] });
      setKey("");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const toggleConsent = (id: string, on: boolean) => {
    if (!eleven) return;
    update({ ...eleven, consented: on ? [...new Set([...eleven.consented, id])] : eleven.consented.filter((x) => x !== id) });
  };

  const cloned = eleven?.voices.filter((v) => needsConsent(v.category)) ?? [];

  return (
    <details className="eleven" open={Boolean(eleven)}>
      <summary>Use your own ElevenLabs voices <span className="muted small">(optional)</span></summary>
      {!eleven ? (
        <div className="eleven-body">
          <p className="muted small">
            Have an ElevenLabs account? Connect it to use your own voices in ad voiceovers, including a cloned brand voice. Those voiceovers are billed to your
            ElevenLabs account, not to ToastyFly. Our own voices stay available as well.
          </p>
          <p className="muted small">
            Make a key at elevenlabs.io under Developers, API keys. Give it access to Text to Speech and to Voices (read). Your key is kept only in this
            browser and is never saved by ToastyFly.
          </p>
          <div className="eleven-row">
            <input
              className="text-input"
              type="password"
              autoComplete="off"
              spellCheck={false}
              placeholder="Paste your ElevenLabs API key"
              aria-label="ElevenLabs API key"
              value={key}
              onChange={(e) => setKey(e.target.value.trim())}
            />
            <button className="pill" disabled={busy || !key || mode === "locked"} onClick={() => connect(key)}>
              {busy ? "Connecting..." : "Connect"}
            </button>
          </div>
        </div>
      ) : (
        <div className="eleven-body">
          <p className="small">
            ✓ Connected. {eleven.voices.length} voice{eleven.voices.length === 1 ? "" : "s"} found. Pick one above, or in any ad&apos;s plan.
          </p>
          {cloned.length > 0 && (
            <>
              <p className="muted small">Voices made from a real person&apos;s recording can be used once you confirm you may use them:</p>
              {cloned.map((v) => (
                <label key={v.id} className="refs-consent">
                  <input type="checkbox" checked={eleven.consented.includes(v.id)} onChange={(e) => toggleConsent(v.id, e.target.checked)} />
                  <span>
                    <strong>{v.name}</strong> <span className="muted">({voiceKind(v.category)})</span>: this is my own voice, or the person whose voice it is
                    agreed to it being used in my ads.
                  </span>
                </label>
              ))}
            </>
          )}
          <div className="eleven-row">
            <button className="pill" disabled={busy} onClick={() => connect(eleven.key)}>
              {busy ? "Checking..." : "Refresh my voices"}
            </button>
            <button className="link-btn" onClick={() => update(null)}>
              Disconnect
            </button>
          </div>
          <p className="muted small">Your key is kept only in this browser. Disconnect to remove it, for example on a shared computer.</p>
        </div>
      )}
      {error && <p className="error small">{error}</p>}
    </details>
  );
}

/**
 * Brand brain, step 0: read the user's website and fill in the kit. Reading the
 * page is free; when the app is live a tiny AI step suggests the style, tone and
 * audience. Nothing changes until the user picks what to keep.
 */
function LearnMyBrand({ brand, onChange, mode }: { brand: Brand; onChange: (b: Brand) => void; mode: AppMode }) {
  const [url, setUrl] = useState(brand.website ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [found, setFound] = useState<Found | null>(null);
  const [saved, setSaved] = useState("");

  async function learn() {
    setError("");
    setSaved("");
    setFound(null);
    setBusy(true);
    try {
      const res = await fetch("/api/brandlearn", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.found) throw new Error(data.error ?? "We couldn't read that website. Please try again.");
      setFound(data.found as Found);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const rows: [keyof Found, string][] = [
    ["name", "Brand name"],
    ["business", "What you sell"],
    ["style", "Style"],
    ["tone", "How you talk"],
    ["audience", "Who it's for"],
    ["music", "Music feel"],
  ];

  // What each button will really do, so nobody has to guess before pressing it.
  const isEmpty = (key: keyof Found) => {
    const cur = brand[key as keyof Brand];
    return cur === undefined || cur === "" || (Array.isArray(cur) && !cur.length);
  };
  const has = (key: keyof Found) => {
    const v = found?.[key];
    return Array.isArray(v) ? v.length > 0 : Boolean(v);
  };
  const foundKeys = (["colors", ...rows.map(([key]) => key)] as (keyof Found)[]).filter(has);
  const fresh = foundKeys.filter(isEmpty);
  const mark = (key: keyof Found) => <span className={isEmpty(key) ? "brain-tag new" : "brain-tag"}>{isEmpty(key) ? "Will be saved" : "You already have this"}</span>;

  function use(replace: boolean) {
    if (!found) return;
    const n = replace ? foundKeys.length : fresh.length;
    setSaved(`Saved ${n} detail${n === 1 ? "" : "s"} to your brand kit. You can change them below.`);
    const next: Brand = { ...brand };
    const take = <K extends keyof Brand>(k: K, v: Brand[K] | undefined) => {
      if (v === undefined || (Array.isArray(v) && !v.length)) return;
      const cur = brand[k];
      if (replace || cur === undefined || cur === "" || (Array.isArray(cur) && !cur.length)) next[k] = v;
    };
    take("name", found.name);
    take("business", found.business);
    take("style", found.style);
    take("tone", found.tone);
    take("audience", found.audience);
    take("music", found.music);
    take("colors", found.colors);
    take("website", found.website);
    onChange(next);
    setFound(null);
  }

  return (
    <section className="g-step brain-learn">
      <div className="g-head">
        <span className="g-num"><InlineIcon name="brain" /></span>
        <h2>Learn my brand</h2>
        <span className="step-opt">the quick way to fill this page</span>
      </div>
      <p className="muted small">Type your website and we&apos;ll read it for your name, colours, style and the way you talk. Free. You choose what to keep.</p>
      <div className="eleven-row">
        <input className="text-input" placeholder="e.g. glowcandles.com" maxLength={200} value={url} onChange={(e) => setUrl(e.target.value)} aria-label="Your website" />
        <button className="pill" disabled={busy || url.trim().length < 4 || mode === "locked"} onClick={learn}>
          {busy ? "Reading..." : "Learn my brand"}
        </button>
      </div>
      {error && <p className="error small">{error}</p>}
      {saved && !found && <p className="small brain-saved" role="status"><InlineIcon name="check" /> {saved}</p>}
      {found && (
        <div className="brain-found">
          <p className="small">
            <strong>Found on your website.</strong> Not saved yet.
          </p>
          <ul className="brain-found-list">
            {found.colors && found.colors.length > 0 && (
              <li>
                <span className="muted">Colours:</span>{" "}
                {found.colors.map((c) => (
                  <span key={c} className="brand-dot" style={{ background: c }} title={colorName(c)} />
                ))}{" "}
                {found.colors.map(colorName).join(", ")} {mark("colors")}
              </li>
            )}
            {rows
              .filter(([k]) => found[k])
              .map(([k, label]) => (
                <li key={k}>
                  <span className="muted">{label}:</span> {String(found[k])} {mark(k)}
                </li>
              ))}
          </ul>
          <div className="eleven-row">
            {fresh.length > 0 && (
              <button className="pill active" onClick={() => use(false)}>
                Save {fresh.length === foundKeys.length ? "these" : `the ${fresh.length} new`} to my brand kit
              </button>
            )}
            {fresh.length < foundKeys.length && (
              <button className="link-btn" onClick={() => use(true)}>
                Save all {foundKeys.length} and replace mine
              </button>
            )}
            <button className="link-btn" onClick={() => setFound(null)}>
              Not now
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

/** Picks the brand colours from the logo in the kit, in this browser. Free. */
/** The optional extras the Brand brain uses: who it's for, how it talks, what to avoid, music and lettering. */
function MoreAboutBrand({ brand, onChange }: { brand: Brand; onChange: (b: Brand) => void }) {
  const filled = Boolean(brand.audience || brand.tone || brand.avoid || brand.music || brand.font);
  return (
    <details className="brain-more" open={filled}>
      <summary>
        More about your brand <span className="muted small">(optional, makes results more “you”)</span>
      </summary>
      <label className="sub-label" htmlFor="brand-audience">
        Who it&apos;s for
      </label>
      <input
        id="brand-audience"
        className="text-input"
        maxLength={120}
        placeholder="e.g. busy mums who love a cosy home"
        value={brand.audience ?? ""}
        onChange={(e) => onChange({ ...brand, audience: e.target.value })}
      />
      <label className="sub-label" htmlFor="brand-tone">
        How you talk <span className="step-opt">used for voiceovers, ideas and end cards</span>
      </label>
      <input
        id="brand-tone"
        className="text-input"
        maxLength={120}
        placeholder="e.g. warm and friendly, a little cheeky, never pushy"
        value={brand.tone ?? ""}
        onChange={(e) => onChange({ ...brand, tone: e.target.value })}
      />
      <label className="sub-label" htmlFor="brand-avoid">
        Never show or say
      </label>
      <input
        id="brand-avoid"
        className="text-input"
        maxLength={120}
        placeholder="e.g. plastic packaging, the word cheap"
        value={brand.avoid ?? ""}
        onChange={(e) => onChange({ ...brand, avoid: e.target.value })}
      />
      <label className="sub-label" htmlFor="brand-music">
        Music feel for ads
      </label>
      <input
        id="brand-music"
        className="text-input"
        maxLength={80}
        placeholder="e.g. calm acoustic guitar"
        value={brand.music ?? ""}
        onChange={(e) => onChange({ ...brand, music: e.target.value })}
      />
      <div className="sub-label">Lettering on your ad end cards</div>
      <div className="brain-fonts" role="radiogroup" aria-label="Lettering">
        {BRAND_FONTS.map((f: BrandFont) => {
          const css = FONT_CSS[f];
          const on = (brand.font ?? "modern") === f;
          return (
            <button
              key={f}
              type="button"
              role="radio"
              aria-checked={on}
              className={on ? "pill active" : "pill"}
              style={{ fontFamily: css.family, fontWeight: css.weight ?? 800, textTransform: css.upper ? "uppercase" : undefined }}
              onClick={() => onChange({ ...brand, font: f === "modern" ? undefined : f })}
            >
              {FONT_LABELS[f]}
            </button>
          );
        })}
      </div>
    </details>
  );
}

/** What the Brand brain remembers: notes the user added, or ones it learned and they said yes to. */
function BrainNotes({ brain, onChange }: { brain: Brain; onChange: (b: Brain) => void }) {
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  function add() {
    const wish = rememberWish(/^(remember|always|from now on)/i.test(text.trim()) ? text : `remember: ${text}`);
    if (!wish || !wish.ok) {
      setError(wish?.reason ?? "Tell me what to remember.");
      return;
    }
    onChange(addNote(brain, wish.note, "you"));
    setText("");
    setError("");
  }
  return (
    <div className="brain-notes">
      <p className="muted small">
        Things to do in everything you make. Add your own, or say “remember: …” in the chat after any result. When you ask for the same kind of change
        twice, like “brighter”, we&apos;ll offer to remember it for you.
      </p>
      {brain.notes.length > 0 ? (
        <ul className="brain-list">
          {brain.notes.map((n) => (
            <li key={n.id}>
              <span>{n.text}</span>
              {n.from === "learned" && <span className="muted small"> · learned from your changes</span>}
              <button className="link-btn" aria-label={`Forget: ${n.text}`} onClick={() => onChange(removeNote(brain, n.id))}>
                ✕
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted small">Nothing yet.</p>
      )}
      <div className="eleven-row">
        <input
          className="text-input"
          maxLength={120}
          placeholder="e.g. always show the product on a wooden table"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && text.trim()) add();
          }}
          aria-label="Something to remember"
        />
        <button className="pill" disabled={!text.trim()} onClick={add}>
          Remember
        </button>
      </div>
      {error && <p className="error small">{error}</p>}
    </div>
  );
}
