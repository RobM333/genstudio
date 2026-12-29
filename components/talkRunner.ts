// Makes a My Avatar video in the browser, one short fal job at a time: for each
// scene the words are read in the user's copied voice, then their photo (or one
// of their looks) says them. Several scenes are joined at the end.
// Progress is saved on the item, so a closed page carries on where it stopped
// and nothing already made is paid for twice.

import { avatarCost, engineFor, type AvatarEngineKey, type SayAs } from "@/lib/avatar";
import { MERGE_VIDEOS_MODEL, TRIM_MODEL } from "@/lib/models";
import { TALK_SPEECH_MODEL_ID } from "@/lib/talk";
import { post, waitFor, waitForResult } from "./storyRunner";

export type TalkScene = {
  text: string;
  photoUrl: string;
  photoToken: string;
  audioUrl?: string; // the words in their voice
  audioToken?: string;
  audioSeconds?: number; // how long the words last
  trimmed?: boolean; // the video was cut to the words (some engines add a silent tail where the mouth keeps moving)
  videoRequestId?: string; // the video job, so a closed page picks it up again instead of paying twice
  videoUrl?: string;
};

export type TalkJob = {
  text: string;
  language: string;
  seconds: number; // estimated from the words
  voiceId: string;
  voiceToken: string;
  photoUrl: string;
  photoToken: string;
  quality?: AvatarEngineKey; // older jobs have none: they were made at Best; test engines are owner-only
  scenes?: TalkScene[]; // My Avatar: the script in a few scenes; older jobs are one scene
  joinedUrl?: string;
  sayAs?: SayAs[]; // how to say names, used only while reading the words
  clipUrl?: string; // lip-sync engines: the person's own checked talking clip
  clipToken?: string;
  audioUrl?: string; // older one-scene jobs
  audioToken?: string;
  videoRequestId?: string;
  step?: string;
};

/** The scenes of a job: older saved jobs become one scene. */
export function jobScenes(job: TalkJob): TalkScene[] {
  if (!job.scenes || job.scenes.length === 0) {
    job.scenes = [
      { text: job.text, photoUrl: job.photoUrl, photoToken: job.photoToken, audioUrl: job.audioUrl, audioToken: job.audioToken, videoRequestId: job.videoRequestId },
    ];
  }
  return job.scenes;
}

/** What a job costs to make: each scene's words and talking video, at the job's quality. */
export function talkJobCost(job: TalkJob): number {
  const texts = job.scenes?.length ? job.scenes.map((s) => s.text) : [job.text];
  return avatarCost(texts, job.quality ?? "best", job.language);
}

export async function buildTalk(job: TalkJob, save: (j: TalkJob) => void): Promise<string> {
  const scenes = jobScenes(job);
  const quality = job.quality ?? "best";
  const engine = engineFor(quality);
  const n = scenes.length;
  const label = (i: number, what: string) => (n > 1 ? `Scene ${i + 1} of ${n}: ${what}` : what.charAt(0).toUpperCase() + what.slice(1));

  for (let i = 0; i < n; i++) {
    const sc = scenes[i];
    if (sc.videoUrl) {
      await trimToWords(sc, label(i, "tidying the ending"), job, save);
      continue;
    }
    if (!sc.audioUrl) {
      job.step = label(i, "reading your words in your voice");
      save(job);
      const res = await post("/api/talk", { action: "speak", text: sc.text, voiceId: job.voiceId, voiceToken: job.voiceToken, language: job.language, sayAs: job.sayAs });
      const out = await waitForResult(res.modelId ?? TALK_SPEECH_MODEL_ID, res);
      sc.audioUrl = out.url;
      sc.audioToken = out.token;
      sc.audioSeconds = out.seconds;
      save(job);
    }
    job.step = label(i, "making your avatar talk, lips matched to your voice");
    save(job);
    if (!sc.videoRequestId) {
      const res = await post("/api/talk", {
        action: "video",
        imageUrl: sc.photoUrl,
        imageToken: sc.photoToken,
        audioUrl: sc.audioUrl,
        audioToken: sc.audioToken,
        text: sc.text,
        quality,
        clipUrl: job.clipUrl,
        clipToken: job.clipToken,
      });
      if (res.status === "COMPLETED" && res.url) {
        sc.videoUrl = res.url;
        save(job);
        continue;
      }
      if (res.requestId) {
        sc.videoRequestId = res.requestId;
        save(job);
      }
      sc.videoUrl = await waitFor(res.modelId ?? engine.id, res);
    } else {
      sc.videoUrl = await waitFor(engine.id, { requestId: sc.videoRequestId });
    }
    save(job);
    await trimToWords(sc, label(i, "tidying the ending"), job, save);
  }

  if (n === 1) return scenes[0].videoUrl!;
  if (job.joinedUrl) return job.joinedUrl;
  job.step = "Joining the scenes";
  save(job);
  const res = await post("/api/tool", { tool: "merge", urls: scenes.map((s) => s.videoUrl) });
  job.joinedUrl = res.status === "COMPLETED" && res.url ? res.url : await waitFor(res.modelId ?? MERGE_VIDEOS_MODEL.id, res);
  save(job);
  return job.joinedUrl;
}

/**
 * Some engines (Kling) make the video a second or two longer than the words, and the mouth keeps moving
 * in that silent tail, which looks out of sync, above all between joined scenes (found 2026-12-29).
 * Each scene is cut to the words plus a short breath. If the cut fails the scene is kept as it is.
 */
async function trimToWords(sc: TalkScene, step: string, job: TalkJob, save: (j: TalkJob) => void) {
  if (sc.trimmed || !sc.videoUrl || !sc.audioSeconds || sc.videoUrl.startsWith("data:")) return;
  job.step = step;
  save(job);
  try {
    const res = await post("/api/tool", { tool: "script-trim", url: sc.videoUrl, seconds: Math.round((sc.audioSeconds + 0.25) * 100) / 100 });
    sc.videoUrl = res.status === "COMPLETED" && res.url ? res.url : await waitFor(res.modelId ?? TRIM_MODEL.id, res);
  } catch {
    // keep the untrimmed scene
  }
  sc.trimmed = true;
  save(job);
}
