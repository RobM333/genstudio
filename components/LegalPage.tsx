import Link from "next/link";

export const LEGAL_VERSION = "2026-12-30";

export default function LegalPage({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="legal">
      <Link href="/" className="legal-back">
        ← Back to ToastyFly
      </Link>
      <h1>{title}</h1>
      <p className="muted">Last updated: {LEGAL_VERSION}</p>
      {children}
      <p className="legal-links">
        <Link href="/terms">Terms of Use</Link> · <Link href="/acceptable-use">Acceptable Use Policy</Link> ·{" "}
        <Link href="/privacy">Privacy Policy</Link> ·{" "}
        <Link href="/data-deletion">Delete your data</Link>
      </p>
    </div>
  );
}
