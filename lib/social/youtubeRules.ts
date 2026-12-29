// The rules for posting a video to someone's own YouTube channel, kept apart from
// the network calls so they can be tested. YouTube's API terms ask us to let the
// person choose "made for kids" before upload and to show that by uploading they
// confirm the video follows YouTube's Terms of Service.

export const YOUTUBE_SCOPES = ["openid", "email", "https://www.googleapis.com/auth/youtube.upload"];
export const YOUTUBE_TERMS_URL = "https://www.youtube.com/t/terms";
export const YT_TITLE_MAX = 100;
export const YT_DESCRIPTION_MAX = 5000;
export const YT_MAX_BYTES = 200 * 1024 * 1024;

export type YouTubePrivacy = "public" | "unlisted" | "private";
export const YT_PRIVACY: { id: YouTubePrivacy; label: string }[] = [
  { id: "public", label: "Public (anyone can find it)" },
  { id: "unlisted", label: "Unlisted (only people with the link)" },
  { id: "private", label: "Private (only you)" },
];

export type YouTubePostRequest = {
  videoUrl: string;
  title: string;
  description: string;
  privacy: YouTubePrivacy;
  madeForKids: boolean;
  /** A tall video of up to 3 minutes is posted as a Short. */
  short?: boolean;
  /** Tells YouTube the video is realistic AI-made ("altered or synthetic") content. On unless the person turns it off. */
  aiMade?: boolean;
};

/** YouTube refuses titles with < or >, and titles over 100 characters. */
export function cleanTitle(raw: string): string {
  return raw.replace(/[<>]/g, "").replace(/\s+/g, " ").trim().slice(0, YT_TITLE_MAX).trim();
}

export function cleanDescription(raw: string): string {
  return raw.replace(/[<>]/g, "").trim().slice(0, YT_DESCRIPTION_MAX);
}

/** A starting title from the post words: the first line, without hashtags. */
export function suggestTitle(words: string): string {
  const first = (words.split(/\n/).find((l) => l.replace(/#\S+/g, "").trim()) ?? "").replace(/#\S+/g, "");
  return cleanTitle(first) || "New video";
}

/** Checks what the browser sent. Returns the cleaned request or what's wrong, in plain words. */
export function checkPostRequest(body: unknown): { ok: true; req: YouTubePostRequest } | { ok: false; error: string } {
  const b = (body ?? {}) as Record<string, unknown>;
  if (typeof b.videoUrl !== "string" || !b.videoUrl) return { ok: false, error: "Pick a video to post." };
  const title = cleanTitle(typeof b.title === "string" ? b.title : "");
  if (!title) return { ok: false, error: "Please give the video a title." };
  if (b.privacy !== "public" && b.privacy !== "unlisted" && b.privacy !== "private") return { ok: false, error: "Please choose who can see it." };
  if (typeof b.madeForKids !== "boolean") return { ok: false, error: "Please say whether the video is made for kids." };
  let description = cleanDescription(typeof b.description === "string" ? b.description : "");
  const short = b.short === true;
  if (short && !/#shorts\b/i.test(`${title} ${description}`)) description = `${description}${description ? "\n\n" : ""}#Shorts`.slice(0, YT_DESCRIPTION_MAX);
  return { ok: true, req: { videoUrl: b.videoUrl, title, description, privacy: b.privacy, madeForKids: b.madeForKids, short, aiMade: b.aiMade !== false } };
}

/** The video details YouTube is sent (snippet and status parts). */
export function videoResource(r: YouTubePostRequest) {
  return {
    snippet: { title: r.title, description: r.description, categoryId: "22" },
    status: { privacyStatus: r.privacy, selfDeclaredMadeForKids: r.madeForKids, embeddable: true, containsSyntheticMedia: r.aiMade !== false },
  };
}

/** Tall and no longer than 3 minutes: YouTube shows it as a Short. */
export function isShortShape(w: number, h: number, seconds?: number): boolean {
  return h > w && (seconds === undefined || seconds <= 180);
}

/** Who can use it: while Google is still checking the app, only the owner; YOUTUBE_POSTING=on opens it to everyone. */
export function youtubeOpenTo(env: { YOUTUBE_POSTING?: string }, isAdmin: boolean): boolean {
  return (env.YOUTUBE_POSTING ?? "").trim().toLowerCase() === "on" || isAdmin;
}
