"use client";

import { useRef, useState } from "react";
import type { AppMode } from "@/lib/config";
import { GlassIcon } from "./GlassIcon";
import PostPack from "./PostPack";

// "Post Everywhere" in the studio's menu: one post becomes every size, starting from
// something already made here or from the person's own picture or video. The
// same panel also sits under every finished result.

export type SizePost = { id: string; kind: "image" | "video"; url: string; prompt: string; hasAudio?: boolean; voiced?: boolean };

const PICTURE_TYPES = ["image/png", "image/jpeg", "image/webp"];
const VIDEO_TYPES = ["video/mp4", "video/quicktime", "video/webm"];

/** Sends the file straight to storage (our server only hands out the upload address). */
async function uploadPost(file: File): Promise<string> {
  const kind = file.type.startsWith("video/") ? "clip" : "picture";
  const res = await fetch("/api/upload", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind, type: file.type, size: file.size }) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "We couldn't upload that file.");
  if (data.demo) return URL.createObjectURL(file); // demo mode: the file stays in this browser
  const put = await fetch(data.uploadUrl, { method: "PUT", body: file, headers: { "Content-Type": file.type } });
  if (!put.ok) throw new Error("The upload didn't finish. Please try again.");
  return String(data.fileUrl);
}

export default function EverySize({ mode, posts, onMake }: { mode: AppMode; posts: SizePost[]; onMake: (where: "script" | "create") => void }) {
  const [picked, setPicked] = useState<SizePost | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  async function onFile(file: File | undefined) {
    if (!file) return;
    setError("");
    if (![...PICTURE_TYPES, ...VIDEO_TYPES].includes(file.type)) {
      setError("Please use a JPG, PNG or WebP picture, or an MP4, MOV or WebM video.");
      return;
    }
    setUploading(true);
    try {
      const url = await uploadPost(file);
      const video = file.type.startsWith("video/");
      setPicked({ id: `upload-${Date.now()}`, kind: video ? "video" : "image", url, prompt: "The person's own post", hasAudio: video, voiced: false });
    } catch (e) {
      setError(e instanceof Error ? e.message : "We couldn't upload that file.");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  return (
    <div className="page everysize">
      <div className="page-head">
        <h1 className="glass-title">
          <GlassIcon name="sizes" size={30} /> Post Everywhere
        </h1>
        <p className="muted">Already have a post? Upload it (even one that&apos;s already on Instagram or TikTok) and get it at the right size and length for TikTok, Reels, Stories, the Instagram feed, Shorts, YouTube, Facebook, X, LinkedIn and Pinterest. You can also pick something you made here, or make a new one.</p>
        <p className="everysize-files">
          <GlassIcon name="download" size={16} /> <span><strong>This gets your files ready to download.</strong> Nothing is posted for you until you choose to post it.</span>
        </p>
      </div>

      {picked ? (
        <div className="everysize-picked">
          <div className="everysize-source">
            {picked.kind === "video" ? <video src={picked.url} controls playsInline preload="metadata" /> : /* eslint-disable-next-line @next/next/no-img-element */ <img src={picked.url} alt="Your post" />}
            <button className="btn btn-small" onClick={() => setPicked(null)}>
              Pick a different one
            </button>
          </div>
          <PostPack key={picked.id} item={picked} mode={mode} startOpen />
        </div>
      ) : (
        <>
          <div className="everysize-upload">
            <input ref={fileRef} type="file" accept={[...PICTURE_TYPES, ...VIDEO_TYPES].join(",")} hidden onChange={(e) => onFile(e.target.files?.[0])} />
            <button className="btn btn-glass-go" onClick={() => fileRef.current?.click()} disabled={uploading || mode === "locked"}>
              {uploading ? "Uploading…" : <><GlassIcon name="upload" size={18} /> Upload your own picture or video</>}
            </button>
            <span className="muted small">Uploading is free. Pictures: JPG, PNG or WebP. Videos: MP4, MOV or WebM. Only use posts you own or have the right to use.</span>
          </div>
          {error && <p className="error small">{error}</p>}
          <div className="everysize-make">
            <strong>Don&apos;t have one yet?</strong>
            <span className="muted small">Make it here first. When it&apos;s finished, press{" "}
              <span className="inline-glass">
                <GlassIcon name="sizes" size={14} />
              </span>{" "}
              <strong>Post everywhere</strong> under it.</span>
            <div className="everysize-make-actions">
              <button className="btn btn-small" onClick={() => onMake("script")}>
                <GlassIcon name="script" size={16} /> Turn a script into a video
              </button>
              <button className="btn btn-small" onClick={() => onMake("create")}>
                <GlassIcon name="spark" size={16} /> Make a picture or video
              </button>
            </div>
          </div>
          <h3 className="everysize-sub">Or pick one you made</h3>
          {posts.length === 0 ? (
            <p className="muted">Your finished pictures and videos will show up here.</p>
          ) : (
            <div className="everysize-grid">
              {posts.map((p) => (
                <button key={p.id} className="everysize-tile" onClick={() => setPicked(p)} title={p.prompt}>
                  {p.kind === "video" ? <video src={p.url} muted playsInline preload="metadata" /> : /* eslint-disable-next-line @next/next/no-img-element */ <img src={p.url} alt="" loading="lazy" />}
                  <span className="everysize-kind">{p.kind === "video" ? "Video" : "Picture"}</span>
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
