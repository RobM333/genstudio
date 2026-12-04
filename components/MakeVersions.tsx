"use client";

// "Make versions" (Rob, 2026-12-04): one button under a finished ad or a My
// Product Studio picture, a short choice of how many, the price range, then the
// versions side by side with one clear next step (Download all).

import { useState, type ReactNode } from "react";
import { InlineIcon } from "./GlassIcon";
import { formatCost, COST_NOTE } from "@/lib/models";
import type { AdScene } from "@/lib/adplan";
import { SHAPE_PX, VERSION_COUNTS, type VersionCount, type VersionShape } from "@/lib/versions";
import type { ProductScene } from "@/lib/productscenes";

type Mode = "demo" | "locked" | "live";

const PROMISE = "Every version is checked before you see it. Failed jobs give their credits back automatically, and a version you turn down gets one free remake.";

function Price({ mode, usd }: { mode: Mode; usd: number }) {
  return <span className="generate-cost">{mode === "demo" ? "Free" : `est. ${formatCost(usd)}`}</span>;
}

function HowMany({ value, onChange, noun }: { value: VersionCount; onChange: (n: VersionCount) => void; noun: string }) {
  return (
    <div className="pill-row mv-count" role="radiogroup" aria-label="How many?">
      {VERSION_COUNTS.map((n) => (
        <button key={n} role="radio" aria-checked={value === n} className={value === n ? "pill active" : "pill"} onClick={() => onChange(n)}>
          {n} {noun}
        </button>
      ))}
    </div>
  );
}

/** Under a finished full ad: new opening hooks, written first (no cost), then made. */
export function AdVersionsPanel(props: {
  mode: Mode;
  /** The price of these hooks (or, before they're written, of a typical set of this many). */
  price: (count: VersionCount, hooks?: AdScene[]) => number;
  talking: boolean;
  writeHooks: (count: VersionCount) => Promise<{ hooks?: AdScene[]; error?: string }>;
  onMake: (hooks: AdScene[]) => string | null;
  onClose: () => void;
}) {
  const [count, setCount] = useState<VersionCount>(3);
  const [hooks, setHooks] = useState<AdScene[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function write(n: VersionCount = count) {
    setBusy(true);
    setError(null);
    const r = await props.writeHooks(n);
    setBusy(false);
    if (r.hooks?.length) setHooks(r.hooks);
    else setError(r.error ?? "Couldn't write new openings right now. Try again in a moment.");
  }
  const editLine = (i: number, voice: string) => setHooks((h) => (h ? h.map((x, j) => (j === i ? { ...x, voice } : x)) : h));
  const ready = hooks?.length && hooks.every((h) => h.voice.trim());

  return (
    <div className="mv-panel" role="region" aria-label="Make versions of this ad">
      <div className="mv-head">
        <h3><InlineIcon name="versions" /> Make versions of this ad</h3>
        <button className="link" onClick={props.onClose}>Close</button>
      </div>
      <p className="muted small mv-sub">
        Same ad, a new opening each time: a new first {5} seconds and first line. Test a few and keep the one people stop for.
      </p>

      <p className="mv-q"><span className="mv-num">1</span>How many?</p>
      <HowMany
        value={count}
        noun="versions"
        onChange={(n) => {
          setCount(n);
          if (hooks) setHooks(null);
        }}
      />

      <p className="mv-q"><span className="mv-num">2</span>Check the opening lines</p>
      {!hooks ? (
        <button className="btn mv-write" disabled={busy} onClick={() => write()}>
          {busy ? <><span className="spinner small" /> Writing {count} openings...</> : <><InlineIcon name="pencil" /> Write {count} new openings</>}
        </button>
      ) : (
        <>
          <ol className="mv-lines">
            {hooks.map((h, i) => (
              <li key={i}>
                <span className="mv-letter">{String.fromCharCode(65 + i)}</span>
                <span className="mv-line">
                  <input className="text-input" maxLength={200} value={h.voice} onChange={(e) => editLine(i, e.target.value)} aria-label={`Opening line ${String.fromCharCode(65 + i)}`} />
                  <span className="muted small">{h.visual}</span>
                </span>
              </li>
            ))}
          </ol>
          <button className="link small" disabled={busy} onClick={() => write()}>{busy ? "Writing..." : "Write new lines"}</button>
        </>
      )}
      <p className="muted small mv-note">Writing the lines costs nothing. {props.talking ? "Someone says your opening on screen, so each version costs a little more." : ""}</p>
      {error && <p className="error small">{error}</p>}

      <button className="generate mv-go" disabled={!ready || busy} onClick={() => hooks && setError(props.onMake(hooks))}>
        <span className="generate-label">Make {count} versions</span>
        <Price mode={props.mode} usd={props.price(count, hooks ?? undefined)} />
      </button>
      <p className="muted small mv-note">{COST_NOTE} {PROMISE}</p>
    </div>
  );
}

/** Under a finished My Product Studio picture: the same product in new scenes, in every shape if asked. */
export function PictureVersionsPanel(props: {
  mode: Mode;
  scenes: (count: VersionCount) => ProductScene[];
  price: (count: VersionCount, everyShape: boolean) => number;
  onMake: (scenes: ProductScene[], everyShape: boolean) => void;
  onClose: () => void;
}) {
  const [count, setCount] = useState<VersionCount>(3);
  const [everyShape, setEveryShape] = useState(true);
  const scenes = props.scenes(count);
  return (
    <div className="mv-panel" role="region" aria-label="Make versions of this picture">
      <div className="mv-head">
        <h3><InlineIcon name="versions" /> Make versions of this picture</h3>
        <button className="link" onClick={props.onClose}>Close</button>
      </div>
      <p className="muted small mv-sub">Same product, new scenes. We check every one against your photo.</p>

      <p className="mv-q"><span className="mv-num">1</span>How many new scenes?</p>
      <HowMany value={count} noun="scenes" onChange={setCount} />
      <p className="muted small mv-note">{scenes.map((s) => s.name).join(", ")}.</p>

      <p className="mv-q"><span className="mv-num">2</span>Shapes</p>
      <label className="mv-toggle">
        <input type="checkbox" checked={everyShape} onChange={(e) => setEveryShape(e.target.checked)} />
        <span>Every shape: Tall 9:16, Square 1:1 and Wide 16:9</span>
      </label>
      <p className="muted small mv-note">{everyShape ? "AI fills in the edges for the other shapes, so nothing is cut off." : "Each version comes in this picture's shape."}</p>

      <button className="generate mv-go" disabled={!scenes.length} onClick={() => props.onMake(scenes, everyShape)}>
        <span className="generate-label">Make {scenes.length} versions</span>
        <Price mode={props.mode} usd={props.price(count, everyShape)} />
      </button>
      <p className="muted small mv-note">{COST_NOTE} {PROMISE}</p>
    </div>
  );
}

export type VersionCard = {
  id: string;
  name: string;
  line?: string;
  status: "pending" | "done" | "failed";
  checked?: boolean;
  shapes?: { shape: VersionShape; url?: string; state: "making" | "done" | "failed" }[];
};

/** The versions side by side. Tap one to see it big; Download all is the next step. */
export function VersionsRow(props: {
  cards: VersionCard[];
  selectedId: string;
  isAd: boolean;
  thumb: (id: string) => ReactNode;
  onSelect: (id: string) => void;
  onDownloadAll: () => void;
  onMore: () => void;
  onDownloadShape: (id: string, shape: VersionShape, url: string) => void;
}) {
  const { cards } = props;
  const working = cards.some((c) => c.status === "pending" || c.shapes?.some((s) => s.state === "making"));
  const files = cards.reduce((n, c) => n + (c.status === "done" ? 1 + (c.shapes?.filter((s) => s.state === "done").length ?? 0) : 0), 0);
  const sel = cards.find((c) => c.id === props.selectedId);
  return (
    <div className="mv-results">
      <div className="mv-results-head">
        <div>
          <span className="mv-kicker">Your versions, side by side</span>
          <strong>{working ? "Your versions are on their way" : props.isAd ? "Pick your best one" : "Pick your best ones"}</strong>
        </div>
        <div className="mv-results-actions">
          <button className="btn btn-small" onClick={props.onMore}>Make more</button>
          <button className="btn btn-light mv-all" disabled={!files} onClick={props.onDownloadAll}>
            <InlineIcon name="download" /> Download all{files ? ` (${files})` : ""}
          </button>
        </div>
      </div>
      <div className="mv-row" role="list" style={{ gridTemplateColumns: `repeat(${Math.min(cards.length, 6)}, minmax(0, 1fr))` }}>
        {cards.map((c) => (
          <button key={c.id} role="listitem" className={c.id === props.selectedId ? "mv-card active" : "mv-card"} onClick={() => props.onSelect(c.id)}>
            <span className={props.isAd ? "mv-pic tall" : "mv-pic"}>
              {c.status === "done" ? props.thumb(c.id) : <span className="film-state">{c.status === "failed" ? "!" : <span className="spinner small" />}</span>}
            </span>
            <span className="mv-name">{c.name}</span>
            {c.line && <span className="mv-hook">“{c.line}”</span>}
            {c.status === "done" && c.checked && <span className="mv-checked"><InlineIcon name="check" /> Checked</span>}
            {c.status === "failed" && <span className="muted small">Didn&apos;t work. Credits back.</span>}
            {c.shapes && c.status === "done" && <span className="muted small">{c.shapes.filter((s) => s.state === "done").length + 1} shapes</span>}
          </button>
        ))}
      </div>
      {sel?.shapes && sel.status === "done" && (
        <div className="mv-shapes">
          <span className="muted small">This version in other shapes:</span>
          {sel.shapes.map((s) => (
            <button key={s.shape} className="pill" disabled={s.state !== "done" || !s.url} onClick={() => s.url && props.onDownloadShape(sel.id, s.shape, s.url)}>
              {s.state === "making" ? <span className="spinner small" /> : <InlineIcon name="download" />} {SHAPE_PX[s.shape].label}
              {s.state === "failed" ? " (couldn't fill)" : ""}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
