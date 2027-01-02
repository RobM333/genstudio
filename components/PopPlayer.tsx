"use client";

import { useEffect, useRef, useState } from "react";
import { timeLabel } from "@/lib/clips";
import { drawFrame, sceneFor, type Look, type Scene } from "./popDraw";

// The watch-first preview: the person's own video with everything drawn on top
// as it plays, using the same drawing and sound as the finished video.

export default function PopPlayer({ src, look, sound, paused }: { src: string; look: Look; sound: AudioBuffer | null; paused: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const scene = useRef<Scene | null>(null);
  const audio = useRef<{ ctx: AudioContext; node: AudioBufferSourceNode | null; from: number; at: number } | null>(null);
  const soundRef = useRef(sound);
  const [playing, setPlaying] = useState(false);
  const [ended, setEnded] = useState(false);
  const [pos, setPos] = useState(0);
  const [length, setLength] = useState(0);

  function draw() {
    const c = canvas.current?.getContext("2d");
    const v = video.current;
    if (!c || !v || !scene.current || v.readyState < 2) return;
    drawFrame(c, scene.current, v.currentTime, (ctx, sx, sy, sw, sh, dw, dh) => ctx.drawImage(v, sx, sy, sw, sh, 0, 0, dw, dh));
  }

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
    if (!a || !v || !soundRef.current || v.paused || v.currentTime >= soundRef.current.duration) return;
    const node = a.ctx.createBufferSource();
    node.buffer = soundRef.current;
    node.connect(a.ctx.destination);
    a.from = v.currentTime;
    a.at = a.ctx.currentTime;
    node.start(0, a.from);
    a.node = node;
  }

  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    if (c.width !== look.out.w || c.height !== look.out.h) {
      c.width = look.out.w;
      c.height = look.out.h;
    }
    scene.current = sceneFor(c.getContext("2d")!, look);
    draw();
  }, [look]);

  useEffect(() => {
    soundRef.current = sound;
    if (video.current && !video.current.paused) sing();
  }, [sound]);

  useEffect(() => {
    if (paused) video.current?.pause();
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
    const frame = () => {
      draw();
      const v = video.current;
      const a = audio.current;
      if (v) setPos(v.currentTime);
      // Picture and sound have their own clocks; if they drift apart the sound catches up.
      if (v && a?.node && !v.seeking && Math.abs(a.from + (a.ctx.currentTime - a.at) - v.currentTime) > 0.12) sing();
      id = requestAnimationFrame(frame);
    };
    id = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(id);
  }, [playing]);

  async function toggle() {
    const v = video.current;
    if (!v) return;
    if (!v.paused) return v.pause();
    audio.current ??= { ctx: new AudioContext(), node: null, from: 0, at: 0 };
    await audio.current.ctx.resume().catch(() => {});
    if (v.ended || ended) v.currentTime = 0;
    setEnded(false);
    v.play().catch(() => {});
  }

  return (
    <div className="pop-player">
      <div className="pop-frame" style={{ aspectRatio: `${look.out.w} / ${look.out.h}` }}>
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
          onPause={() => (setPlaying(false), hush())}
          onEnded={() => (setPlaying(false), setEnded(true), hush())}
        />
      </div>
      <div className="pop-controls">
        <button className="btn btn-small" onClick={toggle} disabled={paused || !sound}>
          {!sound ? "Mixing the sound…" : playing ? "Pause" : ended ? "Replay" : "Play"}
        </button>
        <input
          type="range"
          min={0}
          max={length || 1}
          step={0.05}
          value={pos}
          disabled={paused}
          aria-label="Where you are in the video"
          onChange={(e) => {
            const t = Number(e.target.value);
            setPos(t);
            setEnded(false);
            if (video.current) video.current.currentTime = t;
          }}
        />
        <span className="muted small">
          {timeLabel(pos)} / {timeLabel(length)}
        </span>
      </div>
    </div>
  );
}
