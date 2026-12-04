"use client";

// "Sign out" for the studio menus (Rob, 2026-12-04). Shows nothing when accounts are off.

import { useState } from "react";
import { GlassIcon } from "../GlassIcon";
import { useAccount } from "./Account";

export default function SignOutButton({ variant = "nav" }: { variant?: "nav" | "phone" }) {
  const a = useAccount();
  const [busy, setBusy] = useState(false);
  if (!a) return null;
  const click = () => {
    if (busy) return;
    setBusy(true);
    void a.signOut();
  };
  const label = busy ? "Signing out…" : "Sign out";
  if (variant === "phone")
    return (
      <button className="mobile-tool signout-tool" onClick={click} disabled={busy}>
        <GlassIcon name="signout" size={20} tile />
        <span className="start-text">
          <strong>{label}</strong>
          <span>{a.me.email}. Your work stays saved in your account.</span>
        </span>
      </button>
    );
  return (
    <button className="nav-item signout-item" onClick={click} disabled={busy} title={`Signed in as ${a.me.email}`}>
      <span className="nav-icon" aria-hidden>
        <GlassIcon name="signout" size={18} />
      </span>
      {label}
    </button>
  );
}
