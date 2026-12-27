"use client";

import { useState } from "react";
import type { AppMode } from "@/lib/config";
import { COST_NOTE, type AspectRatio } from "@/lib/models";
import { formatCredits } from "@/lib/pricing";
import { LOOK_STYLES, PRODUCT_SIZES, productPrompt, scenesFor, sceneById, type ProductOutput, type Subject } from "@/lib/productscenes";
import type { Template } from "@/lib/templates";
import { GlassIcon, IconText, InlineIcon } from "./GlassIcon";
import ReferencesBox, { type RefItem } from "./ReferencesBox";

// My Product Studio (Rob, 2026-12-04): "Put your product anywhere." Upload your
// product (or yourself, with consent), pick a scene or describe one, then
// choose a picture, a short video or a full ad. Nothing is spent until Generate.

export type ProductJob = { subject: Subject; output: ProductOutput; prompt: string; aspectRatio: AspectRatio; sceneName: string; looks: boolean };

export default function ProductStudio({
  mode,
  refs,
  onRefs,
  kit,
  onSave,
  costs,
  templates,
  onTemplate,
  onMake,
}: {
  mode: AppMode;
  refs: RefItem[];
  onRefs: (refs: RefItem[]) => void;
  kit?: RefItem[];
  onSave?: (r: RefItem) => void;
  /** Estimated cost in USD of a picture and a short video with these pictures. The 4 looks are priced apart from making the chosen one big. */
  costs: { image: number; looks: number; finish: number; video: number };
  /** Product templates from the Templates page, offered as more scenes. */
  templates: Template[];
  onTemplate: (t: Template) => void;
  /** Starts the job; returns a plain error, or null when it started. */
  onMake: (job: ProductJob) => string | null;
}) {
  const [subject, setSubject] = useState<Subject>(refs.some((r) => r.kind === "person") && !refs.some((r) => r.kind === "product") ? "person" : "product");
  const [sceneId, setSceneId] = useState<string | null>("waterfall");
  const [own, setOwn] = useState("");
  const [output, setOutput] = useState<ProductOutput>("image");
  const [looks, setLooks] = useState(true);
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>("1:1");
  const [error, setError] = useState<string | null>(null);

  const scenes = scenesFor(subject);
  const scene = sceneById(sceneId);
  const where = own.trim() || (scene && scenes.includes(scene) ? scene.where : "");
  const hasSubject = refs.some((r) => r.kind === subject);
  const ready = hasSubject && Boolean(where);
  const fourLooks = output === "image" && looks;
  const cost = output === "video" ? costs.video : fourLooks ? costs.looks : costs.image;
  const noun = subject === "product" ? "product" : "photo";

  function make() {
    setError(null);
    if (!hasSubject) return setError(subject === "product" ? "Add your product photo in step 1 first." : "Add the photo in step 1 first.");
    if (!where) return setError("Pick a scene, or describe your own.");
    const err = onMake({ subject, output, prompt: productPrompt(subject, where, output), aspectRatio, sceneName: own.trim() ? "your own scene" : (scene?.name ?? ""), looks: fourLooks });
    if (err) setError(err);
  }

  return (
    <div className="page product-studio">
      <div className="page-head">
        <h1 className="glass-title">
          <GlassIcon name="product" size={30} /> My Product Studio
        </h1>
        <p className="muted">Put your product anywhere, or yourself. Upload a photo, pick a scene, and get a picture or a video with the real thing in it.</p>
      </div>

      <div className="ps-grid">
        <section className="g-step ps-step">
          <div className="g-head">
            <span className="g-num">1</span>
            <h2>{subject === "product" ? "Add your product photo" : "Add your photo"}</h2>
          </div>
          <div className="pills ps-subject" role="group" aria-label="What goes in the scene">
            <button className={subject === "product" ? "pill active" : "pill"} onClick={() => setSubject("product")}>
              <InlineIcon name="box" /> A product or item
            </button>
            <button className={subject === "person" ? "pill active" : "pill"} onClick={() => setSubject("person")}>
              <InlineIcon name="person" /> Me, or someone who agreed
            </button>
          </div>
          <ReferencesBox
            key={subject}
            refs={refs}
            onChange={onRefs}
            mode={mode}
            kit={kit}
            onSave={onSave}
            kinds={subject === "product" ? ["product", "logo"] : ["person"]}
            startOpen
          />
        </section>

        <section className="g-step ps-step">
          <div className="g-head">
            <span className="g-num">2</span>
            <h2>Pick a scene, or describe your own</h2>
          </div>
          <div className="ps-scenes" role="list">
            {scenes.map((s) => (
              <button
                key={s.id}
                role="listitem"
                className={!own.trim() && sceneId === s.id ? "ps-scene active" : "ps-scene"}
                onClick={() => {
                  setSceneId(s.id);
                  setOwn("");
                }}
              >
                <span className="ps-swatch" style={{ background: s.swatch }} aria-hidden />
                <span className="ps-scene-name">{s.name}</span>
              </button>
            ))}
          </div>
          <label className="sub-label" htmlFor="ps-own">
            Or describe your own
          </label>
          <input
            id="ps-own"
            className="text-input"
            maxLength={300}
            placeholder={subject === "product" ? "on a frosted glass shelf with pine branches and soft snow" : "walking through a sunny flower market in Paris"}
            value={own}
            onChange={(e) => setOwn(e.target.value)}
          />
          {subject === "product" && templates.length > 0 && (
            <details className="ps-more">
              <summary>More ideas from Templates</summary>
              <div className="pills">
                {templates.map((t) => (
                  <button key={t.id} className="pill" onClick={() => onTemplate(t)} title={t.use}>
                    <IconText text={`${t.emoji} ${t.name}`} />
                  </button>
                ))}
              </div>
              <p className="muted small">Opens the template with your product photo already added.</p>
            </details>
          )}
        </section>

        <section className="g-step ps-step">
          <div className="g-head">
            <span className="g-num">3</span>
            <h2>Picture or video?</h2>
          </div>
          <div className="pills" role="group" aria-label="Picture or video">
            <button className={output === "image" ? "pill active" : "pill"} onClick={() => setOutput("image")}>
              <InlineIcon name="image" /> Picture
            </button>
            <button className={output === "video" ? "pill active" : "pill"} onClick={() => setOutput("video")}>
              <InlineIcon name="video" /> Video, 5 seconds
            </button>
            <button className={output === "ad" ? "pill active" : "pill"} onClick={() => setOutput("ad")}>
              <InlineIcon name="ad" /> Full ad with voice
            </button>
          </div>
          {output === "image" && (
            <>
              <div className="sub-label">How many</div>
              <div className="pills" role="group" aria-label="How many pictures">
                <button className={looks ? "pill active" : "pill"} onClick={() => setLooks(true)}>
                  <InlineIcon name="templates" /> 4 preview looks, choose your favourite
                </button>
                <button className={!looks ? "pill active" : "pill"} onClick={() => setLooks(false)}>
                  Just one picture
                </button>
              </div>
              {looks && (
                <p className="muted small ps-looks-note">
                  {LOOK_STYLES.map((l) => l.label).join(", ")}. You see them as small previews, pick your favourite, then press Make it to get it full size, sharp and ready to download.
                </p>
              )}
            </>
          )}
          <div className="sub-label">Size</div>
          <div className="pills" role="group" aria-label="Size">
            {PRODUCT_SIZES.map((s) => (
              <button key={s.aspectRatio} className={aspectRatio === s.aspectRatio ? "pill active" : "pill"} onClick={() => setAspectRatio(s.aspectRatio)}>
                {s.label}
              </button>
            ))}
          </div>
        </section>

        <section className="g-step ps-step g-go">
          <div className="g-head">
            <span className="g-num">4</span>
            <h2>Make it</h2>
          </div>
          <button className="generate" onClick={make} disabled={mode === "locked" || !ready}>
            <span className="generate-label">{output === "ad" ? "Plan my ad" : output === "video" ? "Generate video" : fourLooks ? "Make 4 preview looks" : "Generate picture"}</span>
            <span className="generate-cost">{output === "ad" ? "See the price first" : mode === "demo" ? "Free" : `est. ${formatCredits(cost)}`}</span>
          </button>
          {fourLooks && (
            <p className="ps-two-prices">
              This price is for the 4 small previews. The full-size picture of your favourite is a <strong>separate charge, {mode === "demo" ? "free in demo" : `est. ${formatCredits(costs.finish)}`}</strong>, and you see it again before you press Make it.
            </p>
          )}
          {error && <p className="error small">{error}</p>}
          <p className="hint">
            {output === "ad"
              ? "Opens Full ad with your photo added. You see the plan and an estimated price before anything is made."
              : `We keep your ${noun} as close to your photo as we can${subject === "product" ? " and check it before you see it" : ""}. Very small print can come out soft.`}{" "}
            {output !== "ad" && (mode === "demo" ? `Free in demo mode (live estimate ${formatCredits(cost)}).` : COST_NOTE)}
          </p>
          {!hasSubject && <p className="muted small">Add your {subject === "product" ? "product photo" : "photo"} in step 1 to start.</p>}
        </section>
      </div>
    </div>
  );
}
