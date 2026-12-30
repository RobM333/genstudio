import type { Metadata } from "next";
import Link from "next/link";
import LegalPage from "@/components/LegalPage";
import { BRAND_NAME } from "@/lib/appBrand";

export const metadata: Metadata = { title: `Terms of Use · ${BRAND_NAME}` };

export default function Terms() {
  return (
    <LegalPage title="Terms of Use">
      <p>
        These Terms of Use (&quot;Terms&quot;) govern your use of ToastyFly (the &quot;Service&quot;), operated by
        ToastyFly (&quot;we&quot;, &quot;us&quot;). By using the Service you agree to these Terms, our{" "}
        <Link href="/acceptable-use">Acceptable Use Policy</Link> and our <Link href="/privacy">Privacy Policy</Link>,
        which are part of these Terms. If you do not agree, do not use the Service.
      </p>

      <h2>1. Who can use ToastyFly</h2>
      <p>
        You must be at least 18 years old to use the Service. If you use it for a company or other organisation, you
        confirm you are allowed to accept these Terms for it.
      </p>

      <h2>2. What the Service does</h2>
      <p>
        ToastyFly lets you create images, videos and audio (&quot;Outputs&quot;) from prompts, images and other
        material you provide (&quot;Inputs&quot;). It uses AI models run by third-party providers. AI Outputs can be
        wrong, unexpected, or similar to content made for someone else. We do not review Outputs before you receive
        them. We may add, change or remove models and features, and we may set reasonable usage limits to keep the
        Service working for everyone.
      </p>

      <p>
        <strong>Your account and credits.</strong> You sign in with your email address and a one-time code we email
        you. Keep access to your email safe, because anyone who can read it can sign in as you. One account is for one
        person. Making Outputs uses credits from your account. Before a job starts we show its price as an estimated
        range; credits come off as each step of the job starts. If a step fails on the AI service, its credits come
        back automatically. Credits are not money, have no cash value, can&apos;t be transferred or sold, and (unless
        the law says otherwise, or our &quot;no wasted credits&quot; promise applies) are not refunded. Free credits,
        such as a Founding member&apos;s free month or bonus credits for inviting friends, may have an end date that we
        tell you about. We may correct a
        balance that is wrong because of a mistake or misuse. You can delete your account at any time on your account
        page; unused credits are lost when you do.
      </p>

      <h2>3. Your responsibility for Inputs and Outputs</h2>
      <ul>
        <li>
          You are solely responsible for your Inputs, the Outputs you generate, and how you use, publish or share
          them. You use Outputs at your own risk.
        </li>
        <li>
          Before using an Output, especially in advertising or for commercial purposes, you are responsible for
          checking that it is accurate and lawful and does not infringe anyone&apos;s rights, including copyright,
          trademark, privacy and publicity rights.
        </li>
        <li>
          You confirm you have the rights and permissions needed for your Inputs. If an Input shows or sounds like a
          real person, you confirm you have that person&apos;s permission to use their face, body or voice.
        </li>
        <li>
          Where the law or the platform you post on requires it, you will clearly label Outputs as AI-generated and
          will not remove provenance information or watermarks we or our providers add.
        </li>
        <li>You must follow the <Link href="/acceptable-use">Acceptable Use Policy</Link>.</li>
      </ul>

      <h2>4. Who owns what</h2>
      <ul>
        <li>
          You own your Inputs. As between you and us, you also own your Outputs, to the extent the law allows. You can
          use them commercially, subject to these Terms. We don&apos;t guarantee that Outputs are protected by
          copyright or are unique to you.
        </li>
        <li>
          You give us a limited, non-exclusive licence to store, process, transmit and display your Inputs and Outputs
          only to run, secure and support the Service for you. This licence ends when you delete the content or your
          account, except for copies we must keep by law or that sit in backups for a short time.
        </li>
        <li>
          <strong>We do not use your Inputs or Outputs to train AI models</strong>, and we do not use them in our
          marketing without your permission. Our model providers process your content to create your Outputs under
          their own terms. The <Link href="/privacy">Privacy Policy</Link> explains how.
        </li>
        <li>ToastyFly&apos;s software, design and brand belong to us.</li>
      </ul>

      <h2>5. Safety, moderation and our right to act</h2>
      <p>
        We use automated filters, and our providers use their own safety checks. Some prompts will be refused. We may
        remove or disable Outputs, and suspend or close accounts, if we reasonably believe you broke these Terms or the
        Acceptable Use Policy, or if the law or our providers require it. We report child sexual abuse material and
        other illegal content to the authorities. If we suspend your account, you can ask us to review the decision at
        <a href="mailto:hello@toastyfly.com">hello@toastyfly.com</a>.
      </p>

      <h2>6. Reporting content and copyright</h2>
      <ul>
        <li>
          Anyone can report content they believe is illegal, harmful, or uses their likeness without permission by
          writing to <a href="mailto:hello@toastyfly.com">hello@toastyfly.com</a>. We aim to remove non-consensual intimate imagery within 48 hours of a valid report.
        </li>
        <li>
          If you believe content infringes your copyright, send a notice to our copyright agent, ToastyFly Copyright Agent,
          at <a href="mailto:hello@toastyfly.com">hello@toastyfly.com</a> with &quot;Copyright notice&quot; in the
          subject line. Include: your signature, the work you claim is infringed, where the content is, your
          contact details, a statement of good-faith belief, and a statement under penalty of perjury that your notice
          is accurate and that you are the owner or authorised to act for them. Users can send a counter-notice. We
          close the accounts of repeat infringers.
        </li>
      </ul>

      <h2>7. Credits, payments and refunds</h2>
      <p>
        <strong>The Founding offer.</strong> Founding members get one month of the Creator plan free, starting the day
        they first sign in. It comes with a set number of credits (currently 500), not unlimited use: when they are used
        up, new jobs stop until the month ends or you choose a plan. We don&apos;t ask for a card for the free month, so
        it can&apos;t renew into a paid plan by itself. A few days before it ends we email you the founding price we
        plan to offer, which is shown as an estimate. Nothing is charged unless you choose a paid plan later and confirm
        its exact price at that time. If you don&apos;t, your account moves to the Free plan when the month ends, which
        currently tops your balance up to 50 credits at the start of each month (unused Free credits don&apos;t add
        up), and you keep your saved work and any credits left over. We may change the Free plan and the founding price
        before paid plans launch, and will tell you before any change that affects you.
      </p>
      <p>
        <strong>Invite links.</strong> You may share your personal invite link. When someone who doesn&apos;t already
        have an account joins the waitlist with it, you and they each get bonus credits (currently 100) once you both
        have accounts, for up to 5 people per person. The first link someone joins with is the one that counts.
        Inviting yourself (for example with a second address or a throwaway inbox), making up people, or spamming your
        link is not allowed; we may withhold or remove bonus credits that came from misuse and may end the reward at any
        time without affecting bonuses already fairly earned. Bonus credits follow the same rules as other credits.
      </p>
      <p>
        <strong>Paid plans.</strong> Paid plans are not on sale yet. Before they are, we will add their prices, credit
        rules, billing, renewals, taxes, cancellation and refunds to these Terms and tell you at least 30 days before
        those terms apply to you. Payments will be handled by our payment processor, and we will not store your card
        details.
      </p>

      <h2>8. No warranty</h2>
      <p>
        The Service and all Outputs are provided &quot;as is&quot; and &quot;as available&quot;, without warranties of
        any kind, express or implied, including fitness for a particular purpose, accuracy and non-infringement. We
        don&apos;t promise the Service will always be available or error-free.
      </p>

      <h2>9. Limitation of liability</h2>
      <p>
        To the fullest extent the law allows, we are not liable for any indirect, incidental, special, consequential or
        punitive damages, or for lost profits, revenue, data or goodwill, arising from your use of the Service or any
        Output. Our total liability for any claim is limited to the greater of what you paid us in the 12 months before
        the claim and US$100. Some places don&apos;t allow these limits, so they may not all apply to you.
      </p>

      <h2>10. Indemnity</h2>
      <p>
        You agree to defend and compensate us for claims, losses and costs (including reasonable legal fees) brought by
        third parties and arising from your Inputs, your Outputs, how you used them, or your breach of these Terms.
      </p>

      <h2>11. Changes to these Terms</h2>
      <p>
        We may update these Terms. For important changes, we will give you at least 30 days&apos; notice in the Service
        or by email before they take effect. If you keep using the Service after that, you accept the new Terms. If you
        don&apos;t agree, you can stop using the Service and delete your account.
      </p>

      <h2>12. Ending your use</h2>
      <p>
        You can stop using ToastyFly at any time. We may end or suspend your access as described in section 5. Sections
        that by their nature should continue (such as ownership, liability and indemnity) still apply afterwards.
      </p>

      <h2>13. Disputes and governing law</h2>
      <p>
        These Terms are governed by the laws of the State of California, USA, without regard to its conflict of laws
        rules. Before starting any legal claim, please write to us at{" "}
        <a href="mailto:hello@toastyfly.com">hello@toastyfly.com</a> so we can try to sort it out informally within 30
        days. If we can&apos;t, any dispute will be decided by the state or federal courts located in California, and
        you and we agree to their jurisdiction. Nothing here takes away rights you have under the consumer protection
        laws of the place where you live.
      </p>

      <h2>14. Contact</h2>
      <p>ToastyFly, <a href="mailto:hello@toastyfly.com">hello@toastyfly.com</a>.</p>
    </LegalPage>
  );
}
