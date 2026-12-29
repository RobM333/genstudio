"use client";

import { useEffect, useRef, useState } from "react";
import type { AppMode } from "@/lib/config";
import { InlineIcon, IconText, stripEmoji } from "./GlassIcon";

// Lets people add their own pictures (product, logo, a person who agreed) so
// ads show the real thing instead of a made-up look-alike. Each upload is
// checked on the server before it can be used.

export type RefKindClient = "product" | "logo" | "person" | "character" | "style";
export type RefItem = { url: string; kind: RefKindClient; token: string; name?: string };

const STORE = "genstudio.refs.v1";
const MAX = 4;
const MAX_SIDE = 2048;
const MAX_BYTES = 3.5 * 1024 * 1024;

const KINDS: { kind: RefKindClient; label: string; hint: string }[] = [
  { kind: "product", label: "📦 Product or item", hint: "Your real product, kept as close to your photo as we can: shape, colours and label." },
  { kind: "logo", label: "🏷️ Logo", hint: "Your logo, reproduced faithfully." },
  { kind: "person", label: "🙂 Me, or someone who agreed", hint: "One adult: you, or someone who said yes. Clear face photo." },
  { kind: "character", label: "🧸 Character or mascot", hint: "Your own cartoon, mascot or invented character. It can act and talk in ads. Not a photo of a real person." },
  { kind: "style", label: "🎨 Style", hint: "A picture whose colours and mood you want to match." },
];

/** Tips for a good photo, per kind. */
const TIPS: Partial<Record<RefKindClient, string[]>> = {
  product: ["A plain background and good light", "The whole product in view, label facing you", "Your own photo, not one from a shop or stock site"],
  person: ["One adult, face clear and well lit", "Nothing covering the face (no sunglasses or hats)", "Only you, or someone who said yes. No children or famous people"],
  logo: ["A PNG with a see-through background works best"],
};

/** What the person confirms before uploading, per kind. */
function consentText(kind: RefKindClient): string {
  if (kind === "product") return "I own this product, or have the right to use this photo, its label and logo. No children shown.";
  if (kind === "person") return "This is me, or an adult who agreed to be shown. No children, no famous people.";
  return "I own this picture, or have permission to use it. No children.";
}

export function loadRefs(): RefItem[] {
  try {
    const raw = localStorage.getItem(STORE);
    const list = raw ? (JSON.parse(raw) as RefItem[]) : [];
    return Array.isArray(list) ? list.filter((r) => r && r.url && r.kind && r.token).slice(0, MAX) : [];
  } catch {
    return [];
  }
}

export function saveRefs(refs: RefItem[]) {
  try {
    localStorage.setItem(STORE, JSON.stringify(refs));
  } catch {
    // storage full or blocked: references just won't be remembered
  }
}

/** Waits for the server's safety check of an uploaded picture; returns the signed picture. */
export async function finishReference(data: { status?: string; requestId?: string; url?: string; checkToken?: string; token?: string; model?: string }, kind: RefKindClient): Promise<{ url: string; token: string }> {
  if (data.status === "COMPLETED") return { url: data.url!, token: data.token! };
  const q = new URLSearchParams({ requestId: data.requestId ?? "", url: data.url ?? "", kind, checkToken: data.checkToken ?? "" });
  if (data.model) q.set("model", data.model);
  for (let i = 0; i < 30; i++) {
    await new Promise((r) => setTimeout(r, 2000));
    const r = await fetch(`/api/reference?${q}`).catch(() => null);
    if (!r) throw new Error("We lost the connection while checking your photo. Check your internet and try again.");
    const done = await r.json().catch(() => ({}));
    if (!r.ok || done.status === "REJECTED" || done.status === "FAILED") throw new Error(done.error ?? "Something went wrong while checking your photo. Please try again.");
    if (done.status === "COMPLETED") return { url: done.url, token: done.token };
    // The server moved the check to a backup checker: follow the new job.
    if (done.requestId && done.checkToken) {
      q.set("requestId", done.requestId);
      q.set("checkToken", done.checkToken);
      if (done.model) q.set("model", done.model);
    }
  }
  throw new Error("Checking your photo took too long. Please try again.");
}

/** Shrinks very large photos in the browser so uploads stay quick and under the size limit. */
export async function shrink(file: File, keepPng: boolean): Promise<Blob> {
  if (file.size <= MAX_BYTES && file.type !== "image/heic") {
    const dims = await new Promise<{ w: number; h: number } | null>((resolve) => {
      const img = new Image();
      img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
      img.onerror = () => resolve(null);
      img.src = URL.createObjectURL(file);
    });
    if (dims && Math.max(dims.w, dims.h) <= MAX_SIDE) return file;
  }
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("resize failed"))), keepPng ? "image/png" : "image/jpeg", 0.9),
  );
}

export default function ReferencesBox({
  refs,
  onChange,
  mode,
  max = MAX,
  kit,
  onSave,
  library,
  openSignal,
  kitSwitch,
  kinds,
  startOpen,
}: {
  refs: RefItem[];
  onChange: (refs: RefItem[]) => void;
  mode: AppMode;
  max?: number;
  kit?: RefItem[]; // the brand kit's pictures, one click to add
  onSave?: (r: RefItem) => void; // saves a picture into the brand kit
  library?: boolean; // shown on the brand kit page: names can be edited
  openSignal?: number; // changes when the Reference button on the prompt box is pressed
  /** The Brand kit switch, so its pictures can be turned off right where they are offered. */
  kitSwitch?: { on: boolean; name?: string; onChange: (on: boolean) => void };
  /** Only these kinds can be added (My Product Studio offers a product or a person). */
  kinds?: RefKindClient[];
  startOpen?: boolean;
}) {
  const [open, setOpen] = useState(!!startOpen || refs.length > 0 || !!library || (kit?.length ?? 0) > 0);
  const offered = kinds ? KINDS.filter((k) => kinds.includes(k.kind)) : KINDS;
  const [kind, setKindRaw] = useState<RefKindClient>(offered[0]?.kind ?? "product");
  // A new kind needs its own confirmation, so the tick is cleared when it changes.
  const setKind = (k: RefKindClient) => {
    if (k !== kind) setConsent(false);
    setKindRaw(k);
  };
  useEffect(() => {
    if (kinds && !kinds.includes(kind)) setKindRaw(kinds[0] ?? "product");
  }, [kinds, kind]);
  const [consent, setConsent] = useState(false);
  const [nudge, setNudge] = useState(false); // upload was pressed before the box was ticked
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (openSignal) setOpen(true);
  }, [openSignal]);
  useEffect(() => {
    // After the box has opened, bring it into view so people see where to add the photo.
    if (openSignal && open) boxRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [openSignal, open]);
  const full = refs.length >= max;
  const fromKit = (kit ?? []).filter((k) => !refs.some((r) => r.url === k.url) && (!kinds || kinds.includes(k.kind)));

  async function upload(file: File) {
    setError(null);
    if (!consent) {
      setError("Please tick the box to confirm you own this picture or have permission.");
      return;
    }
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) {
      setError("Please use a PNG, JPG or WebP picture.");
      return;
    }
    try {
      setBusy("Uploading…");
      const blob = await shrink(file, kind === "logo" && file.type === "image/png");
      const form = new FormData();
      form.append("file", blob, file.name);
      form.append("kind", kind);
      form.append("consent", "yes");
      const res = await fetch("/api/reference", { method: "POST", body: form });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Upload failed.");
      if (data.status !== "COMPLETED") setBusy("Checking the picture…");
      const done = await finishReference(data, kind);
      const name = library ? (kind === "person" ? "" : file.name.replace(/\.[a-z]+$/i, "").slice(0, 40)) : file.name.slice(0, 60);
      onChange([...refs, { url: done.url, token: done.token, kind, name }].slice(0, max));
    } catch (e) {
      setError((e as Error).message || "Upload failed.");
    } finally {
      setBusy(null);
      if (fileInput.current) fileInput.current.value = "";
    }
  }

  if (!open) {
    return (
      <button className="refs-open refs-invite" onClick={() => setOpen(true)}>
        <span className="refs-invite-icon" aria-hidden><InlineIcon name="upload" /></span>
        <span className="refs-invite-text">
          <strong>Add your product photo</strong>
          <span className="muted small">We put your real product into the picture. Or add your logo, yourself, or a style you like.</span>
        </span>
      </button>
    );
  }

  return (
    <div className="refs-box" ref={boxRef}>
      {(!kinds || refs.length > 0) && <div className="refs-head">
        <strong><IconText text={library ? "🖼️ Your pictures" : "📎 Your references"} /></strong>
        <span className="muted small">
          {library
            ? ` Up to ${max}. Name people (for example "Mia") so you can find them again. Pick them in any project with one click.`
            : refs.length > 0
            ? " Used in your next picture. Videos start from that picture."
            : " Add up to 4 pictures. We keep them as close to your photos as we can."}
        </span>
      </div>}

      {refs.length > 0 && (
        <div className="refs-list">
          {refs.map((r, i) => (
            <figure key={r.url} className="ref-thumb">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={r.url} alt={`${r.kind} reference`} />
              {library ? (
                <input
                  className="ref-name"
                  aria-label="Name"
                  maxLength={40}
                  placeholder={stripEmoji(KINDS.find((k) => k.kind === r.kind)?.label ?? r.kind)}
                  value={r.name ?? ""}
                  onChange={(e) => onChange(refs.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))}
                />
              ) : (
                <figcaption><IconText text={r.kind === "person" && r.name ? `🙂 ${r.name}` : KINDS.find((k) => k.kind === r.kind)?.label ?? r.kind} /></figcaption>
              )}
              {onSave && !kit?.some((k) => k.url === r.url) && (
                <button className="ref-save" title="Save to your brand kit, to reuse in any project" onClick={() => onSave(r)}>
                  ☆ Save
                </button>
              )}
              <button
                className="ref-remove"
                aria-label="Remove this reference"
                onClick={() => onChange(refs.filter((_, j) => j !== i))}
              >
                ✕
              </button>
            </figure>
          ))}
        </div>
      )}

      {kitSwitch && !kitSwitch.on && (
        <p className="muted small refs-kit">
          Brand kit is off, so its pictures aren&apos;t offered here.{" "}
          <button className="link-btn" onClick={() => kitSwitch.onChange(true)}>
            Switch it on
          </button>
        </p>
      )}
      {!full && fromKit.length > 0 && (
        <div className="refs-kit">
          <span className="muted small">
            From your brand kit{kitSwitch?.name ? ` (${kitSwitch.name})` : ""}, tap one to use it:{" "}
            {kitSwitch && (
              <button className="link-btn" onClick={() => kitSwitch.onChange(false)}>
                Don&apos;t use my brand kit for this
              </button>
            )}
          </span>
          <div className="refs-list">
            {fromKit.map((k) => (
              <button key={k.url} className="ref-thumb ref-pick" title="Use in this project" onClick={() => onChange([...refs, k].slice(0, max))}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={k.url} alt={`${k.kind} from your brand kit`} />
                <span className="ref-pick-label">＋ <IconText text={k.name || KINDS.find((x) => x.kind === k.kind)?.label} /></span>
              </button>
            ))}
          </div>
        </div>
      )}

      {!full && (
        <>
          <div className="pills refs-kinds">
            {offered.map((k) => (
              <button key={k.kind} className={k.kind === kind ? "pill active" : "pill"} onClick={() => setKind(k.kind)}>
                <IconText text={k.label} />
              </button>
            ))}
          </div>
          {!kinds && <p className="muted small refs-hint">{KINDS.find((k) => k.kind === kind)?.hint}</p>}
          {TIPS[kind] && (
            <ul className="refs-tips">
              {TIPS[kind]!.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          )}
          <input
            ref={fileInput}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) upload(f);
            }}
          />
          {/* The tick sits right beside the button it unlocks, so nobody wonders why upload won't open. */}
          <div className="refs-go">
            <label className={nudge && !consent ? "refs-consent refs-nudge" : "refs-consent"}>
              <input
                type="checkbox"
                checked={consent}
                onChange={(e) => {
                  setConsent(e.target.checked);
                  if (e.target.checked && nudge) setError(null);
                  setNudge(false);
                }}
              />
              <span>{consentText(kind)}</span>
            </label>
            <button
              className="refs-add"
              disabled={!!busy || mode === "locked"}
              onClick={() => {
                if (consent) return fileInput.current?.click();
                setNudge(true);
                setError("Tick the box that starts “" + consentText(kind).split(",")[0].split(".")[0] + "”, then press this button again.");
              }}
            >
              {busy ?? (kind === "product" ? "＋ Add your product photo" : kind === "person" ? "＋ Add the photo" : "＋ Add picture")}
            </button>
            {!consent && !nudge && <span className="muted small refs-why">Tick the box first, then add your photo.</span>}
          </div>
        </>
      )}
      {error && <p className="notice warn small-notice">{error}</p>}
    </div>
  );
}
