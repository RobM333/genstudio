"use client";

// One place to add a photo: drop a file from a folder, pick one, or take one
// with the camera (Rob, 2026-12-29). The camera picture is checked and used
// exactly like a picked file. Reusable anywhere a single photo is added.

import { useEffect, useRef, useState } from "react";
import { InlineIcon } from "./GlassIcon";

const PHOTO_TYPES = ["image/png", "image/jpeg", "image/webp"];

type Props = {
  /** Called with the chosen or taken photo. */
  onFile: (file: File) => void;
  /** Runs before anything opens; return a message to stop (for example "Please tick the box first."). */
  check?: () => string | null;
  disabled?: boolean;
  /** Shown instead of the buttons while the photo uploads or is checked. */
  busy?: string | null;
  label?: string;
  /** Camera: "user" is the front (selfie) camera. */
  facing?: "user" | "environment";
};

export default function PhotoPicker({ onFile, check, disabled, busy, label = "Add my photo", facing = "user" }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const [over, setOver] = useState(false);
  const [camera, setCamera] = useState(false);
  const [shot, setShot] = useState<{ file: File; url: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [live, setLive] = useState(false); // the camera is sending pictures
  const [streamId, setStreamId] = useState(0); // a new camera stream, so the view attaches it again

  const stopCamera = () => {
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
  };
  useEffect(() => stopCamera, []);
  useEffect(() => () => { if (shot) URL.revokeObjectURL(shot.url); }, [shot]);

  function blocked(): boolean {
    const why = check?.() ?? null;
    setError(why);
    return Boolean(why);
  }

  function take(file: File | undefined) {
    if (!file) return;
    if (!PHOTO_TYPES.includes(file.type)) return setError("Please use a PNG, JPG or WebP photo.");
    setError(null);
    onFile(file);
  }

  async function openCamera() {
    if (blocked()) return;
    stopCamera(); // a camera left open (for example from Retake) can block a new one
    setShot(null);
    if (!navigator.mediaDevices?.getUserMedia) return setError("This browser can't use a camera here. Drop or pick a photo instead.");
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 1280 } }, audio: false });
      stream.current = s;
      setLive(false);
      setCamera(true);
      setStreamId((n) => n + 1); // the effect below attaches it once the view is on screen
    } catch (e) {
      const name = (e as { name?: string }).name;
      setError(
        name === "NotAllowedError" || name === "SecurityError"
          ? "We need your permission to use the camera. Click the camera icon in your browser's address bar, choose Allow, then press Take a photo again."
          : name === "NotFoundError" || name === "OverconstrainedError"
            ? "We couldn't find a camera. Drop or pick a photo instead."
            : "We couldn't start the camera. Close other apps that might be using it, or drop a photo instead.",
      );
    }
  }

  // Attach the stream after the video view is on screen (it isn't yet when the camera opens),
  // and say so if no picture arrives within a few seconds.
  useEffect(() => {
    if (!camera || shot) return;
    const v = video.current;
    const s = stream.current;
    if (!v || !s) return;
    v.muted = true;
    v.playsInline = true;
    v.srcObject = s;
    const onReady = () => {
      v.play().catch(() => {});
      if (v.videoWidth > 0) setLive(true);
    };
    v.addEventListener("loadedmetadata", onReady);
    v.addEventListener("playing", onReady);
    v.play().catch(() => {});
    const watchdog = setTimeout(() => {
      if (!v.videoWidth)
        setError(
          "Your camera isn't sending a picture. Check that nothing covers the lens (some laptops have a small privacy slider or a camera key), close other apps that use the camera (Zoom, Teams, the Camera app), then press Cancel and try again. Or drop a photo instead.",
        );
    }, 4000);
    return () => {
      clearTimeout(watchdog);
      v.removeEventListener("loadedmetadata", onReady);
      v.removeEventListener("playing", onReady);
    };
  }, [camera, shot, streamId]);

  function capture() {
    const v = video.current;
    if (!v || !v.videoWidth) return setError("The camera isn't ready yet. Wait a moment for your picture to appear, then press Take the photo.");
    const c = document.createElement("canvas");
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    c.getContext("2d")!.drawImage(v, 0, 0);
    c.toBlob(
      (b) => {
        if (!b) return setError("Couldn't take the photo. Please try again.");
        setShot({ file: new File([b], "camera-photo.jpg", { type: "image/jpeg" }), url: URL.createObjectURL(b) });
        stopCamera();
      },
      "image/jpeg",
      0.92,
    );
  }

  function closeCamera() {
    stopCamera();
    setError(null);
    setCamera(false);
    setShot(null);
  }

  if (busy) return <button className="btn" disabled>{busy}</button>;

  if (camera)
    return (
      <div className="photo-cam">
        {shot ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={shot.url} alt="Your photo" className="photo-cam-view" />
        ) : (
          <video ref={video} className="photo-cam-view mirror" playsInline muted />
        )}
        <p className="muted small">Face the camera in good light, head and shoulders, on your own.</p>
        <div className="talk-rec">
          {shot ? (
            <>
              <button
                className="btn btn-light"
                onClick={() => {
                  const f = shot.file;
                  closeCamera();
                  take(f);
                }}
              >
                Use this photo
              </button>
              <button className="btn" onClick={openCamera}>
                Retake
              </button>
            </>
          ) : (
            <button className="btn btn-light" onClick={capture} disabled={!live}>
              <InlineIcon name="camera" /> {live ? "Take the photo" : "Starting the camera..."}
            </button>
          )}
          <button className="link-btn" onClick={closeCamera}>
            Cancel
          </button>
        </div>
        {error && <p className="notice warn small-notice">{error}</p>}
      </div>
    );

  return (
    <div>
      <div
        className={over ? "photo-drop over" : "photo-drop"}
        role="button"
        tabIndex={0}
        aria-disabled={disabled}
        onClick={() => !disabled && !blocked() && input.current?.click()}
        onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && !disabled && !blocked() && input.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          if (disabled || blocked()) return;
          take(e.dataTransfer.files?.[0]);
        }}
      >
        <strong>＋ {label}</strong>
        <span className="muted small">Drag a photo here from a folder, or click to choose one</span>
      </div>
      <div className="photo-or">
        <span className="muted small">or</span>
        <button className="btn" disabled={disabled} onClick={openCamera}>
          <InlineIcon name="camera" /> Take a photo with your camera
        </button>
      </div>
      <input
        ref={input}
        type="file"
        accept={PHOTO_TYPES.join(",")}
        hidden
        onChange={(e) => {
          take(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      {error && <p className="notice warn small-notice">{error}</p>}
    </div>
  );
}
