import type { Metadata } from "next";
import Link from "next/link";
import LegalPage from "@/components/LegalPage";
import { BRAND_NAME } from "@/lib/appBrand";

export const metadata: Metadata = { title: `Delete your data · ${BRAND_NAME}` };

// Public data deletion instructions. Meta (Instagram) app settings link here; Google and TikTok reviewers read it too.
export default function DataDeletion() {
  return (
    <LegalPage title="How to delete your data">
      <p>You can delete your ToastyFly data yourself at any time, or ask us to do it for you.</p>

      <h2>Delete your whole account</h2>
      <ol>
        <li>
          Sign in at <Link href="/signin">toastyfly.com/signin</Link> and open your account page.
        </li>
        <li>Under Delete your account, type DELETE and press Delete my ToastyFly account.</li>
      </ol>
      <p>
        This deletes your account details, credit history, saved work, voice copy link and every connected app (including
        Instagram, TikTok, YouTube and ElevenLabs) straight away. Backups at our hosting provider clear within 30 days.
      </p>

      <h2>Disconnect only Instagram, TikTok or YouTube</h2>
      <ul>
        <li>On your ToastyFly account page, choose Disconnect next to the app. We delete its sign-in token straight away.</li>
        <li>
          Or remove ToastyFly from inside the app: in Instagram, Settings, then Website permissions, then Apps and
          websites; in TikTok, Settings and privacy, then Security, then Manage app permissions; for YouTube, at{" "}
          <a href="https://myaccount.google.com/permissions" target="_blank" rel="noreferrer">
            myaccount.google.com/permissions
          </a>
          .
        </li>
      </ul>
      <p>
        Removing ToastyFly inside the app stops us posting, but doesn&apos;t delete what we saved. To have that deleted
        too, email us as below.
      </p>

      <h2>Ask us to delete it</h2>
      <p>
        Email <a href="mailto:hello@toastyfly.com?subject=Delete%20my%20data">hello@toastyfly.com</a> from the email
        address on your account, with the subject &quot;Delete my data&quot;. We delete your data, including anything we
        received from Instagram, TikTok or YouTube, within 30 days and email you when it&apos;s done. Posts already
        published to your social accounts stay there; delete them in that app.
      </p>

      <p>
        More detail is in our <Link href="/privacy">Privacy Policy</Link>.
      </p>
    </LegalPage>
  );
}
