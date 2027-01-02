import { AudioBufferSink, AudioBufferSource, ALL_FORMATS, BlobSource, BufferTarget, canEncodeAudio, CanvasSource, getFirstEncodableVideoCodec, Input, Mp4OutputFormat, Output, VideoSampleSink } from "mediabunny";
import { drawFrame, type Ctx2D, type Picture, type Scene } from "./popDraw";

// Opens the person's video and saves the finished one, all in their own
// browser (WebCodecs, through mediabunny). Nothing here is sent anywhere.
// Loaded only when someone uses Make it pop or Words and ending.

export type OpenVideo = { w: number; h: number; seconds: number; voice: AudioBuffer };

const TOO_NEW = "This browser can't open that kind of video. On an iPhone, choose Settings, Camera, Formats, Most Compatible for new videos, or save this one as an MP4 first.";

/** Whether this browser can put a video together at all. Asked before anything is paid for. */
export async function canMake(w: number, h: number): Promise<boolean> {
  if (typeof VideoEncoder === "undefined" || typeof VideoDecoder === "undefined") return false;
  return (await getFirstEncodableVideoCodec(["avc"], { width: w, height: h }).catch(() => null)) !== null;
}

/** Reads the size, the length and the sound. With needsSound off, a silent video opens with silence. */
export async function openVideo(file: Blob, maxSeconds: number, needsSound = true): Promise<OpenVideo> {
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  try {
    const video = await input.getPrimaryVideoTrack().catch(() => null);
    if (!video) throw new Error("We couldn't open that video. Please try another file.");
    if (!(await video.canDecode())) throw new Error(TOO_NEW);
    const audio = await input.getPrimaryAudioTrack();
    if (!audio && needsSound) throw new Error("This video has no sound. Make it pop is for videos where someone is talking.");
    if (audio && !(await audio.canDecode())) throw new Error(TOO_NEW);
    const seconds = await video.computeDuration();
    if (seconds > maxSeconds + 0.5) throw new Error(`That video is over ${Math.round(maxSeconds / 60)} minutes. Please trim it first.`);
    let voice: AudioBuffer | null = null;
    if (audio) for await (const { buffer, timestamp } of new AudioBufferSink(audio).buffers()) {
      const rate = buffer.sampleRate;
      voice ??= new AudioBuffer({ length: Math.ceil((seconds + 0.1) * rate), sampleRate: rate, numberOfChannels: Math.min(2, buffer.numberOfChannels) });
      const at = Math.round(timestamp * rate);
      for (let c = 0; c < voice.numberOfChannels; c++) {
        const from = buffer.getChannelData(c).subarray(Math.max(0, -at));
        if (from.length && at < voice.length) voice.getChannelData(c).set(from.subarray(0, voice.length - Math.max(0, at)), Math.max(0, at));
      }
    }
    if (!voice && needsSound) throw new Error("We couldn't hear any sound in this video.");
    voice ??= new AudioBuffer({ length: Math.ceil((seconds + 0.1) * 48000), sampleRate: 48000, numberOfChannels: 2 });
    return { w: await video.getDisplayWidth(), h: await video.getDisplayHeight(), seconds, voice };
  } finally {
    input.dispose();
  }
}

/** Draws every frame and saves the finished MP4. */
export async function renderPop(file: Blob, scene: Scene, sound: AudioBuffer, seconds: number, onProgress: (p: number) => void, stop: () => boolean): Promise<Blob> {
  return renderVideo(file, { out: scene.out, draw: (ctx, t, picture) => picture && drawFrame(ctx, scene, t, picture) }, sound, seconds, 0, onProgress, stop);
}

export type Drawing = {
  out: { w: number; h: number };
  /** With a picture, t is the time in the video. Without one, t is the time since the extra ending began. */
  draw: (ctx: Ctx2D, t: number, picture: Picture | null) => void;
};

/** Any drawing over a video, with an optional extra ending of `tail` seconds after it. */
export async function renderVideo(file: Blob, scene: Drawing, sound: AudioBuffer, seconds: number, tail: number, onProgress: (p: number) => void, stop: () => boolean): Promise<Blob> {
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  const canvas = document.createElement("canvas");
  canvas.width = scene.out.w;
  canvas.height = scene.out.h;
  const ctx = canvas.getContext("2d", { alpha: false })!;
  const target = new BufferTarget();
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: "in-memory" }), target });
  let done = false;
  try {
    const track = (await input.getPrimaryVideoTrack())!;
    const rate = (await track.computePacketStats(120)).averagePacketRate;
    const fps = rate >= 45 ? 30 : Math.min(30, Math.max(15, Math.round(rate) || 30));
    const pictures = new CanvasSource(canvas, { codec: "avc", bitrate: Math.round((scene.out.w * scene.out.h * fps * 0.1) / 1e5) * 1e5, keyFrameInterval: 2 });
    // Apps like Instagram want AAC sound. Browsers that can't make it get our own encoder.
    if (!(await canEncodeAudio("aac", { numberOfChannels: 2, sampleRate: sound.sampleRate, bitrate: 192000 }))) (await import("@mediabunny/aac-encoder")).registerAacEncoder();
    const audio = new AudioBufferSource({ codec: "aac", bitrate: 192000 });
    output.addVideoTrack(pictures, { frameRate: fps });
    output.addAudioTrack(audio);
    await output.start();
    const first = await track.getFirstTimestamp();
    const shown = Math.max(1, Math.floor(seconds * fps));
    const total = shown + Math.round(tail * fps);
    const length = tail ? total / fps : seconds;
    const times = Array.from({ length: shown }, (_, i) => Math.max(first, i / fps));
    let i = 0;
    let heard = 0;
    for await (const sample of new VideoSampleSink(track).samplesAtTimestamps(times)) {
      try {
        if (stop()) throw new Error("stopped");
        const t = i / fps;
        // No picture for this moment (a gap in the file): the last one stays up.
        if (sample) scene.draw(ctx, t, (c, sx, sy, sw, sh, dw, dh) => sample.draw(c, sx, sy, sw, sh, 0, 0, dw, dh));
        await pictures.add(t, 1 / fps);
      } finally {
        sample?.close();
      }
      // The sound goes in a second at a time, alongside the pictures.
      if (i / fps >= heard) await addSound(audio, sound, heard++, length);
      i++;
      if (i % 5 === 0) onProgress(i / total);
    }
    for (; i < total; i++) {
      if (stop()) throw new Error("stopped");
      scene.draw(ctx, (i - shown) / fps, null);
      await pictures.add(i / fps, 1 / fps);
      if (i / fps >= heard) await addSound(audio, sound, heard++, length);
      if (i % 5 === 0) {
        onProgress(i / total);
        await new Promise((r) => setTimeout(r)); // lets the page show how far along it is
      }
    }
    while (heard < length) await addSound(audio, sound, heard++, length);
    pictures.close();
    audio.close();
    await output.finalize();
    done = true;
    onProgress(1);
    return new Blob([target.buffer!], { type: "video/mp4" });
  } finally {
    if (!done) await output.cancel().catch(() => {});
    input.dispose();
  }
}

/** A photo as a few seconds of still, silent video, so everything that works on a video works on a photo. */
export async function photoVideo(photo: Blob, seconds: number): Promise<Blob> {
  const img = await createImageBitmap(photo);
  const k = Math.min(1, 1080 / Math.min(img.width, img.height), 1920 / Math.max(img.width, img.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(2, Math.round((img.width * k) / 2) * 2);
  canvas.height = Math.max(2, Math.round((img.height * k) / 2) * 2);
  const ctx = canvas.getContext("2d", { alpha: false })!;
  ctx.fillStyle = "#ffffff"; // behind a see-through picture
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  img.close();
  const target = new BufferTarget();
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: "in-memory" }), target });
  const pictures = new CanvasSource(canvas, { codec: "avc", bitrate: 12e6, keyFrameInterval: 1 });
  output.addVideoTrack(pictures, { frameRate: 30 });
  try {
    await output.start();
    for (let i = 0; i < Math.round(seconds * 30); i++) await pictures.add(i / 30, 1 / 30);
    pictures.close();
    await output.finalize();
  } catch (e) {
    await output.cancel().catch(() => {});
    throw e;
  }
  return new Blob([target.buffer!], { type: "video/mp4" });
}

async function addSound(to: AudioBufferSource, sound: AudioBuffer, second: number, seconds: number) {
  const rate = sound.sampleRate;
  const from = second * rate;
  const end = Math.min(sound.length, from + rate, Math.round(seconds * rate));
  if (end <= from) return;
  const part = new AudioBuffer({ length: end - from, sampleRate: rate, numberOfChannels: sound.numberOfChannels });
  for (let c = 0; c < sound.numberOfChannels; c++) part.copyToChannel(sound.getChannelData(c).subarray(from, end), c);
  await to.add(part);
}
