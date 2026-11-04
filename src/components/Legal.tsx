import { useEffect } from 'react';
import { CONTACT, CONTACT_LABEL, REPO_URL } from '../config';

const UPDATED = 'November 2026';

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="card scroll-mt-24 space-y-3 p-6 text-sm leading-relaxed text-white/85">
      <h2 className="font-display text-3xl tracking-wide text-white">{title}</h2>
      {children}
    </section>
  );
}

/** Privacy policy, terms and refund policy. Payment providers require these before you can sell Pro. */
export default function Legal({ anchor, onBack }: { anchor: string; onBack(): void }) {
  useEffect(() => {
    document.getElementById(anchor)?.scrollIntoView();
  }, [anchor]);

  const contact = (
    <a className="text-hot underline" href={CONTACT}>
      {CONTACT_LABEL}
    </a>
  );

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 space-y-6 px-4 py-10">
      <button className="btn-ghost" onClick={onBack}>
        ← Back to Reelsmith
      </button>
      <p className="text-xs text-muted">Last updated {UPDATED}</p>

      <Section id="privacy" title="PRIVACY">
        <p>
          <b>Short version: your videos never leave your device.</b> Reelsmith is a static website. Transcription, editing and
          video export all happen inside your browser. There is no Reelsmith server that receives your files.
        </p>
        <p>
          <b>Stored on your device only:</b> transcripts and edits (IndexedDB, so you can pick up where you left off), your
          logo and settings (localStorage), and your Pro license key if you have one. Clear your browser's site data to remove
          them, or use “forget” on the home page.
        </p>
        <p>
          <b>No analytics, no ads, no tracking cookies.</b>
        </p>
        <p>
          <b>Third parties you connect to:</b>
        </p>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <b>The website host</b> (e.g. GitHub Pages) serves the app's files and, like any web server, may log your IP
            address.
          </li>
          <li>
            <b>Hugging Face</b> serves the Whisper speech model the first time you transcribe. It sees a normal download
            request, never your audio.
          </li>
          <li>
            <b>Lemon Squeezy</b> handles Pro payments as merchant of record, under{' '}
            <a className="underline" href="https://www.lemonsqueezy.com/privacy" target="_blank" rel="noreferrer">
              its own privacy policy
            </a>
            . To check a license, the app sends Lemon Squeezy your license key and a generic device label.
          </li>
        </ul>
        <p>Questions: {contact}.</p>
      </Section>

      <Section id="terms" title="TERMS">
        <p>
          Reelsmith is open-source software under the{' '}
          <a className="underline" href={`${REPO_URL}/blob/main/LICENSE`} target="_blank" rel="noreferrer">
            MIT license
          </a>
          , provided “as is”, without warranty of any kind. AI transcription can be wrong, so check your captions before
          you publish.
        </p>
        <p>
          <b>Your content stays yours.</b> You need the rights to anything you process, and you're responsible for what you
          publish. Don't use Reelsmith for anything illegal.
        </p>
        <p>
          <b>Pro</b> unlocks extra features in the app for the person who bought it. A license can be activated on a
          reasonable number of your own browsers. Because the code is open, features are unlocked on trust. Please don't
          share keys. Features may change as the project evolves. If something you paid for is removed, you're entitled
          to a refund.
        </p>
      </Section>

      <Section id="refunds" title="REFUNDS">
        <p>
          If Pro isn't for you, ask for a refund within <b>14 days</b> of purchase and you'll get your money back, no questions
          asked. Reply to your Lemon Squeezy receipt email or contact {contact}. Refunds go back to your original payment
          method, and the license key is deactivated.
        </p>
      </Section>
    </main>
  );
}
