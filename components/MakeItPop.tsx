"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { AppMode } from "@/lib/config";
import type { BrandInfo } from "@/lib/brand";
import { AD_LANGUAGES } from "@/lib/adplan";
import { timeLabel, type ViewBox, type Word } from "@/lib/clips";
import { MUSIC_MODEL } from "@/lib/models";
import { ALL_ON, editPhrase, faceFits, FEELS, MAX_HOOK, MAX_POP_BYTES, MAX_POP_SECONDS, MIN_POP_SECONDS, MUSIC_SECONDS, musicCost, outputSize, phrasesFrom, planWithRules, POP_NAME, popCost, soundCues, type Feel, type Phrase, type PopPlan, type PopShape, type PopSwitches } from "@/lib/pop";
import { formatCreditRange } from "@/lib/pricing";
import { checkPrompt } from "@/lib/safety";
import { listenWords, tool, uploadLong, whoIsWhere, type MadeClip } from "./ClipMyVideo";
import { GlassIcon, InlineIcon } from "./GlassIcon";
import type { GlassName } from "./GlassIcon";
import { drawFrame, fontsReady, sceneFor, type Ctx2D, type Look, type Picture } from "./popDraw";
import { mixSound, openMusic, voiceForListening } from "./popSound";
import type { OpenVideo } from "./popRender";
import PopPlayer from "./PopPlayer";
import PostPack from "./PostPack";

// "Make it pop": the person's own talking video with an opening line, captions,
// zooms, sounds and music added (lib/pop.ts). They watch it with everything on
// first, change what they like, and then their own browser saves the video.

const KEY = "toastyfly.pop.v1";
const VIDEO_TYPES = ["video/mp4", "video/quicktime", "video/webm"];

/** What was already worked out (and paid for) for a video, so picking the same file again is free. */
type Known = { id: string; phrases: Phrase[]; plan: PopPlan; face: ViewBox | null; musicUrl: string };
type Made = { url: string; local: string; id: string; seconds: number };

const fileId = (f: File, lang: string) => `${f.name}|${f.size}|${f.lastModified}|${lang}`;

function known(): Known[] {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}
function remember(k: Known) {
  try {
    localStorage.setItem(KEY, JSON.stringify([k, ...known().filter((x) => x.id !== k.id)].slice(0, 5)));
  } catch {
    // storage full: it just won't be remembered
  }
}

/** Demo mode has no AI to listen, so sample words stand in. */
function demoWords(seconds: number): Word[] {
  const say = "These are sample captions. Your real words show up here once we listen. Pretty neat, right? Try each feel and see what pops.".split(" ");
  const each = 0.36;
  return say.map((text, i) => ({ text, start: 0.3 + i * each, end: 0.3 + i * each + 0.3 })).filter((w) => w.end < seconds);
}

const why = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong. Please try again.");

export default function MakeItPop({ mode, brand, language, onSaved }: { mode: AppMode; brand?: BrandInfo; language: string; onSaved: (clip: MadeClip) => void }) {
  const demo = mode === "demo";
  const [file, setFile] = useState<File | null>(null);
  const [src, setSrc] = useState("");
  const [open, setOpen] = useState<OpenVideo | null>(null);
  const [lang, setLang] = useState(language);
  const [feel, setFeel] = useState<Feel>("punchy");
  const [shape, setShape] = useState<PopShape>("tall");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [note, setNote] = useState("");

  const [phrases, setPhrases] = useState<Phrase[] | null>(null);
  const [plan, setPlan] = useState<PopPlan | null>(null);
  const [face, setFace] = useState<ViewBox | null>(null);
  const [music, setMusic] = useState<AudioBuffer | null>(null);
  const [musicWords, setMusicWords] = useState("");
  const [on, setOn] = useState<PopSwitches>(ALL_ON);
  const [fixing, setFixing] = useState(false);
  const [changing, setChanging] = useState(false);
  const [sound, setSound] = useState<AudioBuffer | null>(null);

  const [progress, setProgress] = useState(0);
  const [saving, setSaving] = useState<"" | "drawing" | "keeping">("");
  const [made, setMade] = useState<Made | null>(null);
  const stop = useRef(false);
  const picker = useRef<HTMLInputElement>(null);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      stop.current = true;
    };
  }, []);

  const working = !!busy || !!saving;
  useEffect(() => {
    if (!working) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [working]);

  const seconds = open?.seconds ?? 0;
  const price = (r: [number, number]) => (demo ? `Free in demo · live est. ${formatCreditRange(r)}` : `est. ${formatCreditRange(r)}`);
  const already = file ? known().find((k) => k.id === fileId(file, lang)) : undefined;

  const look = useMemo<Look | null>(() => {
    if (!open || !phrases || !plan) return null;
    return { feel, switches: on, hook: plan.hook.trim(), phrases, zooms: plan.zooms, src: { w: open.w, h: open.h }, out: outputSize(open.w, open.h, shape), face };
  }, [open, phrases, plan, feel, on, shape, face]);

  const prepare = useMemo(
    () =>
      look &&
      ((c: Ctx2D) => {
        const scene = sceneFor(c, look);
        return (ctx: Ctx2D, t: number, picture: Picture | null) => void (picture && drawFrame(ctx, scene, t, picture));
      }),
    [look],
  );

  // The soundtrack is mixed again whenever something in it changes.
  const zooms = plan?.zooms;
  useEffect(() => {
    if (!open || !phrases || !zooms) return;
    let old = false;
    setSound(null);
    mixSound({ voice: open.voice, music: on.music ? music : null, cues: soundCues(zooms, on, feel), phrases, feel, seconds: open.seconds })
      .then((s) => !old && setSound(s))
      .catch(() => !old && setError("Your browser couldn't mix the sound. Please close other tabs and try again."));
    return () => {
      old = true;
    };
  }, [open, phrases, zooms, music, on, feel]);

  /** Any change means the finished video is out of date, so making it again is offered. */
  function change(fn: () => void) {
    setMade(null);
    fn();
  }

  function startOver() {
    if (src) URL.revokeObjectURL(src);
    if (made) URL.revokeObjectURL(made.local);
    setFile(null);
    setSrc("");
    setOpen(null);
    setPhrases(null);
    setPlan(null);
    setFace(null);
    setMusic(null);
    setSound(null);
    setMade(null);
    setError("");
    setNote("");
    setOn(ALL_ON);
    setFixing(false);
    setChanging(false);
  }

  async function onFile(f: File | undefined) {
    if (picker.current) picker.current.value = "";
    if (!f || working) return;
    startOver();
    if (!VIDEO_TYPES.includes(f.type)) return setError("Please use an MP4, MOV or WebM video.");
    if (f.size > MAX_POP_BYTES) return setError("That video is over 500 MB. Please export it at 1080p and try again.");
    setBusy("Opening your video…");
    try {
      const { canMake, openVideo } = await import("./popRender");
      // Checked before anything is paid for.
      if (!(await canMake(1080, 1920))) throw new Error(`${POP_NAME} needs an up-to-date Chrome or Edge on a computer. This browser can't save videos yet.`);
      const v = await openVideo(f, MAX_POP_SECONDS);
      if (v.seconds < MIN_POP_SECONDS) throw new Error("That video is too short. Please use one with at least a few seconds of talking.");
      if (!alive.current) return;
      setOpen(v);
      setShape(v.w > v.h ? "original" : "tall");
      setSrc(URL.createObjectURL(f));
      setFile(f);
    } catch (e) {
      setError(why(e));
    } finally {
      setBusy("");
    }
  }

  async function makeMusic(prompt: string): Promise<{ url: string; buffer: AudioBuffer }> {
    const url = await tool({ tool: "music", prompt, seconds: Math.min(MUSIC_SECONDS, Math.max(10, Math.ceil(seconds))) }, MUSIC_MODEL.id);
    return { url, buffer: await openMusic(url) };
  }

  async function show() {
    if (!file || !open) return;
    setError("");
    setNote("");
    const id = fileId(file, lang);
    try {
      await fontsReady();
      if (already) {
        setPhrases(already.phrases);
        setPlan(already.plan);
        setFace(already.face);
        setMusicWords(already.plan.music);
        if (already.musicUrl) {
          setBusy("Getting your music…");
          setMusic(await openMusic(already.musicUrl).catch(() => null));
        }
        return;
      }
      setBusy("Listening to what you say…");
      let words: Word[];
      if (demo) words = demoWords(seconds);
      else {
        const up = await uploadLong(await voiceForListening(open.voice), () => {}, "recording");
        words = await listenWords(up.url, seconds, lang);
      }
      const lines = phrasesFrom(words.filter((w) => w.start < seconds));
      if (!lines.length) throw new Error("We couldn't hear any talking in this video. Make it pop is for videos where someone is talking.");
      setBusy("Choosing the best moments…");
      const ask = async (): Promise<PopPlan> => {
        if (demo) return planWithRules(lines, seconds, feel);
        const r = await fetch("/api/pop", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ phrases: lines.map(({ start, end, text }) => ({ start, end, text })), seconds, feel, brand }) });
        const d = (await r.json().catch(() => ({}))) as { plan?: PopPlan; error?: string };
        if (!r.ok || !d.plan) throw new Error(d.error ?? "We couldn't plan the effects. Please try again.");
        return d.plan;
      };
      // Where the face is, near the start (for the opening line) and in the middle.
      const [p, a, b] = await Promise.all([ask(), demo ? null : whoIsWhere(src, Math.min(1.5, seconds / 3)), demo ? null : whoIsWhere(src, seconds / 2)]);
      const box = a && b ? { x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) } : (a ?? b);
      let song: { url: string; buffer: AudioBuffer } | null = null;
      if (!demo) {
        setBusy("Making your music…");
        // No music is better than no video: the rest still works without it.
        song = await makeMusic(p.music).catch(() => null);
        if (!song) setNote("The music didn't work this time. You can try again under Music; everything else is ready.");
      }
      remember({ id, phrases: lines, plan: p, face: box, musicUrl: song?.url ?? "" });
      if (!alive.current) return;
      setMusic(song?.buffer ?? null);
      setMusicWords(p.music);
      setFace(box);
      setPlan(p);
      setPhrases(lines);
    } catch (e) {
      setError(why(e));
    } finally {
      setBusy("");
    }
  }

  async function newMusic() {
    const words = musicWords.trim();
    if (!file || !words || !plan || !phrases) return;
    if (!checkPrompt(words).ok) return setError("Please describe the music in other words.");
    setError("");
    setNote("");
    setBusy("Making your music…");
    try {
      const song = await makeMusic(words);
      change(() => {
        setMusic(song.buffer);
        setOn((s) => ({ ...s, music: true }));
      });
      remember({ id: fileId(file, lang), phrases, plan: { ...plan, music: words }, face, musicUrl: song.url });
      setChanging(false);
    } catch (e) {
      setError(why(e));
    } finally {
      setBusy("");
    }
  }

  async function make() {
    if (!file || !look || !sound || !open || saving) return;
    if (look.switches.hook && look.hook && !checkPrompt(look.hook).ok) return setError("Please change the opening line. We can't put those words on a video.");
    setError("");
    setProgress(0);
    stop.current = false;
    setSaving("drawing");
    let local = "";
    try {
      const { renderPop } = await import("./popRender");
      const blob = await renderPop(file, sceneFor(document.createElement("canvas").getContext("2d")!, look), sound, open.seconds, (p) => alive.current && setProgress(p), () => stop.current);
      local = URL.createObjectURL(blob);
      setSaving("keeping");
      setProgress(0);
      // The finished video goes to storage, so it stays in the Gallery and can be posted. Uploading is free.
      const url = demo ? local : (await uploadLong(blob, (p) => alive.current && setProgress(p), "clip")).url;
      const title = look.hook || file.name.replace(/\.\w+$/, "");
      const r = look.out.w / look.out.h;
      onSaved({ url, title, seconds: open.seconds, ratio: r > 1.2 ? "16:9" : r < 0.8 ? "9:16" : "1:1" });
      setMade({ url, local, id: `pop-${Date.now()}`, seconds: open.seconds });
    } catch (e) {
      // The video itself is finished even if keeping it failed, so it can still be downloaded.
      if (local) {
        setMade({ url: "", local, id: "", seconds: open.seconds });
        setError("Your video is made, but it didn't reach your Gallery. Please download it below.");
      } else if (!stop.current) setError(`We couldn't finish the video in this browser. It costs nothing to try again. ${e instanceof Error && /memory|quota/i.test(e.message) ? "Closing other tabs may help." : ""}`.trim());
      console.error("make it pop", e);
    } finally {
      if (alive.current) setSaving("");
    }
  }

  const head = (
    <div className="guided-head">
      <span className="film-badge">
        <InlineIcon name="star" /> {POP_NAME}
      </span>
      <h1>
        You filmed it. <em>We make it pop.</em>
      </h1>
      <p className="muted">Add a talking video of up to 3 minutes. We add an opening line, captions, zooms, sounds and music. You watch it before you make it.</p>
    </div>
  );

  // ---------- step 1: the video ----------
  if (!look || !plan || !phrases || !open)
    return (
      <div className="guided pop-set" aria-label={POP_NAME}>
        {head}
        <section className="g-step">
          <div className="g-head">
            <span className="g-num">1</span>
            <h2>Your video</h2>
            <span className="step-opt">{file ? `${file.name} · ${timeLabel(seconds)}` : ""}</span>
          </div>
          <input ref={picker} type="file" accept={VIDEO_TYPES.join(",")} hidden onChange={(e) => onFile(e.target.files?.[0])} />
          {src && <video className="pop-mine" src={src} controls playsInline />}
          <button className="btn btn-light" onClick={() => picker.current?.click()} disabled={working || mode === "locked"}>
            <InlineIcon name="upload" /> {file ? "Choose another video" : "Choose a video"}
          </button>
          <p className="muted small g-hint">MP4, MOV or WebM, up to 3 minutes. Only use videos you made or have permission to use. To write the captions we send off the sound and two still pictures from it.</p>
          <label className="sub-label" htmlFor="pop-lang">
            Spoken in
          </label>
          <select id="pop-lang" className="text-input small clips-lang" value={lang} onChange={(e) => setLang(e.target.value)} disabled={working}>
            {AD_LANGUAGES.map((l) => (
              <option key={l}>{l}</option>
            ))}
          </select>
        </section>
        <section className="g-step">
          <div className="g-head">
            <span className="g-num">2</span>
            <h2>Pick a feel</h2>
          </div>
          <FeelCards feel={feel} onFeel={setFeel} disabled={working} />
          <p className="muted small g-hint">You can switch between them afterwards for free.</p>
        </section>
        <div className="generate-bar">
          <button className="generate" onClick={show} disabled={!file || working || mode === "locked"}>
            <span className="generate-label">{busy || "Show me my video"}</span>
            <span className="generate-cost">{!file ? "Add a video first" : already ? "Free, already worked out" : price(popCost(seconds))}</span>
          </button>
        </div>
        {busy && busy !== "Opening your video…" && <p className="clips-keep small"><InlineIcon name="clock" /> This usually takes a minute or two. Please keep this page open.</p>}
        {error && <p className="notice warn" role="alert">{error}</p>}
      </div>
    );

  // ---------- step 2: watch it, change it, make it ----------
  const flip = (k: keyof PopSwitches) => change(() => setOn((s) => ({ ...s, [k]: !s[k] })));
  const cut = shape === "tall" && !faceFits(open.w, open.h, look.out, face);
  const canTall = Math.abs(open.w / open.h - 9 / 16) > 0.02;
  return (
    <div className="guided pop-set pop-edit" aria-label={POP_NAME}>
      {head}
      <div className="pop-layout">
        <div className="pop-side">
          <PopPlayer src={src} out={look.out} prepare={prepare!} sound={sound} paused={!!saving} />
          <p className="muted small">This is how it will look and sound.</p>
        </div>
        <div className="pop-panel">
          <section className="g-step">
            <div className="g-head">
              <h2>Feel</h2>
            </div>
            <FeelCards feel={feel} onFeel={(f) => change(() => setFeel(f))} disabled={working} />
            {canTall && (
              <>
                <div className="sub-label">Shape</div>
                <div className="pills">
                  <button className={shape === "tall" ? "pill active" : "pill"} onClick={() => change(() => setShape("tall"))} disabled={working}>
                    Tall, for TikTok, Reels and Shorts
                  </button>
                  <button className={shape === "original" ? "pill active" : "pill"} onClick={() => change(() => setShape("original"))} disabled={working}>
                    Keep my shape
                  </button>
                </div>
                {cut && <p className="muted small">Someone may be cut off at the sides in this shape.</p>}
              </>
            )}
          </section>
          <section className="g-step">
            <div className="g-head">
              <h2>What we added</h2>
            </div>
            <Row icon="speak" name="Opening line" hint="Shown for the first 3 seconds" on={on.hook} onFlip={() => flip("hook")} disabled={working}>
              <input className="text-input" value={plan.hook} maxLength={MAX_HOOK} disabled={working} aria-label="Opening line" onChange={(e) => change(() => setPlan({ ...plan, hook: e.target.value }))} />
            </Row>
            <Row icon="script" name="Captions" hint="Word by word, as you talk" on={on.captions} onFlip={() => flip("captions")} disabled={working}>
              <button className="link-btn" onClick={() => setFixing(!fixing)} aria-expanded={fixing}>
                {fixing ? "Done fixing words" : "Fix a word"}
              </button>
              {fixing && (
                <div className="pop-words">
                  {phrases.map((p, i) => (
                    <PhraseInput key={i} phrase={p} disabled={working} onChange={(next) => change(() => setPhrases(phrases.map((x, j) => (j === i ? next : x))))} />
                  ))}
                </div>
              )}
            </Row>
            <Row icon="search" name="Zooms" hint={plan.zooms.length ? `${plan.zooms.length} key ${plan.zooms.length === 1 ? "moment" : "moments"}` : "None needed in this video"} on={on.zooms} onFlip={() => flip("zooms")} disabled={working} />
            <Row icon="sound" name="Sound effects" hint={FEELS[feel].sounds ? "Small sounds on the zooms" : "Clean leaves these out"} on={on.sounds && FEELS[feel].sounds} onFlip={() => flip("sounds")} disabled={working || !FEELS[feel].sounds} />
            <Row icon="music" name="Music" hint={music ? "Goes quieter while you talk" : demo ? "Made in the live version" : "None yet"} on={on.music && !!music} onFlip={() => flip("music")} disabled={working || !music}>
              {!demo &&
                (changing || !music ? (
                  <div className="pop-music">
                    <input className="text-input" value={musicWords} maxLength={160} disabled={working} aria-label="Describe the music" onChange={(e) => setMusicWords(e.target.value)} />
                    <button className="btn btn-small" onClick={newMusic} disabled={working || !musicWords.trim()}>
                      {busy || `Make this music · ${price([musicCost(seconds), musicCost(seconds) * 1.4])}`}
                    </button>
                  </div>
                ) : (
                  <button className="link-btn" onClick={() => setChanging(true)}>
                    Change the music
                  </button>
                ))}
            </Row>
          </section>
          {note && <p className="notice warn">{note}</p>}
          {error && <p className="notice warn" role="alert">{error}</p>}
          {!made && (
            <div className="generate-bar">
              <button className="generate" onClick={make} disabled={working || !sound || mode === "locked"}>
                <span className="generate-label">{saving === "drawing" ? `Making your video… ${Math.round(progress * 100)}%` : saving ? "Saving it to your Gallery…" : POP_NAME}</span>
                <span className="generate-cost">{saving ? "" : "No extra credits"}</span>
              </button>
            </div>
          )}
          {saving && (
            <>
              <div className="progress clips-progress">
                <div className="progress-fill" style={{ width: `${Math.round(progress * 100)}%` }} />
              </div>
              <p className="clips-keep small">
                <InlineIcon name="clock" /> Your own computer is putting the video together. Please keep this page open and in front.{" "}
                {saving === "drawing" && (
                  <button className="link-btn" onClick={() => (stop.current = true)}>
                    Stop
                  </button>
                )}
              </p>
            </>
          )}
          {made && (
            <section className="g-step pop-done">
              <div className="g-head">
                <GlassIcon name="check" size={20} />
                <h2>{made.url ? "Your video is ready" : "Your video is made"}</h2>
              </div>
              <video src={made.local} controls playsInline style={{ aspectRatio: `${look.out.w} / ${look.out.h}` }} />
              <div className="pills">
                <a className="btn btn-light" href={made.local} download={`${(look.hook || "video").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "").toLowerCase() || "video"}.mp4`}>
                  <InlineIcon name="download" /> Download
                </a>
              </div>
              {made.url && <p className="muted small">It&apos;s in your Gallery too. Change anything above to make another version, for free.</p>}
              {made.url && !demo && <PostPack item={{ id: made.id, kind: "video", url: made.url, prompt: `${look.hook}. ${phrases.map((p) => p.text).join(" ").slice(0, 600)}`, hasAudio: true, voiced: false }} mode={mode} />}
            </section>
          )}
          <button className="link-btn" onClick={startOver} disabled={working}>
            Use a different video
          </button>
        </div>
      </div>
    </div>
  );
}

function FeelCards({ feel, onFeel, disabled }: { feel: Feel; onFeel: (f: Feel) => void; disabled?: boolean }) {
  return (
    <div className="pop-feels" role="radiogroup" aria-label="Feel">
      {(Object.keys(FEELS) as Feel[]).map((f) => (
        <button key={f} role="radio" aria-checked={feel === f} className={feel === f ? "pop-feel on" : "pop-feel"} onClick={() => onFeel(f)} disabled={disabled}>
          <strong>{FEELS[f].label}</strong>
          <small>{FEELS[f].hint}</small>
        </button>
      ))}
    </div>
  );
}

export function Row({ icon, name, hint, on, onFlip, disabled, children }: { icon: GlassName; name: string; hint: string; on: boolean; onFlip: () => void; disabled?: boolean; children?: React.ReactNode }) {
  return (
    <div className="pop-row">
      <div className={on ? "pop-row-top on" : "pop-row-top"}>
        <GlassIcon name={icon} size={18} />
        <span className="pop-row-name">
          {name}
          <small>{hint}</small>
        </span>
        <button className="pop-switch" role="switch" aria-checked={on} aria-label={name} onClick={onFlip} disabled={disabled}>
          <span />
        </button>
      </div>
      {children}
    </div>
  );
}

/** One spoken line to correct. Saved when they leave the box, so the timing isn't redone on every letter. */
function PhraseInput({ phrase, onChange, disabled }: { phrase: Phrase; onChange: (p: Phrase) => void; disabled?: boolean }) {
  const [text, setText] = useState(phrase.text);
  const save = () => text.trim() !== phrase.text && onChange(editPhrase(phrase, text));
  return <input className="text-input" value={text} disabled={disabled} aria-label={`Words at ${timeLabel(phrase.start)}`} onChange={(e) => setText(e.target.value)} onBlur={save} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} />;
}
