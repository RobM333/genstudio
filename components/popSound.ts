import { FEELS, type Feel, type Phrase, type SoundCue } from "@/lib/pop";
import type { BlingCue } from "@/lib/bling";

// The sound of a "Make it pop" video, mixed in the browser: the person's own
// voice, evened out, with music that dips while they talk and a few small
// sounds we make ourselves (so there's no sound library to license).

const RATE = 48000;

/** How loud the talking is, leaving out the silences. */
export function speechLevel(data: Float32Array, rate: number): number {
  const block = Math.max(1, Math.round(rate * 0.1));
  const levels: number[] = [];
  for (let i = 0; i + block <= data.length; i += block) {
    let sum = 0;
    for (let j = i; j < i + block; j++) sum += data[j] * data[j];
    levels.push(sum / block);
  }
  if (!levels.length) return 0;
  const gate = Math.max(...levels) * 0.02;
  const loud = levels.filter((x) => x > gate);
  return loud.length ? Math.sqrt(loud.reduce((a, b) => a + b, 0) / loud.length) : 0;
}

/** Turns down only the moments that would crackle; everything else is left alone. */
export function limit(channels: Float32Array[], rate: number, ceiling = 0.84) {
  const block = Math.round(rate * 0.005);
  const n = Math.ceil((channels[0]?.length ?? 0) / block);
  const need = new Float32Array(n).fill(1);
  for (const c of channels)
    for (let i = 0; i < c.length; i++) {
      const v = Math.abs(c[i]);
      const b = Math.floor(i / block);
      if (v * need[b] > ceiling) need[b] = ceiling / v;
    }
  // Each edge between blocks takes the lowest gain near it, so the turn-down is in place before the peak.
  const edge = new Float32Array(n + 1);
  for (let i = 0; i <= n; i++) edge[i] = Math.min(need[Math.max(0, i - 1)], need[Math.min(n - 1, i)]);
  for (let i = 1; i <= n; i++) edge[i] = Math.min(edge[i], edge[i - 1] + 0.04); // let go gently
  for (const c of channels)
    for (let i = 0; i < c.length; i++) {
      const b = Math.floor(i / block);
      const f = (i - b * block) / block;
      c[i] *= Math.min(need[b], edge[b] * (1 - f) + edge[b + 1] * f);
    }
}

type Effect = SoundCue["kind"] | "shimmer";
function effect(ctx: BaseAudioContext, kind: Effect): AudioBuffer {
  const secs = kind === "whoosh" ? 0.32 : kind === "pop" ? 0.09 : kind === "shimmer" ? 1.1 : 0.7;
  const buf = ctx.createBuffer(1, Math.round(RATE * secs), RATE);
  const d = buf.getChannelData(0);
  let low = 0;
  let band = 0;
  let phase = 0;
  for (let i = 0; i < d.length; i++) {
    const t = i / RATE;
    const x = i / d.length;
    if (kind === "whoosh") {
      const f = 2 * Math.sin((Math.PI * (500 + 2600 * Math.sin(Math.PI * x))) / RATE);
      low += f * band;
      band += f * (Math.random() * 2 - 1 - low - 0.7 * band);
      d[i] = band * Math.sin(Math.PI * x) ** 2 * 0.5;
    } else if (kind === "pop") {
      phase += (2 * Math.PI * (900 - 600 * x)) / RATE;
      d[i] = Math.sin(phase) * Math.min(1, t / 0.003) * (1 - x) ** 2;
    } else if (kind === "shimmer") {
      // Five tiny bells running upwards.
      [1568, 2093, 2637, 3136, 4186].forEach((f, n) => {
        const s = t - n * 0.055;
        if (s > 0) d[i] += Math.sin(2 * Math.PI * f * s) * 0.3 * Math.min(1, s / 0.002) * Math.exp(-7 * s);
      });
      d[i] *= Math.min(1, (1 - x) * 5);
    } else d[i] = (Math.sin(2 * Math.PI * 1318.5 * t) * 0.6 + Math.sin(2 * Math.PI * 2637 * t) * 0.25) * Math.min(1, t / 0.003) * Math.exp(-6 * t);
  }
  return buf;
}
const EFFECT_LEVEL = { whoosh: 0.35, pop: 0.3, ding: 0.2, shimmer: 0.16 } as const;

export type Mix = { voice: AudioBuffer; music: AudioBuffer | null; cues: SoundCue[]; phrases: Phrase[]; feel: Feel; seconds: number };

/** The whole soundtrack, ready to play or save. */
export async function mixSound(m: Mix): Promise<AudioBuffer> {
  const ctx = new OfflineAudioContext(2, Math.max(1, Math.ceil(m.seconds * RATE)), RATE);
  const play = (buffer: AudioBuffer, at: number, gain: AudioNode | number) => {
    const s = ctx.createBufferSource();
    s.buffer = buffer;
    if (typeof gain === "number") {
      const g = ctx.createGain();
      g.gain.value = gain;
      s.connect(g).connect(ctx.destination);
    } else s.connect(gain);
    s.start(Math.max(0, at));
  };
  const speech = speechLevel(m.voice.getChannelData(0), m.voice.sampleRate);
  const target = 0.15; // about the loudness TikTok and Reels expect
  play(m.voice, 0, speech > 0.0005 ? Math.min(6, Math.max(0.25, target / speech)) : 1);

  if (m.music) {
    const own = speechLevel(m.music.getChannelData(0), m.music.sampleRate) || 0.1;
    const under = (target * FEELS[m.feel].music) / own;
    const free = under * 1.8;
    const bus = ctx.createGain();
    bus.connect(ctx.destination);
    bus.gain.setValueAtTime(m.phrases[0]?.start < 0.5 ? under : free, 0);
    // Under the voice while they talk, back up in the longer gaps.
    let until = 0;
    for (let i = 0; i < m.phrases.length; i++) {
      const p = m.phrases[i];
      if (i === 0 ? p.start >= 0.5 : p.start - until > 0.9) {
        bus.gain.setValueAtTime(free, p.start - 0.15);
        bus.gain.linearRampToValueAtTime(under, p.start);
      }
      until = Math.max(until, p.end);
      const next = m.phrases[i + 1]?.start ?? Infinity;
      if (next - until > 0.9) {
        bus.gain.setValueAtTime(under, until);
        bus.gain.linearRampToValueAtTime(free, until + 0.4);
      }
    }
    const out = ctx.createGain();
    bus.disconnect();
    bus.connect(out).connect(ctx.destination);
    out.gain.setValueAtTime(1, Math.max(0, m.seconds - 1.2));
    out.gain.linearRampToValueAtTime(0, m.seconds);
    // A bed shorter than the video comes round again, faded over its own end.
    const over = Math.min(2, m.music.duration / 4);
    for (let at = 0; at < m.seconds; at += m.music.duration - over) {
      const g = ctx.createGain();
      g.gain.setValueAtTime(at ? 0 : 1, at);
      if (at) g.gain.linearRampToValueAtTime(1, at + over);
      const end = at + m.music.duration;
      g.gain.setValueAtTime(1, end - over);
      g.gain.linearRampToValueAtTime(0, end);
      g.connect(bus);
      play(m.music, at, g);
    }
  }
  const made = new Map<SoundCue["kind"], AudioBuffer>();
  for (const c of m.cues) {
    if (!made.has(c.kind)) made.set(c.kind, effect(ctx, c.kind));
    play(made.get(c.kind)!, c.at, EFFECT_LEVEL[c.kind]);
  }
  const mixed = await ctx.startRendering();
  limit([mixed.getChannelData(0), mixed.getChannelData(1)], RATE);
  return mixed;
}

/** The voice as a small WAV, which is all the listener needs. */
export async function voiceForListening(voice: AudioBuffer): Promise<Blob> {
  const rate = 16000;
  const ctx = new OfflineAudioContext(1, Math.max(1, Math.ceil(voice.duration * rate)), rate);
  const s = ctx.createBufferSource();
  s.buffer = voice;
  s.connect(ctx.destination);
  s.start();
  const d = (await ctx.startRendering()).getChannelData(0);
  const v = new DataView(new ArrayBuffer(44 + d.length * 2));
  const word = (at: number, s4: string) => [...s4].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)));
  word(0, "RIFF");
  v.setUint32(4, 36 + d.length * 2, true);
  word(8, "WAVEfmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  word(36, "data");
  v.setUint32(40, d.length * 2, true);
  for (let i = 0; i < d.length; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, d[i])) * 32767, true);
  return new Blob([v.buffer as ArrayBuffer], { type: "audio/wav" });
}

/** Music fetched and opened, ready to mix. */
export async function openMusic(url: string): Promise<AudioBuffer> {
  const r = await fetch(url);
  if (!r.ok) throw new Error("music");
  return new OfflineAudioContext(2, 1, RATE).decodeAudioData(await r.arrayBuffer());
}

/**
 * The sound of a video with words, light and an ending added: its own sound
 * untouched, a small sound or two, and the voice-over.
 * Voices must be at least 0.2 seconds apart.
 */
export async function mixEnding(m: { own: AudioBuffer; seconds: number; tail: number; cues: BlingCue[]; voices: { buffer: AudioBuffer; at: number }[] }): Promise<AudioBuffer> {
  const ctx = new OfflineAudioContext(2, Math.max(1, Math.ceil((m.seconds + m.tail) * RATE)), RATE);
  const play = (buffer: AudioBuffer, at: number, level: number) => {
    const s = ctx.createBufferSource();
    s.buffer = buffer;
    const g = ctx.createGain();
    g.gain.value = level;
    s.connect(g).connect(ctx.destination);
    s.start(at);
    return g;
  };
  // The video's own sound steps back while the voice-over talks.
  const under = ctx.createGain();
  under.connect(ctx.destination);
  const own = play(m.own, 0, 1);
  own.disconnect();
  own.connect(under);
  for (const v of m.voices) {
    if (v.at >= m.seconds) continue;
    const end = v.at + v.buffer.duration;
    under.gain.setValueAtTime(1, Math.max(0, v.at - 0.1));
    under.gain.linearRampToValueAtTime(0.3, v.at);
    under.gain.setValueAtTime(0.3, end);
    under.gain.linearRampToValueAtTime(1, end + 0.1);
  }
  if (m.tail) {
    // No sudden stop where the video ends.
    own.gain.setValueAtTime(1, Math.max(0, m.seconds - 0.25));
    own.gain.linearRampToValueAtTime(0, m.seconds);
  }
  for (const v of m.voices) {
    const speech = speechLevel(v.buffer.getChannelData(0), v.buffer.sampleRate);
    play(v.buffer, v.at, speech > 0.0005 ? Math.min(6, Math.max(0.25, 0.15 / speech)) : 1);
  }
  const made = new Map<Effect, AudioBuffer>();
  for (const c of m.cues) {
    if (!made.has(c.kind)) made.set(c.kind, effect(ctx, c.kind));
    play(made.get(c.kind)!, c.at, EFFECT_LEVEL[c.kind] * c.level * 1.3);
  }
  const mixed = await ctx.startRendering();
  limit([mixed.getChannelData(0), mixed.getChannelData(1)], RATE, 0.97);
  return mixed;
}
