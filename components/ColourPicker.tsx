"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { colorName } from "@/lib/brand";
import { colorsFromPixels } from "@/lib/brandbrain";
import { cleanHex, hexToHsv, hsvToHex, placeColour, QUICK_COLOURS, rgbToHex, type Hsv } from "@/lib/colorpick";
import { IconText } from "./GlassIcon";

// The Brand kit colour picker: choose a colour exactly (palette, shade box, or a hex code),
// or take colours from your website or from a picture / logo you upload. All free.

type Tab = "pick" | "site" | "image";

/** Load a picture into a canvas (max 480px wide) so we can read its colours. */
async function pictureCanvas(url: string): Promise<HTMLCanvasElement> {
  const img = new Image();
  img.crossOrigin = "anonymous";
  await new Promise<void>((ok, bad) => {
    img.onload = () => ok();
    img.onerror = () => bad(new Error("We couldn't open that picture."));
    img.src = url;
  });
  const c = document.createElement("canvas");
  const w = Math.min(480, img.naturalWidth || 480);
  c.width = w;
  c.height = Math.max(1, Math.round((img.naturalHeight / Math.max(1, img.naturalWidth)) * w));
  c.getContext("2d", { willReadFrequently: true })!.drawImage(img, 0, 0, c.width, c.height);
  return c;
}

/** The main colours of a picture, worked out in this browser (free). */
export async function pictureColors(url: string, max = 3): Promise<string[]> {
  const big = await pictureCanvas(url);
  const c = document.createElement("canvas");
  c.width = 96;
  c.height = Math.max(1, Math.round((big.height / big.width) * 96));
  const ctx = c.getContext("2d")!;
  ctx.drawImage(big, 0, 0, c.width, c.height);
  return colorsFromPixels(ctx.getImageData(0, 0, c.width, c.height).data, max);
}

export default function ColourPicker({
  colors,
  editAt,
  onColors,
  onClose,
  website,
  logoUrl,
  locked,
}: {
  colors: string[];
  /** Which colour is being changed; undefined means adding a new one. */
  editAt?: number;
  onColors: (c: string[]) => void;
  onClose: () => void;
  website?: string;
  logoUrl?: string;
  locked?: boolean;
}) {
  const start = (editAt !== undefined ? colors[editAt] : undefined) ?? "#f5a623";
  const [tab, setTab] = useState<Tab>("pick");
  const [hsv, setHsv] = useState<Hsv>(() => hexToHsv(start));
  const [hexText, setHexText] = useState(start);
  const chosen = hsvToHex(hsv);
  const editing = editAt !== undefined;

  function choose(hex: string) {
    const c = cleanHex(hex);
    if (!c) return;
    setHsv(hexToHsv(c));
    setHexText(c);
  }
  function setFromHsv(next: Hsv) {
    setHsv(next);
    setHexText(hsvToHex(next));
  }
  function save() {
    onColors(placeColour(colors, chosen, editAt));
    onClose();
  }
  function useAll(found: string[]) {
    onColors(found.slice(0, 3));
    onClose();
  }

  const already = !editing && colors.includes(chosen);
  const tabs: [Tab, string][] = [
    ["pick", "🎨 Pick a colour"],
    ["site", "🌐 From my website"],
    ["image", "🖼️ From a picture or logo"],
  ];

  return (
    <div className="cp" role="dialog" aria-label={editing ? "Change this colour" : "Add a colour"}>
      <div className="cp-tabs" role="tablist">
        {tabs.map(([t, label]) => (
          <button key={t} role="tab" aria-selected={tab === t} className={`pill${tab === t ? " active" : ""}`} onClick={() => setTab(t)}>
            <IconText text={label} />
          </button>
        ))}
      </div>

      {tab === "pick" && <PickTab hsv={hsv} onHsv={setFromHsv} onChoose={choose} chosen={chosen} />}
      {tab === "site" && <SiteTab website={website} locked={locked} chosen={chosen} onChoose={choose} onUseAll={useAll} />}
      {tab === "image" && <ImageTab logoUrl={logoUrl} chosen={chosen} onChoose={choose} onUseAll={useAll} />}

      <div className="cp-foot">
        <span className="cp-preview" style={{ background: chosen }} aria-hidden />
        <div className="cp-foot-text">
          <strong>{colorName(chosen)}</strong>
          <label className="cp-hex">
            <span className="muted small">Colour code</span>
            <input
              className="text-input"
              value={hexText}
              maxLength={7}
              spellCheck={false}
              aria-label="Colour code, like #f5a623"
              onChange={(e) => {
                setHexText(e.target.value);
                const c = cleanHex(e.target.value);
                if (c) setHsv(hexToHsv(c));
              }}
              onBlur={() => setHexText(chosen)}
            />
          </label>
        </div>
        <div className="cp-actions">
          <button className="link-btn" onClick={onClose}>
            Cancel
          </button>
          <button className="pill active" disabled={already} onClick={save}>
            {already ? "Already in your kit" : editing ? "Save colour" : "Add this colour"}
          </button>
        </div>
      </div>
    </div>
  );
}

function Swatches({ list, chosen, onChoose, label }: { list: string[]; chosen: string; onChoose: (c: string) => void; label: string }) {
  return (
    <div className="cp-swatches" role="listbox" aria-label={label}>
      {list.map((c) => (
        <button
          key={c}
          role="option"
          aria-selected={c === chosen}
          className={`cp-swatch${c === chosen ? " on" : ""}`}
          style={{ background: c }}
          title={`${colorName(c)} ${c}`}
          aria-label={`${colorName(c)} ${c}`}
          onClick={() => onChoose(c)}
        />
      ))}
    </div>
  );
}

function PickTab({ hsv, onHsv, onChoose, chosen }: { hsv: Hsv; onHsv: (h: Hsv) => void; onChoose: (c: string) => void; chosen: string }) {
  const box = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);

  function at(e: PointerEvent<HTMLDivElement>) {
    const r = box.current!.getBoundingClientRect();
    const s = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
    const v = 1 - Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
    onHsv({ ...hsv, s, v });
  }
  function keys(e: KeyboardEvent<HTMLDivElement>) {
    const step = e.shiftKey ? 0.1 : 0.02;
    const d: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
    const m = d[e.key];
    if (!m) return;
    e.preventDefault();
    onHsv({ ...hsv, s: Math.min(1, Math.max(0, hsv.s + m[0])), v: Math.min(1, Math.max(0, hsv.v + m[1])) });
  }

  return (
    <div className="cp-pick">
      <p className="muted small">Tap a colour, then drag in the box to make it lighter, darker or softer. Or type your exact colour code below.</p>
      <Swatches list={QUICK_COLOURS} chosen={chosen} onChoose={onChoose} label="Ready-made colours" />
      <div
        ref={box}
        className="cp-box"
        style={{ backgroundColor: hsvToHex({ h: hsv.h, s: 1, v: 1 }) }}
        tabIndex={0}
        role="slider"
        aria-label="Shade: left is softer, right is stronger, up is lighter, down is darker"
        aria-valuetext={chosen}
        onPointerDown={(e) => {
          dragging.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          at(e);
        }}
        onPointerMove={(e) => dragging.current && at(e)}
        onPointerUp={() => (dragging.current = false)}
        onPointerCancel={() => (dragging.current = false)}
        onKeyDown={keys}
      >
        <span className="cp-dot" style={{ left: `${hsv.s * 100}%`, top: `${(1 - hsv.v) * 100}%`, background: chosen }} />
      </div>
      <input
        type="range"
        className="cp-hue"
        min={0}
        max={359}
        value={Math.round(hsv.h)}
        aria-label="Colour"
        onChange={(e) => onHsv({ ...hsv, h: Number(e.target.value), s: hsv.s || 0.8, v: hsv.v || 0.9 })}
      />
    </div>
  );
}

function SiteTab({
  website,
  locked,
  chosen,
  onChoose,
  onUseAll,
}: {
  website?: string;
  locked?: boolean;
  chosen: string;
  onChoose: (c: string) => void;
  onUseAll: (c: string[]) => void;
}) {
  const [url, setUrl] = useState(website ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [found, setFound] = useState<string[] | null>(null);

  async function find() {
    setError("");
    setFound(null);
    setBusy(true);
    try {
      const res = await fetch("/api/brandlearn", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.found) throw new Error(data.error ?? "We couldn't read that website. Please try again.");
      const list = ((data.found.colors ?? []) as string[]).map(cleanHex).filter(Boolean);
      if (!list.length) throw new Error("We couldn't find clear colours on that website. Try a picture of your logo instead.");
      setFound(list);
      onChoose(list[0]);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="cp-site">
      <p className="muted small">Type your website and we&apos;ll find the colours it uses. Free.</p>
      <div className="eleven-row">
        <input
          className="text-input"
          placeholder="e.g. glowcandles.com"
          maxLength={200}
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && url.trim().length >= 4 && !busy && find()}
          aria-label="Your website"
        />
        <button className="pill" disabled={busy || url.trim().length < 4 || locked} onClick={find}>
          {busy ? "Looking..." : "Find my colours"}
        </button>
      </div>
      {error && <p className="error small">{error}</p>}
      {found && (
        <>
          <p className="small">Tap one to choose it:</p>
          <Swatches list={found} chosen={chosen} onChoose={onChoose} label="Colours from your website" />
          {found.length > 1 && (
            <button className="link-btn" onClick={() => onUseAll(found)}>
              Use these {Math.min(3, found.length)} as my brand colours
            </button>
          )}
        </>
      )}
    </div>
  );
}

function ImageTab({
  logoUrl,
  chosen,
  onChoose,
  onUseAll,
}: {
  logoUrl?: string;
  chosen: string;
  onChoose: (c: string) => void;
  onUseAll: (c: string[]) => void;
}) {
  const [src, setSrc] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [found, setFound] = useState<string[] | null>(null);
  const holder = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const own = useRef("");

  useEffect(() => () => {
    if (own.current) URL.revokeObjectURL(own.current);
  }, []);

  async function load(url: string) {
    setError("");
    setFound(null);
    setBusy(true);
    try {
      const c = await pictureCanvas(url);
      c.getContext("2d")!.getImageData(0, 0, 1, 1); // fails early if the picture can't be read
      canvas.current = c;
      c.className = "cp-canvas";
      c.title = "Tap the picture to take that exact colour";
      c.onclick = (e) => {
        const r = c.getBoundingClientRect();
        const x = Math.floor(((e.clientX - r.left) / r.width) * c.width);
        const y = Math.floor(((e.clientY - r.top) / r.height) * c.height);
        const [R, G, B, A] = c.getContext("2d")!.getImageData(x, y, 1, 1).data;
        if (A > 128) onChoose(rgbToHex(R, G, B)); // see-through spots have no colour
      };
      holder.current?.replaceChildren(c);
      setSrc(url);
      const list = await pictureColors(url, 6);
      setFound(list);
      if (list.length) onChoose(list[0]);
    } catch {
      setError("We couldn't read the colours in that picture. Try a PNG or JPG.");
      holder.current?.replaceChildren();
      setSrc("");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="cp-image">
      <p className="muted small">Upload your logo or any picture with your colours. We&apos;ll find the main ones, or tap the picture to take an exact colour. It stays on your device.</p>
      <div className="eleven-row">
        <label className="pill cp-upload">
          {busy ? "Reading..." : src ? "Choose another picture" : "Upload a picture"}
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (!f) return;
              if (own.current) URL.revokeObjectURL(own.current);
              own.current = URL.createObjectURL(f);
              load(own.current);
            }}
          />
        </label>
        {logoUrl && (
          <button className="link-btn" disabled={busy} onClick={() => load(logoUrl)}>
            Use the logo in my kit
          </button>
        )}
      </div>
      {error && <p className="error small">{error}</p>}
      <div ref={holder} className="cp-canvas-wrap" />
      {found && found.length > 0 && (
        <>
          <p className="small">Main colours in this picture, tap one to choose it:</p>
          <Swatches list={found} chosen={chosen} onChoose={onChoose} label="Colours from your picture" />
          {found.length > 1 && (
            <button className="link-btn" onClick={() => onUseAll(found)}>
              Use the top {Math.min(3, found.length)} as my brand colours
            </button>
          )}
        </>
      )}
      {found && !found.length && <p className="muted small">No strong colours found. Tap the picture to take one yourself.</p>}
    </div>
  );
}
