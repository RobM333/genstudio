import { NextResponse } from "next/server";
import { getMode } from "@/lib/config";
import { fal } from "@/lib/fal";
import { checkPrompt } from "@/lib/safety";
import { makeDemoMedia } from "@/lib/demo";
import { isFalMediaUrl } from "@/lib/models";
import { sign, verify } from "@/lib/references";
import {
  checkConsent,
  CLIP_CONSENT_WORDS,
  CODE_MINUTES,
  MIN_CLIP_SECONDS,
  speechSeconds,
  MAX_TALK_CHARS,
  newCode,
  speechLanguage,
  TALK_MOTION,
  TALK_SPEECH_MODEL_ID,
  TRANSCRIBE_MODEL_ID,
  VOICE_CLONE_MODEL_ID,
} from "@/lib/talk";
import { accountsOn } from "@/lib/accounts/config";
import { currentUser, payForStep, signInNeeded, stepFailed } from "@/lib/accounts/current";
import { setVoice } from "@/lib/accounts/store";
import { lookUsd, talkSpeechUsd, talkVideoUsd, voiceCopyUsd } from "@/lib/accounts/credits";
import { checkAvatarScript, engineFor, engineInput, isClipEngine, isTestEngine, lookPrompt, pronunciationTone } from "@/lib/avatar";
import { PRODUCT_IMAGE_MODEL } from "@/lib/models";

export const dynamic = "force-dynamic";

// Talking videos in your own voice.
// Setup (once):
//   POST {action:"code"}             a fresh consent code, signed with the time
//   POST form (file, code, ts, ...)  the recording: uploaded, then transcribed to check the consent sentence
//   GET ?step=consent                when the sentence and code are heard from one speaker, the voice copy starts
//   GET ?step=clone                  the finished copy, signed so only copies made here can be used
// Each video:
//   POST {action:"speak"}            reads the words in the copied voice (poll /api/status)
//   POST {action:"video"}            makes the user's own photo (or one of their looks) say them, at the chosen quality (poll /api/status)
// My Avatar looks:
//   POST {action:"look"}             a new picture of the user, from their own checked photo, in another place or outfit
//   GET ?step=look                   the finished look, signed as the user's own person picture so it can talk
//   POST {action:"clip"}             checks the talking clip (uploaded straight to storage) for the consent line + code
//   GET ?step=clip                   the clip check result, signed as the user's own talking clip (lip-sync engines)

const MAX_VOICE_BYTES = 5 * 1024 * 1024;

function bad(error = "Bad request.", status = 400) {
  return NextResponse.json({ error }, { status });
}

export async function POST(req: Request) {
  const mode = getMode();
  if (mode === "locked") return bad("Real generation is switched off.", 403);
  if (!(req.headers.get("content-type") ?? "").includes("application/json")) return recording(req, mode);

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return bad();
  }

  if (body.action === "code") {
    const code = newCode();
    const ts = String(Date.now());
    return NextResponse.json({ code, ts, codeToken: sign("talk-code", code, ts) });
  }

  if (body.action === "speak") {
    const text = String(body.text ?? "").replace(/\s+/g, " ").trim().slice(0, MAX_TALK_CHARS);
    const voiceId = String(body.voiceId ?? "");
    if (!text || !voiceId) return bad();
    if (!checkPrompt(text).ok) return bad("These words can't be used. Please change them and try again.", 422);
    const script = checkAvatarScript(text);
    if (!script.ok) return bad(script.reason, 422);
    // How to say names: only the words in this text, and only spellings that pass the same check.
    const tone = pronunciationTone(body.sayAs, text).filter((l) => checkPrompt(l.replace("/", " ")).ok);
    if (mode === "demo") return NextResponse.json({ status: "COMPLETED", demo: true, url: "demo", resultToken: "demo" });
    // Only voices copied here, after the consent check, can be used.
    if (!verify(String(body.voiceToken ?? ""), "voice", voiceId)) return bad("Please set up your voice again.", 403);
    // With accounts on, a voice copy can only be used by the account it belongs to.
    if (accountsOn()) {
      const user = await currentUser(req);
      if (!user) return signInNeeded();
      if (user.deletedVoices?.includes(voiceId)) return bad("You deleted this voice copy. Please set up your voice again.", 403);
      if (!user.voice) await setVoice(user.id, voiceId); // a copy made in this browser before accounts existed
      else if (user.voice.id !== voiceId) return bad("Please set up your voice again.", 403);
    }
    const pay = await payForStep(req, talkSpeechUsd(text), "My Avatar: your voice");
    if (pay.error) return pay.error;
    const input = {
      text,
      voice_setting: { voice_id: voiceId, speed: 1, vol: 1 },
      language_boost: speechLanguage(String(body.language ?? "")) as "English",
      output_format: "url" as const,
    };
    const submit = (withNames: boolean) =>
      fal.queue.submit(TALK_SPEECH_MODEL_ID, { input: withNames && tone.length ? { ...input, pronunciation_dict: { tone_list: tone } } : input });
    try {
      let request_id: string;
      try {
        ({ request_id } = await submit(true));
      } catch (err) {
        // If the speech service won't take the name spellings, read the words without them rather than fail.
        if (!tone.length) throw err;
        console.error("talk speak: name spellings refused, trying without", falDetail(err));
        ({ request_id } = await submit(false));
      }
      await pay.done(request_id);
      return NextResponse.json({ status: "IN_QUEUE", requestId: request_id, modelId: TALK_SPEECH_MODEL_ID });
    } catch (err) {
      await pay.undo();
      const detail = falDetail(err);
      console.error("talk speak failed", detail, err);
      const user = accountsOn() ? await currentUser(req).catch(() => null) : null;
      const status = (err as { status?: number })?.status;
      const ours = status === 401 || status === 403 || /balance|locked|credit|unauthor/i.test(detail);
      const reason = ours
        ? "Our AI service is paused on our side right now. It used none of your credits. Please try again a bit later."
        : "Couldn't read the words in your voice. It used none of your credits. Please try again.";
      // The owner sees what the service said, so the cause can be fixed.
      return bad(user?.admin ? `${reason} (Owner note: ${status ?? "?"} ${detail.slice(0, 200)})` : reason, 502);
    }
  }

  if (body.action === "video") {
    const imageUrl = String(body.imageUrl ?? "");
    const audioUrl = String(body.audioUrl ?? "");
    if (mode === "demo") {
      await new Promise((r) => setTimeout(r, 2500));
      const text = String(body.text ?? "Your talking video").slice(0, 200);
      return NextResponse.json({ status: "COMPLETED", demo: true, url: makeDemoMedia({ prompt: text, kind: "video", aspectRatio: "9:16", modelName: "Talking video" }) });
    }
    // The photo must be the user's own checked person picture (or, for lip-sync, their own checked talking clip),
    // and the voice must have been made here.
    const clipUrl = String(body.clipUrl ?? "");
    if (isClipEngine(body.quality)) {
      if (!isFalMediaUrl(clipUrl) || !verify(String(body.clipToken ?? ""), "talk-clip", clipUrl)) return bad("Please film your talking clip again.", 403);
    } else if (!isFalMediaUrl(imageUrl) || !verify(String(body.imageToken ?? ""), "ref", imageUrl, "person")) return bad("Please add your photo again.", 403);
    if (!isFalMediaUrl(audioUrl) || !verify(String(body.audioToken ?? ""), "result", audioUrl)) return bad();
    // Older saved jobs have no quality: they were made with the Best engine.
    const engine = engineFor(body.quality ?? "best");
    // The extra engines are only for the owner's engine test.
    if (isTestEngine(body.quality)) {
      const user = accountsOn() ? await currentUser(req) : null;
      if (!user?.admin) return bad("That engine isn't available.", 403);
    }
    const pay = await payForStep(req, talkVideoUsd(String(body.text ?? ""), body.quality ?? "best"), `My Avatar: video (${engine.label})`);
    if (pay.error) return pay.error;
    try {
      const { request_id } = await fal.queue.submit(engine.id, { input: engineInput(body.quality ?? "best", imageUrl, audioUrl, TALK_MOTION, clipUrl) });
      await pay.done(request_id);
      return NextResponse.json({ status: "IN_QUEUE", requestId: request_id, modelId: engine.id });
    } catch (err) {
      await pay.undo();
      console.error("talk video failed", err);
      return bad("Couldn't start the talking video. Please try again.", 502);
    }
  }

  // The talking clip: the browser uploaded it straight to fal storage; here the consent line and code are checked.
  if (body.action === "clip") {
    const fileUrl = String(body.fileUrl ?? "");
    const code = String(body.code ?? "");
    const ts = String(body.ts ?? "");
    if (body.consent !== "yes") return bad("Please confirm this is you and you agree to us using your face and voice.");
    if (!/^\d{4}$/.test(code) || !verify(String(body.codeToken ?? ""), "talk-code", code, ts)) return bad("Please start the clip again.");
    if (Date.now() - Number(ts) > CODE_MINUTES * 60 * 1000) return bad("Your code ran out. Please start again for a new one.");
    if (mode === "demo") return NextResponse.json({ status: "COMPLETED", demo: true, url: fileUrl || "demo", token: "demo" });
    if (!isFalMediaUrl(fileUrl)) return bad("We couldn't find your clip. Please upload it again.");
    if (accountsOn() && !(await currentUser(req))) return signInNeeded();
    try {
      const { request_id } = await fal.queue.submit(TRANSCRIBE_MODEL_ID, { input: { audio_url: fileUrl, diarize: true, tag_audio_events: false } });
      return NextResponse.json({ status: "CHECKING", requestId: request_id, checkToken: sign("clip-check", request_id, fileUrl, code) });
    } catch (err) {
      console.error("talk clip check failed", falDetail(err));
      return bad("We couldn't check your clip. Please try again.", 502);
    }
  }

  if (body.action === "look") {
    const photoUrl = String(body.photoUrl ?? "");
    const place = String(body.ownPlace ?? "").slice(0, 200);
    const outfit = String(body.outfit ?? "").slice(0, 150);
    const shape = body.shape === "16:9" || body.shape === "1:1" ? body.shape : "9:16";
    if (!checkPrompt(`${place} ${outfit}`).ok) return bad("That place or outfit can't be used. Please change it.", 422);
    if (mode === "demo") return NextResponse.json({ status: "COMPLETED", demo: true, url: photoUrl || "demo", token: "demo" });
    // A look is only ever made from the user's own checked person photo.
    if (!isFalMediaUrl(photoUrl) || !verify(String(body.photoToken ?? ""), "ref", photoUrl, "person")) return bad("Please add your photo again.", 403);
    const pay = await payForStep(req, lookUsd(), "My Avatar: new look");
    if (pay.error) return pay.error;
    try {
      const { request_id } = await fal.queue.submit(PRODUCT_IMAGE_MODEL.id, {
        input: { prompt: lookPrompt(String(body.place ?? ""), place, outfit), image_urls: [photoUrl], aspect_ratio: shape, resolution: "1K", num_images: 1 },
      });
      await pay.done(request_id);
      return NextResponse.json({ status: "MAKING", requestId: request_id, lookToken: sign("avatar-look", request_id) });
    } catch (err) {
      await pay.undo();
      console.error("avatar look failed", err);
      return bad("Couldn't start the new look. Please try again.", 502);
    }
  }

  return bad();
}

/** The voice recording: checked for the consent sentence before any copy is made. */
async function recording(req: Request, mode: string) {
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return bad();
  }
  const code = String(form.get("code") ?? "");
  const ts = String(form.get("ts") ?? "");
  const file = form.get("file");
  if (form.get("consent") !== "yes") return bad("Please confirm this is your own voice and you agree to us copying it.");
  if (!/^\d{4}$/.test(code) || !verify(String(form.get("codeToken") ?? ""), "talk-code", code, ts)) return bad("Please start the recording again.");
  if (Date.now() - Number(ts) > CODE_MINUTES * 60 * 1000) return bad("Your code ran out. Please start again for a new one.");
  if (!(file instanceof Blob) || file.size === 0) return bad("No recording received.");
  if (file.size > MAX_VOICE_BYTES) return bad("That recording is too long. Please keep it under a minute and a half.", 413);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const isWav = bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 && bytes[8] === 0x57 && bytes[9] === 0x41 && bytes[10] === 0x56 && bytes[11] === 0x45;
  if (!isWav) return bad("We couldn't read that recording. Please try again.");

  if (mode === "demo") {
    // No AI service in demo mode: nothing is checked or copied.
    await new Promise((r) => setTimeout(r, 1200));
    return NextResponse.json({ status: "COMPLETED", demo: true, voiceId: "demo", voiceToken: "demo" });
  }

  try {
    const audioUrl = await fal.storage.upload(new Blob([bytes], { type: "audio/wav" }));
    const { request_id } = await fal.queue.submit(TRANSCRIBE_MODEL_ID, { input: { audio_url: audioUrl, diarize: true, tag_audio_events: false } });
    return NextResponse.json({ status: "CHECKING", requestId: request_id, audioUrl, code, checkToken: sign("talk-check", request_id, audioUrl, code) });
  } catch (err) {
    console.error("talk recording failed", err);
    return bad("Couldn't upload the recording. Please try again.", 502);
  }
}

export async function GET(req: Request) {
  const u = new URL(req.url);
  const step = u.searchParams.get("step");
  const requestId = u.searchParams.get("requestId") ?? "";
  if (!/^[\w-]{8,100}$/.test(requestId)) return bad();
  if (getMode() !== "live") return bad("Real generation is not switched on.", 403);

  if (step === "consent") {
    const audioUrl = u.searchParams.get("audioUrl") ?? "";
    const code = u.searchParams.get("code") ?? "";
    if (!isFalMediaUrl(audioUrl) || !verify(u.searchParams.get("checkToken") ?? "", "talk-check", requestId, audioUrl, code)) return bad();
    try {
      const status = await fal.queue.status(TRANSCRIBE_MODEL_ID, { requestId });
      if (status.status !== "COMPLETED") return NextResponse.json({ status: "CHECKING" });
      const result = await fal.queue.result(TRANSCRIBE_MODEL_ID, { requestId });
      const data = result.data as { text?: string; words?: { type?: string; speaker_id?: string | null }[] };
      const speakers = new Set((data.words ?? []).filter((w) => w.type === "word" && w.speaker_id).map((w) => w.speaker_id)).size;
      const verdict = checkConsent(String(data.text ?? ""), code, speakers);
      if (!verdict.ok) return NextResponse.json({ status: "REJECTED", error: verdict.reason });
      // The same recording that holds the consent sentence is the one copied. The copy is the paid part.
      const pay = await payForStep(req, voiceCopyUsd(), "My Avatar: voice copy (once)");
      if (pay.error) return pay.error;
      let clone: { request_id: string };
      try {
        clone = await fal.queue.submit(VOICE_CLONE_MODEL_ID, { input: { audio_url: audioUrl, noise_reduction: true, need_volume_normalization: true } });
      } catch (err) {
        await pay.undo();
        throw err;
      }
      await pay.done(clone.request_id);
      return NextResponse.json({ status: "COPYING", requestId: clone.request_id, cloneToken: sign("talk-clone", clone.request_id) });
    } catch (err) {
      console.error("talk consent check failed", err);
      return NextResponse.json({ status: "FAILED", error: "We couldn't check the recording. Please try again. It won't use any of your credits." });
    }
  }

  if (step === "clip") {
    const fileUrl = u.searchParams.get("fileUrl") ?? "";
    const code = u.searchParams.get("code") ?? "";
    if (!isFalMediaUrl(fileUrl) || !verify(u.searchParams.get("checkToken") ?? "", "clip-check", requestId, fileUrl, code)) return bad();
    try {
      const status = await fal.queue.status(TRANSCRIBE_MODEL_ID, { requestId });
      if (status.status !== "COMPLETED") return NextResponse.json({ status: "CHECKING" });
      const result = await fal.queue.result(TRANSCRIBE_MODEL_ID, { requestId });
      const data = result.data as { text?: string; words?: { type?: string; speaker_id?: string | null; start?: number; end?: number }[] };
      const spoken = (data.words ?? []).filter((w) => w.type === "word");
      const speakers = new Set(spoken.filter((w) => w.speaker_id).map((w) => w.speaker_id)).size;
      const verdict = checkConsent(String(data.text ?? ""), code, speakers, CLIP_CONSENT_WORDS);
      if (!verdict.ok) return NextResponse.json({ status: "REJECTED", error: verdict.reason.replace("the box", "the line on screen") });
      // Actual talking, not just length: long quiet parts don't count.
      const seconds = Math.round(speechSeconds(spoken));
      if (seconds < MIN_CLIP_SECONDS)
        return NextResponse.json({ status: "REJECTED", error: `We only heard about ${seconds} seconds of talking (quiet parts don't count). Please film again and keep talking the whole time, at least ${MIN_CLIP_SECONDS} seconds of talking, the line included.` });
      return NextResponse.json({ status: "COMPLETED", url: fileUrl, seconds, token: sign("talk-clip", fileUrl) });
    } catch (err) {
      console.error("talk clip check failed", falDetail(err));
      return NextResponse.json({ status: "FAILED", error: "We couldn't check your clip. Please try again. It won't use any of your credits." });
    }
  }

  if (step === "clone") {
    if (!verify(u.searchParams.get("cloneToken") ?? "", "talk-clone", requestId)) return bad();
    try {
      const status = await fal.queue.status(VOICE_CLONE_MODEL_ID, { requestId });
      if (status.status !== "COMPLETED") return NextResponse.json({ status: "COPYING" });
      const result = await fal.queue.result(VOICE_CLONE_MODEL_ID, { requestId });
      const voiceId = String((result.data as { custom_voice_id?: string })?.custom_voice_id ?? "");
      if (!voiceId) {
        await stepFailed(req, requestId, "the voice copy didn't work");
        return NextResponse.json({ status: "FAILED", error: "The voice copy didn't work. Please try a clearer recording. It won't use any of your credits." });
      }
      const user = await currentUser(req);
      if (user) await setVoice(user.id, voiceId);
      return NextResponse.json({ status: "COMPLETED", voiceId, voiceToken: sign("voice", voiceId) });
    } catch (err) {
      console.error("talk clone failed", err);
      await stepFailed(req, requestId, "the voice copy didn't work");
      return NextResponse.json({ status: "FAILED", error: "The voice copy didn't work. Please try a clearer recording in a quiet room." });
    }
  }

  if (step === "look") {
    if (!verify(u.searchParams.get("lookToken") ?? "", "avatar-look", requestId)) return bad();
    try {
      const status = await fal.queue.status(PRODUCT_IMAGE_MODEL.id, { requestId });
      if (status.status !== "COMPLETED") return NextResponse.json({ status: "MAKING" });
      const result = await fal.queue.result(PRODUCT_IMAGE_MODEL.id, { requestId });
      const url = String((result.data as { images?: { url?: string }[] })?.images?.[0]?.url ?? "");
      if (!isFalMediaUrl(url)) {
        await stepFailed(req, requestId, "the new look didn't work");
        return NextResponse.json({ status: "FAILED", error: "The new look didn't work. It won't use any of your credits." });
      }
      // Made from the user's own checked photo, so it can stand in for it as their person picture.
      return NextResponse.json({ status: "COMPLETED", url, token: sign("ref", url, "person") });
    } catch (err) {
      console.error("avatar look check failed", err);
      await stepFailed(req, requestId, "the new look didn't work");
      return NextResponse.json({ status: "FAILED", error: "The new look didn't work. It won't use any of your credits." });
    }
  }

  return bad();
}

/** What fal said about a refused request, as text. */
function falDetail(err: unknown): string {
  const e = err as { status?: number; message?: string; body?: { detail?: unknown } };
  const d = e?.body?.detail;
  return (typeof d === "string" ? d : d ? JSON.stringify(d) : e?.message ?? String(err)).slice(0, 500);
}
