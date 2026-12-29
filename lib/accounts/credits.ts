// How many credits each piece of real AI work takes from a person's balance.
// The price shown before a job is a rounded-up estimate (lib/pricing.ts). The
// balance is charged for each step as it starts, at the same rate but without
// the rounding up, so what comes off is about the estimate or a little under.
// Failed steps are given back automatically.

import { engineFor, LOOK_USD } from "../avatar";
import { CREDIT_COST_USD, COST_MARGIN } from "../pricing";
import {
  CAPTIONS_MODEL,
  FILL_IMAGE_MODEL,
  FILL_VIDEO_MODEL,
  RESIZE_VIDEO_MODEL,
  CARD_MOTION_MODEL,
  MERGE_AUDIO_MODEL,
  TRANSCRIBE_MODEL,
  COMPOSE_MODEL,
  TRIM_MODEL,
  LOUDNORM_MODEL,
  estimateCost,
  LAST_FRAME_MODEL,
  MERGE_VIDEOS_MODEL,
  MUSIC_MODEL,
  NATIVE_TALK_MODELS,
  unitPrice,
  TALK_VIDEO_MODEL,
  VOICE_MODEL,
  type ModelInfo,
} from "../models";
import { TALK_PRICES, MAX_TALK_SECONDS, talkSeconds } from "../talk";

/** Credits for a cost in USD, to one decimal place, never less than 0.1. */
export function creditsForUsd(usd: number): number {
  if (!(usd > 0)) return 0;
  return Math.max(0.1, Math.round(((usd * COST_MARGIN) / CREDIT_COST_USD) * 10) / 10);
}

/** A balance as people see it: whole credits, rounded down. */
export function shownCredits(balance: number): number {
  return Math.max(0, Math.floor(balance + 1e-9));
}

/**
 * One /api/generate step. Silent models get their sound in a separate step
 * (the add-sound model), which is charged on its own, so it isn't counted here.
 */
export function generateUsd(model: ModelInfo, duration: number | undefined, sound: boolean): number {
  return estimateCost(model, duration, model.audio ? sound : false);
}

/** One /api/tool step (storyboards and full ads). */
export function toolUsd(tool: string, opts: { seconds?: number; text?: string; model?: string }): number {
  const secs = Math.max(1, opts.seconds ?? 5);
  switch (tool) {
    case "voice":
      return ((opts.text ?? "").length / 1000) * unitPrice(VOICE_MODEL);
    case "music":
      return (secs / 60) * unitPrice(MUSIC_MODEL);
    case "card":
      return secs * unitPrice(CARD_MOTION_MODEL);
    case "mix":
      return secs * unitPrice(COMPOSE_MODEL);
    case "merge":
      return unitPrice(MERGE_VIDEOS_MODEL);
    case "last-frame":
      return unitPrice(LAST_FRAME_MODEL);
    case "talk-scene":
      return secs * unitPrice(TALK_VIDEO_MODEL);
    case "join":
      return secs * unitPrice(COMPOSE_MODEL);
    case "script-mix":
      return secs * unitPrice(COMPOSE_MODEL);
    case "script-join":
    case "script-merge":
      return unitPrice(MERGE_VIDEOS_MODEL);
    case "script-trim":
      return unitPrice(TRIM_MODEL);
    case "music-quiet":
      return unitPrice(LOUDNORM_MODEL);
    case "voice-join":
      return unitPrice(MERGE_AUDIO_MODEL);
    case "still-move":
      return secs * unitPrice(CARD_MOTION_MODEL);
    case "captions":
      return Math.ceil(secs / 60) * unitPrice(CAPTIONS_MODEL);
    case "transcribe":
      return Math.ceil(secs / 60) * unitPrice(TRANSCRIBE_MODEL);
    case "frame":
      return unitPrice(LAST_FRAME_MODEL);
    case "resize-video":
      return secs * unitPrice(RESIZE_VIDEO_MODEL);
    case "fill-image":
      return unitPrice(FILL_IMAGE_MODEL);
    case "fill-video":
      return secs * unitPrice(FILL_VIDEO_MODEL);
    case "to-16fps":
      return unitPrice(MERGE_VIDEOS_MODEL);
    case "sound-back":
      return secs * unitPrice(COMPOSE_MODEL);
    case "talk-native":
      return secs * unitPrice(NATIVE_TALK_MODELS[opts.model === "seedance" ? "seedance" : "kling3"]);
    default:
      return 0;
  }
}

/** "You, talking": reading the words in the person's voice. */
export function talkSpeechUsd(text: string): number {
  return (text.length / 1000) * TALK_PRICES.speechPer1000Chars;
}

/** My Avatar ("You, talking"): the talking video, from how long the words take to say, at the chosen quality. */
export function talkVideoUsd(text: string, quality?: unknown): number {
  const secs = Math.min(MAX_TALK_SECONDS, talkSeconds(text || "a few words"));
  return Math.max(3, secs) * engineFor(quality).perSecond;
}

/** My Avatar: one new look of you (a picture in another outfit or place). */
export function lookUsd(): number {
  return LOOK_USD;
}

/** "You, talking": the one-time voice copy (the consent check is on us). */
export function voiceCopyUsd(): number {
  return TALK_PRICES.clone;
}
