import { ArrowLeft } from 'lucide-react';
import { useEffect } from 'react';
import { CONTACT, CONTACT_LABEL, REPO_URL } from '../config';
import { ANALYTICS } from '../lib/analytics';

const UPDATED = 'December 2026';

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="card scroll-mt-24 space-y-3 p-6 text-sm leading-relaxed text-zinc-300 sm:p-8">
      <h2 className="text-2xl font-semibold tracking-tight text-white">{title}</h2>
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
    <main className="mx-auto w-full max-w-3xl flex-1 space-y-6 px-safe py-10 pb-safe">
      <button className="btn-ghost" onClick={onBack}>
        <ArrowLeft className="h-4 w-4" aria-hidden />
        Back to Reelsmith
      </button>
      <p className="hint">Last updated {UPDATED}</p>

      <Section id="privacy" title="Privacy">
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
          <b>Shared videos:</b> when you share a video to the installed app from another app, your browser keeps it in this
          device's storage only until the editor opens it, then deletes it.
        </p>
        {ANALYTICS ? (
          <p>
            <b>No ads, no tracking cookies.</b> To learn which features people use, the site counts anonymous events (for
            example “a clip was exported”) with {ANALYTICS}, which sets no cookies and stores no personal data. File names,
            transcripts and anything you type are never sent.
          </p>
        ) : (
          <p>
            <b>No analytics, no ads, no tracking cookies.</b>
          </p>
        )}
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
          {ANALYTICS && (
            <li>
              <b>{ANALYTICS}</b> receives the anonymous usage events described above, plus the page address and your
              browser's general type, as any website visit would.
            </li>
          )}
        </ul>
        <p>Questions: {contact}.</p>
      </Section>

      <Section id="terms" title="Terms">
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
        <p>
          <b>Monthly and yearly plans</b> renew automatically until you cancel, which you can do at any time from the link
          in your receipt email; Pro then stays on until the end of the period you paid for. <b>Lifetime</b> is a single
          payment that unlocks Pro for as long as Reelsmith offers it.
        </p>
      </Section>

      <Section id="refunds" title="Refunds">
        <p>
          If Pro isn't for you, ask for a refund within <b>14 days</b> of purchase and you'll get your money back, no questions
          asked. Reply to your Lemon Squeezy receipt email or contact {contact}. Refunds go back to your original payment
          method, and the license key is deactivated.
        </p>
      </Section>
    </main>
  );
}
