"use client";

import { useEffect, useRef, useState } from "react";
import { timeLabel } from "@/lib/clips";
import type { Ctx2D, Picture } from "./popDraw";

// The watch-first preview: the person's own video with everything drawn on top
// as it plays, using the same drawing and sound as the finished video. An
// extra ending of `tail` seconds can follow the video; the sound keeps its time.

type Props = {
  src: string;
  out: { w: number; h: number };
  /** Gets ready to draw; called again whenever it changes. */
  prepare: (ctx: Ctx2D) => (ctx: Ctx2D, t: number, picture: Picture | null) => void;
  sound: AudioBuffer | null;
  paused: boolean;
  tail?: number;
};

export default function PopPlayer({ src, out, prepare, sound, paused, tail = 0 }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const drawing = useRef<ReturnType<Props["prepare"]> | null>(null);
  /** How far into the extra ending we are; null while the video itself is showing. */
  const after = useRef<number | null>(null);
  const audio = useRef<{ ctx: AudioContext; node: AudioBufferSourceNode | null; from: number; at: number } | null>(null);
  const soundRef = useRef(sound);
  const [playing, setPlaying] = useState(false);
  const [ended, setEnded] = useState(false);
  const [pos, setPos] = useState(0);
  const [length, setLength] = useState(0);

  function draw() {
    const c = canvas.current?.getContext("2d");
    const v = video.current;
    if (!c || !v || !drawing.current) return;
    if (after.current !== null) return drawing.current(c, after.current, null);
    if (v.readyState < 2) return;
    drawing.current(c, v.currentTime, (ctx, sx, sy, sw, sh, dw, dh) => ctx.drawImage(v, sx, sy, sw, sh, 0, 0, dw, dh));
  }

  const now = () => (after.current !== null ? (video.current?.duration || 0) + after.current : (video.current?.currentTime ?? 0));

  function hush() {
    try {
      audio.current?.node?.stop();
    } catch {
      // already finished
    }
    if (audio.current) audio.current.node = null;
  }

  /** Starts our soundtrack from where the picture is. */
  function sing() {
    hush();
    const a = audio.current;
    const v = video.current;
    if (!a || !v || !soundRef.current || (after.current === null && v.paused) || now() >= soundRef.current.duration) return;
    const node = a.ctx.createBufferSource();
    node.buffer = soundRef.current;
    node.connect(a.ctx.destination);
    a.from = now();
    a.at = a.ctx.currentTime;
    node.start(0, a.from);
    a.node = node;
  }

  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    if (c.width !== out.w || c.height !== out.h) {
      c.width = out.w;
      c.height = out.h;
    }
    drawing.current = prepare(c.getContext("2d")!);
    if (after.current !== null && !tail) after.current = null;
    draw();
  }, [prepare, out.w, out.h, tail]);

  useEffect(() => {
    soundRef.current = sound;
    if (video.current && (!video.current.paused || (after.current !== null && playing))) sing();
  }, [sound]);

  useEffect(() => {
    if (paused) stop();
  }, [paused]);

  useEffect(
    () => () => {
      hush();
      audio.current?.ctx.close().catch(() => {});
      audio.current = null;
    },
    [],
  );

  useEffect(() => {
    if (!playing) return;
    let id = 0;
    let last = performance.now();
    const frame = () => {
      const v = video.current;
      const a = audio.current;
      const step = (performance.now() - last) / 1000;
      last = performance.now();
      if (after.current !== null) {
        // The ending runs on the sound's clock, so the voice and the words stay together.
        after.current = a?.node ? Math.max(after.current, a.from + (a.ctx.currentTime - a.at) - (v?.duration || 0)) : after.current + step;
        if (after.current >= tail) {
          after.current = tail;
          draw();
          setPos(now());
          setPlaying(false);
          setEnded(true);
          hush();
          return;
        }
        draw();
        setPos(now());
        id = requestAnimationFrame(frame);
        return;
      }
      draw();
      if (v) setPos(v.currentTime);
      // Picture and sound have their own clocks; if they drift apart the sound catches up.
      if (v && a?.node && !v.seeking && Math.abs(a.from + (a.ctx.currentTime - a.at) - v.currentTime) > 0.12) sing();
      id = requestAnimationFrame(frame);
    };
    id = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(id);
  }, [playing, tail]);

  function stop() {
    video.current?.pause();
    if (after.current !== null) {
      setPlaying(false);
      hush();
    }
  }

  async function toggle() {
    const v = video.current;
    if (!v || paused || !sound) return;
    if (playing || !v.paused) return stop();
    audio.current ??= { ctx: new AudioContext(), node: null, from: 0, at: 0 };
    await audio.current.ctx.resume().catch(() => {});
    if (after.current !== null && !ended) {
      setPlaying(true);
      return sing();
    }
    if (v.ended || ended) {
      after.current = null;
      v.currentTime = 0;
    }
    setEnded(false);
    v.play().catch(() => {});
  }

  return (
    <div className="pop-player">
      <div className="pop-frame" style={{ aspectRatio: `${out.w} / ${out.h}` }}>
        <canvas ref={canvas} onClick={toggle} aria-label="Your video with the effects on" role="img" />
        <video
          ref={video}
          src={src}
          muted
          playsInline
          preload="auto"
          aria-hidden
          tabIndex={-1}
          onLoadedMetadata={(e) => setLength(e.currentTarget.duration || 0)}
          onLoadedData={draw}
          onSeeked={() => (draw(), sing())}
          onPlaying={() => (setPlaying(true), sing())}
          onWaiting={hush}
          onPause={(e) => {
            if (after.current !== null || (tail && e.currentTarget.ended)) return;
            setPlaying(false);
            hush();
          }}
          onEnded={() => {
            if (tail) {
              after.current ??= 0;
              if (!audio.current?.node) sing();
              return;
            }
            setPlaying(false);
            setEnded(true);
            hush();
          }}
        />
      </div>
      <div className="pop-controls">
        <button className="btn btn-small" onClick={toggle} disabled={paused || !sound}>
          {!sound ? "Mixing the sound…" : playing ? "Pause" : ended ? "Replay" : "Play"}
        </button>
        <input
          type="range"
          min={0}
          max={length + tail || 1}
          step={0.05}
          value={pos}
          disabled={paused}
          aria-label="Where you are in the video"
          onChange={(e) => {
            const t = Number(e.target.value);
            setPos(t);
            setEnded(false);
            const v = video.current;
            if (!v) return;
            if (tail && t >= length) {
              if (after.current === null) v.pause();
              after.current = t - length;
              draw();
              if (playing) sing();
              return;
            }
            const back = after.current !== null && playing;
            after.current = null;
            v.currentTime = t;
            if (back) v.play().catch(() => {});
          }}
        />
        <span className="muted small">
          {timeLabel(pos)} / {timeLabel(length + tail)}
        </span>
      </div>
    </div>
  );
}
