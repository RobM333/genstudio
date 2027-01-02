"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { AppMode } from "@/lib/config";
import type { BrandInfo } from "@/lib/brand";
import { blingCues, flashTimes, isMood, MOODS, sweepTimes, type Glint, type Mood } from "@/lib/bling";
import { AD_VOICES } from "@/lib/adplan";
import { timeLabel } from "@/lib/clips";
import { cleanEnding, EMPTY_ENDING, ENDING_LIMITS, endingHasWords, endingSeconds, FINISH_NAME, MAX_FINISH_SECONDS, MAX_LINE, MAX_SPOKEN, MIN_FINISH_SECONDS, spokenCost, spokenFrom, suggestWithRules, TOASTY_VOICE, voicedLines, WORD_STYLES, type Ending, type Suggested, type WordPlace, type WordStyle } from "@/lib/finish";
import { VOICE_MODEL } from "@/lib/models";
import { MAX_POP_BYTES, outputSize } from "@/lib/pop";
import { formatCreditRange } from "@/lib/pricing";
import { checkPrompt } from "@/lib/safety";
import { grabFrame, tool, uploadLong, type MadeClip } from "./ClipMyVideo";
import type { SizePost } from "./EverySize";
import { findGlints, type Bling } from "./blingDraw";
import { drawFinish, finishFontsReady, finishScene, type FinishLook } from "./finishDraw";
import { GlassIcon, InlineIcon } from "./GlassIcon";
import { Row } from "./MakeItPop";
import type { Ctx2D, Picture } from "./popDraw";
import PopPlayer from "./PopPlayer";
import type { OpenVideo } from "./popRender";
import { mixEnding, openMusic } from "./popSound";
import PostPack from "./PostPack";

// "Words and ending": up to three short lines on a finished video, and a last
// screen with the person's own logo, offer and website (lib/finish.ts). They
// watch it first, and their own browser saves the finished video for free.

const KEY = "toastyfly.ending.v1";
const VIDEO_TYPES = ["video/mp4", "video/quicktime", "video/webm"];
const PICTURE_TYPES = ["image/png", "image/jpeg", "image/webp"];
const BLANK = ["", "", ""];
/** How long a photo is shown before the ending. */
const PHOTO_SECONDS = 6;

type Saved = { ending: Ending; reader: string; useLogo: boolean };
type Made = { url: string; local: string; id: string };
/** Everything recorded so far, by voice and words, so nothing is paid for twice. */
type Recorded = Record<string, AudioBuffer>;
const lineKey = (voice: string, text: string) => `${voice}|${text}`;

/** The ending they used last time, so it's typed once. */
function savedEnding(): Saved | null {
  try {
    const o = JSON.parse(localStorage.getItem(KEY) ?? "null");
    return o && typeof o === "object" ? { ending: cleanEnding(o.ending), reader: String(o.reader ?? ""), useLogo: o.useLogo !== false } : null;
  } catch {
    return null;
  }
}

function openPicture(url: string): Promise<HTMLImageElement> {
  return new Promise((ok, bad) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => ok(img);
    img.onerror = () => bad(new Error("We couldn't open that logo. Please try another picture."));
    img.src = url;
  });
}

const why = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong. Please try again.");

export default function WordsAndEnding({ mode, brand, brandLogo, brandVoice, posts, start, onSaved }: { mode: AppMode; brand?: BrandInfo; brandLogo?: string; brandVoice?: string; posts: SizePost[]; start?: SizePost | null; onSaved: (clip: MadeClip) => void }) {
  const demo = mode === "demo";
  const [file, setFile] = useState<Blob | null>(null);
  const [src, setSrc] = useState("");
  const [open, setOpen] = useState<OpenVideo | null>(null);
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [note, setNote] = useState("");

  const [about, setAbout] = useState("");
  const [lines, setLines] = useState<string[]>(BLANK);
  const [linesOn, setLinesOn] = useState(true);
  const [style, setStyle] = useState<WordStyle>("light");
  const [place, setPlace] = useState<WordPlace>("top");

  const [ending, setEnding] = useState<Ending>(EMPTY_ENDING);
  const [endingOn, setEndingOn] = useState(true);
  const [logo, setLogo] = useState<HTMLImageElement | null>(null);
  const [useLogo, setUseLogo] = useState(true);

  const [mood, setMood] = useState<Mood>("clean");
  const [picked, setPicked] = useState(false); // we chose the light to suit it
  const [popWords, setPopWords] = useState(true);
  const [push, setPush] = useState(true);
  const [effects, setEffects] = useState(true);
  const [glints, setGlints] = useState<Glint[]>([]);

  const [voice, setVoice] = useState(TOASTY_VOICE);
  const [say, setSay] = useState<string | null>(null); // null: follows what's on the ending
  const [recorded, setRecorded] = useState<Recorded>({});
  const [voiceOn, setVoiceOn] = useState(true);

  const [sound, setSound] = useState<AudioBuffer | null>(null);
  const [progress, setProgress] = useState(0);
  const [saving, setSaving] = useState<"" | "drawing" | "keeping">("");
  const [made, setMade] = useState<Made | null>(null);
  const stop = useRef(false);
  const alive = useRef(true);
  const picker = useRef<HTMLInputElement>(null);
  const logoPicker = useRef<HTMLInputElement>(null);
  const urls = useRef<string[]>([]);
  const working = !!busy || !!saving;
  const font = brand?.font ?? "modern";

  const hold = (blob: Blob) => {
    const url = URL.createObjectURL(blob);
    urls.current.push(url);
    return url;
  };

  useEffect(() => {
    alive.current = true;
    const saved = savedEnding();
    const first = brand?.colors?.[0];
    const own = saved?.ending ?? EMPTY_ENDING;
    // What they typed last time wins; the Brand kit fills in the rest.
    setEnding({ ...own, name: own.name || (brand?.name ?? "").slice(0, ENDING_LIMITS.name), website: own.website || (brand?.website ?? "").slice(0, ENDING_LIMITS.website), color: saved || !first ? own.color : first });
    setUseLogo(saved?.useLogo ?? true);
    const ids = AD_VOICES.map((v) => v.id);
    setVoice([saved?.reader, brandVoice].find((v) => v && ids.includes(v)) ?? TOASTY_VOICE);
    if (brandLogo) openPicture(brandLogo).then((l) => alive.current && setLogo(l)).catch(() => {});
    if (start) pick(start);
    return () => {
      alive.current = false;
      stop.current = true;
      urls.current.forEach((u) => URL.revokeObjectURL(u));
      urls.current = [];
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
  const shownLogo = useLogo ? logo : null;
  const hasEnding = endingOn && endingHasWords(ending, !!shownLogo);
  const sayText = (say ?? spokenFrom(ending)).trim();
  // What the voice-over says: the words on the video, then the ending. A recording is only used while it still says what's written.
  const script = [...(linesOn ? lines : BLANK).map((l) => l.trim()), hasEnding ? sayText : ""];
  const missing = script.filter((t, i) => t && !recorded[lineKey(voice, t)] && script.indexOf(t) === i);
  const saidKey = JSON.stringify(voiceOn ? script.map((t) => (t && recorded[lineKey(voice, t)] ? lineKey(voice, t) : "")) : ["", "", "", ""]);
  const said = useMemo(() => (JSON.parse(saidKey) as string[]).map((k) => (k ? recorded[k] : null)), [saidKey, recorded]);
  const plan = useMemo(() => voicedLines(linesOn ? lines : BLANK, said.slice(0, 3).map((b) => b?.duration ?? 0), seconds), [lines, linesOn, said, seconds]);
  const tail = hasEnding ? endingSeconds(ending, said[3]?.duration ?? 0, plan.wait) : 0;

  const look = useMemo<FinishLook | null>(() => {
    if (!open) return null;
    const shown = plan.lines;
    const bling: Bling = { mood, push, seconds: open.seconds, glints, sweeps: sweepTimes(mood, open.seconds), flashes: flashTimes(mood, shown, open.seconds) };
    return { src: { w: open.w, h: open.h }, out: outputSize(open.w, open.h, "original"), lines: shown, bling, popWords, style, place, ending: hasEnding ? ending : null, logo: shownLogo, font };
  }, [open, plan, style, place, ending, hasEnding, shownLogo, font, mood, push, glints, popWords]);

  const prepare = useMemo(
    () =>
      look &&
      ((c: Ctx2D) => {
        const scene = finishScene(c, look);
        return (ctx: Ctx2D, t: number, picture: Picture | null) => drawFinish(ctx, scene, t, picture);
      }),
    [look],
  );

  const cues = useMemo(() => (look && effects ? blingCues(look.bling.mood, look.bling.glints, look.bling.sweeps, look.bling.flashes, seconds, tail) : []), [look, effects, seconds, tail]);
  const cueKey = JSON.stringify(cues);

  useEffect(() => {
    if (!open) return;
    let old = false;
    setSound(null);
    // A moment's wait, so the sound isn't mixed again on every letter typed.
    const id = setTimeout(() => {
      const voices = said.flatMap((buffer, i) => {
        if (!buffer) return [];
        const at = i < 3 ? plan.voices[i]?.at : open.seconds + plan.wait;
        return at === undefined ? [] : [{ buffer, at }];
      });
      mixEnding({ own: open.voice, seconds: open.seconds, tail, cues: JSON.parse(cueKey), voices })
        .then((s) => !old && setSound(s))
        .catch(() => !old && setError("Your browser couldn't get the sound ready. Please close other tabs and try again."));
    }, 250);
    return () => {
      old = true;
      clearTimeout(id);
    };
  }, [open, tail, cueKey, said, plan]);

  /** Any change means the finished video is out of date, so making it again is offered. */
  function change(fn: () => void) {
    setMade(null);
    fn();
  }
  const edit = (part: Partial<Ending>) => change(() => setEnding((e) => ({ ...e, ...part })));

  function startOver() {
    setFile(null);
    setSrc("");
    setOpen(null);
    setSound(null);
    setMade(null);
    setError("");
    setNote("");
    setAbout("");
    setLines(BLANK);
    setGlints([]);
    setMood("clean");
    setPicked(false);
  }

  /** Opens a video or a photo and hands back its address in this browser. */
  async function openBlob(given: Blob, name: string): Promise<string> {
    const { canMake, openVideo, photoVideo } = await import("./popRender");
    if (!(await canMake(1080, 1920))) throw new Error(`${FINISH_NAME} needs an up-to-date Chrome or Edge on a computer. This browser can't save videos yet.`);
    const blob = given.type.startsWith("image/")
      ? await photoVideo(given, PHOTO_SECONDS).catch(() => {
          throw new Error("We couldn't open that picture. Please try another one.");
        })
      : given;
    const [v] = await Promise.all([openVideo(blob, MAX_FINISH_SECONDS, false), finishFontsReady(font)]);
    if (v.seconds < MIN_FINISH_SECONDS) throw new Error("That video is too short. Please use one that's at least a second long.");
    const url = hold(blob);
    const shiny = await findGlints(url, v.seconds);
    if (!alive.current) return url;
    setTitle(name);
    setGlints(shiny);
    setSrc(url);
    setFile(blob);
    setOpen(v);
    return url;
  }

  async function onFile(f: File | undefined) {
    if (picker.current) picker.current.value = "";
    if (!f || working) return;
    startOver();
    if (![...VIDEO_TYPES, ...PICTURE_TYPES].includes(f.type)) return setError("Please use an MP4, MOV or WebM video, or a JPG, PNG or WebP photo.");
    if (f.size > MAX_POP_BYTES) return setError("That file is over 500 MB. Please export it at 1080p and try again.");
    setBusy("Opening it…");
    try {
      const url = await openBlob(f, f.name.replace(/\.\w+$/, ""));
      await suggest("", url, true);
    } catch (e) {
      setError(why(e));
    } finally {
      setBusy("");
    }
  }

  async function pick(p: SizePost) {
    startOver();
    setBusy("Opening it…");
    try {
      const r = await fetch(p.url).catch(() => null);
      if (!r?.ok) throw new Error("We couldn't open that one. Please download it, then add it here from your computer.");
      const blob = await r.blob();
      // Some storage doesn't say what a file is, but the Gallery knows.
      const typed = p.kind === "image" && !blob.type.startsWith("image/") ? new Blob([blob], { type: "image/png" }) : blob;
      const url = await openBlob(typed, p.prompt.slice(0, 80));
      if (!alive.current) return;
      setAbout(p.prompt.slice(0, 1200));
      await suggest(p.prompt, url, true);
    } catch (e) {
      setError(why(e));
    } finally {
      setBusy("");
    }
  }

  /** Free to the person. Looks at one frame, so it suits what's there. `quiet` is the first try: if it fails, they just type their own. */
  async function suggest(what: string, from: string, quiet = false) {
    setError("");
    setNote("");
    setBusy("Looking at it to pick what suits…");
    try {
      let d: Suggested & { by?: string; error?: string };
      if (demo) d = { ...suggestWithRules(brand, what), by: "rules" };
      else {
        const still = await grabFrame(from, 0.8);
        const frame = still ? await uploadLong(still, () => {}, "picture").then((u) => u.url).catch(() => "") : "";
        const r = await fetch("/api/finish", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ about: what, brand, frame: frame || undefined }) });
        d = await r.json().catch(() => ({}));
        if (!r.ok || !d.lines) throw new Error(d.error ?? "We couldn't think of any words. Please try again, or type your own.");
      }
      if (!alive.current) return;
      change(() => {
        setLines(d.lines);
        if (isMood(d.mood)) {
          setMood(d.mood);
          setPicked(true);
        }
        setEnding((e) => (e.does || !d.does ? e : { ...e, does: d.does }));
      });
      if (d.by === "rules" && !demo) setNote("Our writer is busy, so these are simple words to start from. Change them to suit.");
    } catch (e) {
      if (!quiet) setError(why(e));
    } finally {
      setBusy("");
    }
  }

  async function onLogo(f: File | undefined) {
    if (logoPicker.current) logoPicker.current.value = "";
    if (!f) return;
    if (!PICTURE_TYPES.includes(f.type)) return setError("Please use a PNG, JPG or WebP picture for your logo.");
    setError("");
    try {
      const img = await openPicture(hold(f));
      change(() => {
        setLogo(img);
        setUseLogo(true);
      });
    } catch (e) {
      setError(why(e));
    }
  }

  async function addVoice() {
    if (!missing.length) return;
    if (!checkPrompt(script.filter(Boolean).join(". ")).ok) return setError("Please change what the voice says. We can't read some of those words.");
    setError("");
    setMade(null);
    try {
      // One at a time. Each is kept as it arrives, so a failure part way never pays twice.
      for (const [i, text] of missing.entries()) {
        setBusy(missing.length > 1 ? `Recording the voice-over, line ${i + 1} of ${missing.length}…` : "Recording the voice-over…");
        const url = await tool({ tool: "voice", text, voice, lively: true }, VOICE_MODEL.id);
        const buffer = await openMusic(url).catch(() => {
          throw new Error("The voice was made but didn't load. Please try again.");
        });
        if (!alive.current) return;
        setRecorded((r) => ({ ...r, [lineKey(voice, text)]: buffer }));
      }
      setVoiceOn(true);
    } catch (e) {
      setError(why(e));
    } finally {
      setBusy("");
    }
  }

  async function make() {
    if (!file || !look || !open || !sound || saving) return;
    const words = [...look.lines.map((l) => l.text), ...(look.ending ? [ending.name, ending.does, ending.offer, ending.small, ending.website] : [])].filter(Boolean).join(". ");
    if (words && !checkPrompt(words).ok) return setError("Please change the words. We can't put some of them on a video.");
    setError("");
    setProgress(0);
    stop.current = false;
    setSaving("drawing");
    try {
      localStorage.setItem(KEY, JSON.stringify({ ending, reader: voice, useLogo } satisfies Saved));
    } catch {
      // storage full: the ending just won't be remembered
    }
    let local = "";
    try {
      const { renderVideo } = await import("./popRender");
      const scene = finishScene(document.createElement("canvas").getContext("2d")!, look);
      const blob = await renderVideo(file, { out: look.out, draw: (ctx, t, picture) => drawFinish(ctx, scene, t, picture) }, sound, open.seconds, tail, (p) => alive.current && setProgress(p), () => stop.current);
      local = hold(blob);
      setSaving("keeping");
      setProgress(0);
      const url = demo ? local : (await uploadLong(blob, (p) => alive.current && setProgress(p), "clip")).url;
      const r = look.out.w / look.out.h;
      onSaved({ url, title: title || ending.name || FINISH_NAME, seconds: open.seconds + tail, ratio: r > 1.2 ? "16:9" : r < 0.8 ? "9:16" : "1:1" });
      setMade({ url, local, id: `finish-${Date.now()}` });
    } catch (e) {
      // The video itself is finished even if keeping it failed, so it can still be downloaded.
      if (local) {
        setMade({ url: "", local, id: "" });
        setError("Your video is made, but it didn't reach your Gallery. Please download it below.");
      } else if (!stop.current) setError("We couldn't finish the video in this browser. It costs nothing to try again. Closing other tabs may help.");
      console.error("words and ending", e);
    } finally {
      if (alive.current) setSaving("");
    }
  }

  const head = (
    <div className="guided-head">
      <span className="film-badge">
        <InlineIcon name="tag" /> {FINISH_NAME}
      </span>
      <h1>
        Add the bling. <em>End with your brand.</em>
      </h1>
      <p className="muted">Words that pop, light that suits your video or photo, a voice-over, then a last screen with your logo, your offer and your website. You watch it before you save it.</p>
    </div>
  );

  // ---------- step 1: the video ----------
  if (!open || !look || !prepare) {
    const made = posts;
    return (
      <div className="guided pop-set" aria-label={FINISH_NAME}>
        {head}
        <section className="g-step">
          <div className="g-head">
            <h2>Pick a video or a photo</h2>
          </div>
          <input ref={picker} type="file" accept={[...VIDEO_TYPES, ...PICTURE_TYPES].join(",")} hidden onChange={(e) => onFile(e.target.files?.[0])} />
          <button className="btn btn-light" onClick={() => picker.current?.click()} disabled={working || mode === "locked"}>
            <InlineIcon name="upload" /> {busy || "Choose a video or photo"}
          </button>
          <p className="muted small g-hint">Videos: MP4, MOV or WebM, up to 3 minutes, with or without sound. Photos: JPG, PNG or WebP, turned into a {PHOTO_SECONDS} second video. Only use ones you made or have permission to use. To pick what suits it, we send off one small still picture from it.</p>
          {error && <p className="notice warn" role="alert">{error}</p>}
          {made.length > 0 && (
            <>
              <h3 className="everysize-sub">Or pick one you made</h3>
              <div className="everysize-grid">
                {made.map((p) => (
                  <button key={p.id} className="everysize-tile" onClick={() => pick(p)} disabled={working} title={p.prompt} aria-label={`Use ${p.prompt.slice(0, 80)}`}>
                    {p.kind === "video" ? <video src={p.url} muted playsInline preload="metadata" /> : /* eslint-disable-next-line @next/next/no-img-element */ <img src={p.url} alt="" loading="lazy" />}
                  </button>
                ))}
              </div>
            </>
          )}
        </section>
      </div>
    );
  }

  // ---------- step 2: words, ending, watch, save ----------
  const price = (r: [number, number]) => (demo ? `Made in the live version · est. ${formatCreditRange(r)}` : `est. ${formatCreditRange(r)}`);
  const swatches = [...new Set([...(brand?.colors ?? []), "#14151c", "#ffffff", "#f3e6d8"].map((c) => c.toLowerCase()))];
  const text = (key: keyof typeof ENDING_LIMITS, label: string, hint: string) => (
    <label className="fin-field">
      <span>{label}</span>
      <input className="text-input" value={ending[key]} maxLength={ENDING_LIMITS[key]} placeholder={hint} disabled={working} onChange={(e) => edit({ [key]: e.target.value })} />
    </label>
  );
  const nothing = !look.lines.length && !hasEnding && mood === "none";
  return (
    <div className="guided pop-set pop-edit" aria-label={FINISH_NAME}>
      {head}
      <div className="pop-layout">
        <div className="pop-side">
          <PopPlayer src={src} out={look.out} prepare={prepare} sound={sound} paused={!!saving} tail={tail} />
          <p className="muted small">This is how it will look and sound.{tail > 0 && ` The ending starts at ${timeLabel(seconds)}.`}</p>
        </div>
        <div className="pop-panel">
          <section className="g-step">
            <Row icon="script" name="Words on the video" hint="Up to three short lines, one after another" on={linesOn} onFlip={() => change(() => setLinesOn(!linesOn))} disabled={working}>
              {linesOn && (
                <>
                  {["Start", "Middle", "End"].map((label, i) => (
                    <label className="fin-field" key={label}>
                      <span>{label}</span>
                      <input className="text-input" value={lines[i]} maxLength={MAX_LINE} placeholder="Leave empty for none" disabled={working} onChange={(e) => change(() => setLines(lines.map((l, j) => (j === i ? e.target.value : l))))} />
                    </label>
                  ))}
                  <div className="pills" role="group" aria-label="How the words look">
                    {(Object.keys(WORD_STYLES) as WordStyle[]).map((k) => (
                      <button key={k} className={style === k ? "pill active" : "pill"} aria-pressed={style === k} onClick={() => change(() => setStyle(k))} disabled={working}>
                        {WORD_STYLES[k]}
                      </button>
                    ))}
                  </div>
                  <div className="pills" role="group" aria-label="Where the words go">
                    {(["top", "bottom"] as WordPlace[]).map((k) => (
                      <button key={k} className={place === k ? "pill active" : "pill"} aria-pressed={place === k} onClick={() => change(() => setPlace(k))} disabled={working}>
                        {k === "top" ? "Near the top" : "Near the bottom"}
                      </button>
                    ))}
                  </div>
                  <div className="fin-ask">
                    <input className="text-input" value={about} maxLength={1200} placeholder="What is it about? (optional)" aria-label="What is it about?" disabled={working} onChange={(e) => setAbout(e.target.value)} />
                    <button className="btn btn-small" onClick={() => suggest(about, src)} disabled={working}>
                      <InlineIcon name="bulb" /> Suggest again, free
                    </button>
                  </div>
                </>
              )}
            </Row>
          </section>
          {script.some(Boolean) && (
            <section className="g-step">
              <Row icon="speak" name="Voice-over" hint={!missing.length ? (voiceOn ? "Reads your words, then the ending" : "Off") : said.some(Boolean) ? "You changed some words, so they need recording" : "Reads your words, then the ending"} on={voiceOn && said.some(Boolean)} onFlip={() => change(() => setVoiceOn(!voiceOn))} disabled={working || script.every((t) => !t || !recorded[lineKey(voice, t)])}>
                <label className="fin-field">
                  <span>Voice</span>
                  <select className="text-input" value={voice} disabled={working} onChange={(e) => change(() => setVoice(e.target.value))}>
                    {[...AD_VOICES].sort((a, b) => Number(b.id === TOASTY_VOICE) - Number(a.id === TOASTY_VOICE)).map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.id === TOASTY_VOICE ? `Toasty's voice (${v.label.toLowerCase().replace("american", "American")})` : v.label}
                      </option>
                    ))}
                  </select>
                </label>
                {hasEnding && (
                  <label className="fin-field">
                    <span>Ending says</span>
                    <input className="text-input" value={say ?? spokenFrom(ending)} maxLength={MAX_SPOKEN} disabled={working} onChange={(e) => change(() => setSay(e.target.value))} />
                  </label>
                )}
                {missing.length > 0 && (
                  <button className="btn btn-light" onClick={addVoice} disabled={working || demo}>
                    {said.some(Boolean) ? "Record the changed words" : "Add the voice-over"} · {price(spokenCost(missing))}
                  </button>
                )}
              </Row>
            </section>
          )}
          <section className="g-step">
            <div className="g-head">
              <GlassIcon name="spark" size={18} />
              <h2>Bling</h2>
              <span className="step-opt">{picked ? "We picked what suits it. Change it if you like." : "Pick what suits it"}</span>
            </div>
            <div className="fin-moods" role="radiogroup" aria-label="Light effects">
              {(Object.keys(MOODS) as Mood[]).map((k) => (
                <button key={k} role="radio" aria-checked={mood === k} className={mood === k ? "pop-feel on" : "pop-feel"} onClick={() => change(() => (setMood(k), setPicked(false)))} disabled={working}>
                  <strong>{MOODS[k].label}</strong>
                  <small>{MOODS[k].hint}</small>
                </button>
              ))}
            </div>
            <Row icon="script" name="Words pop in" hint="One word at a time" on={popWords} onFlip={() => change(() => setPopWords(!popWords))} disabled={working} />
            <Row icon="search" name="Slow push in" hint="The picture moves gently closer" on={push} onFlip={() => change(() => setPush(!push))} disabled={working} />
            <Row icon="sound" name="Sound effects" hint="One as the light catches, one at the ending" on={effects} onFlip={() => change(() => setEffects(!effects))} disabled={working} />
          </section>
          <section className="g-step">
            <Row icon="tag" name="Your ending" hint={hasEnding ? `A last screen of about ${Math.round(tail)} seconds` : endingOn ? "Fill in any of these" : "Off"} on={endingOn} onFlip={() => change(() => setEndingOn(!endingOn))} disabled={working}>
              {endingOn && (
                <>
                  <input ref={logoPicker} type="file" accept={PICTURE_TYPES.join(",")} hidden onChange={(e) => onLogo(e.target.files?.[0])} />
                  <div className="pills" role="group" aria-label="Logo or name">
                    {logo && (
                      <>
                        <button className={useLogo ? "pill active" : "pill"} aria-pressed={useLogo} onClick={() => change(() => setUseLogo(true))} disabled={working}>
                          Show my logo
                        </button>
                        <button className={useLogo ? "pill" : "pill active"} aria-pressed={!useLogo} onClick={() => change(() => setUseLogo(false))} disabled={working}>
                          Show my name
                        </button>
                      </>
                    )}
                    <button className="pill" onClick={() => logoPicker.current?.click()} disabled={working}>
                      {logo ? "Use a different logo" : "Add your logo"}
                    </button>
                  </div>
                  {!shownLogo && text("name", "Name", "Your shop or brand")}
                  {text("does", "What you do", "Such as: Hand-poured candles")}
                  {text("offer", "Your offer", "Such as: 20% off your first order")}
                  {text("small", "Small line", "Such as: This week only")}
                  {text("website", "Website", "yourshop.com")}
                  <div className="fin-field">
                    <span>Colour</span>
                    <div className="fin-colours">
                      {swatches.map((c) => (
                        <button key={c} className={ending.color.toLowerCase() === c ? "fin-swatch on" : "fin-swatch"} style={{ background: c }} aria-label={`Colour ${c}`} aria-pressed={ending.color.toLowerCase() === c} onClick={() => edit({ color: c })} disabled={working} />
                      ))}
                      <input type="color" value={ending.color} aria-label="Any other colour" disabled={working} onChange={(e) => edit({ color: e.target.value })} />
                    </div>
                  </div>
                  <p className="muted small">Only show an offer you really give. We remember your ending for next time.</p>
                </>
              )}
            </Row>
          </section>
          {busy && <p className="clips-keep small"><InlineIcon name="clock" /> {busy}</p>}
          {note && <p className="notice warn">{note}</p>}
          {error && <p className="notice warn" role="alert">{error}</p>}
          {!made && (
            <div className="generate-bar">
              <button className="generate" onClick={make} disabled={working || !sound || nothing || mode === "locked"}>
                <span className="generate-label">{saving === "drawing" ? `Making your video… ${Math.round(progress * 100)}%` : saving ? "Saving it to your Gallery…" : "Save my video"}</span>
                <span className="generate-cost">{saving ? "" : nothing ? "Add some words or an ending first" : "No extra credits"}</span>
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
                <a className="btn btn-light" href={made.local} download={`${(ending.name || title || "video").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "").toLowerCase().slice(0, 50) || "video"}.mp4`}>
                  <InlineIcon name="download" /> Download
                </a>
              </div>
              {made.url && <p className="muted small">It&apos;s in your Gallery too. Change anything above to make another version, for free.</p>}
              {made.url && !demo && <PostPack item={{ id: made.id, kind: "video", url: made.url, prompt: [title, ...look.lines.map((l) => l.text), ending.does, ending.offer].filter(Boolean).join(". ").slice(0, 700), hasAudio: true, voiced: false }} mode={mode} />}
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
