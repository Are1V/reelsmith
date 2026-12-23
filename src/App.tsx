import { BadgeCheck } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { REPO_URL, type PlanId } from './config';
import InstallButton from './components/InstallButton';
import { GithubIcon, Logo } from './components/ui';
import Landing from './components/Landing';
import Legal from './components/Legal';
import Workspace from './components/Workspace';
import ProModal from './components/ProModal';
import { track } from './lib/analytics';
import { onLaunchFiles, takeSharedFile } from './lib/inbox';
import { activate, hasStoredLicense, revalidate } from './lib/pro';

const LEGAL = ['privacy', 'terms', 'refunds'];
const NAV = [
  ['#features', 'Features'],
  ['#apps', 'Apps'],
  ['#pricing', 'Pricing'],
  ['#faq', 'FAQ'],
] as const;
const legalAnchor = () => {
  const h = location.hash.slice(1);
  return LEGAL.includes(h) ? h : null;
};

/** How a file reached the editor, for the (optional, anonymous) usage counts. */
export type FileSource = 'picker' | 'drop' | 'share' | 'open-with';

export default function App() {
  const [file, setFile] = useState<File | null>(null);
  const [isPro, setPro] = useState(hasStoredLicense);
  const [pro, setProDialog] = useState<{ plan?: PlanId; message?: string } | null>(null);
  const [legal, setLegal] = useState(legalAnchor);
  const [notice, setNotice] = useState('');

  const closeLegal = useCallback(() => {
    if (location.hash) history.pushState(null, '', location.pathname + location.search);
    setLegal(null);
  }, []);

  const openFile = useCallback(
    (f: File, source: FileSource) => {
      track('File opened', { kind: f.type.startsWith('audio/') ? 'audio' : 'video', source });
      setNotice('');
      closeLegal();
      setFile(f);
    },
    [closeLegal],
  );

  const openPro = useCallback((from: string, plan?: PlanId) => {
    track('Pro opened', { from });
    setProDialog({ plan });
  }, []);

  // #privacy, #terms and #refunds show the legal pages; #pro opens the Pro dialog (for links in posts and emails);
  // #license=KEY activates a license or demo key, so a phone needs a tap instead of typing it.
  useEffect(() => {
    const onHash = () => {
      if (location.hash.startsWith('#license=')) {
        const raw = location.hash.slice('#license='.length);
        let key = raw;
        try {
          key = decodeURIComponent(raw);
        } catch {
          // A malformed %-sequence: use the text as it is.
        }
        // Out of the address bar and history at once.
        history.replaceState(null, '', location.pathname + location.search);
        activate(key)
          .then(() => {
            setPro(true);
            setProDialog({});
          })
          .catch((e: unknown) => setProDialog({ message: e instanceof Error ? e.message : 'That key could not be activated.' }));
        return;
      }
      if (location.hash === '#pro') {
        history.replaceState(null, '', location.pathname + location.search);
        openPro('link');
      }
      setLegal(legalAnchor());
    };
    onHash();
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, [openPro]);

  // Files from the operating system: shared from another app, or opened with Reelsmith.
  useEffect(() => {
    let alive = true;
    void takeSharedFile().then((shared) => {
      if (!alive || !shared) return;
      if (shared === 'missing') setNotice("The shared video didn't come through. Please choose it again below.");
      else openFile(shared, 'share');
    });
    onLaunchFiles((f) => alive && openFile(f, 'open-with'));
    return () => {
      alive = false;
    };
  }, [openFile]);

  useEffect(() => {
    void revalidate().then(setPro);
  }, []);

  // Tells main.tsx not to reload the page (for multi-core AI) while a project is open.
  useEffect(() => {
    document.documentElement.dataset.editing = file ? '1' : '';
  }, [file]);

  const home = () => {
    closeLegal();
    setFile(null);
  };

  return (
    <div className="flex min-h-full flex-col">
      <header className="sticky top-0 z-30 border-b border-line bg-white/85 pt-safe backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-[1500px] items-center gap-6 px-safe">
          <button className="flex shrink-0 items-center gap-2 rounded-md" onClick={home} title="Reelsmith home">
            <Logo className="h-7 w-7" />
            <span className="text-[17px] font-semibold tracking-tight">Reelsmith</span>
          </button>
          {!file && !legal && (
            <nav className="hidden items-center gap-1 text-sm md:flex" aria-label="Sections">
              {NAV.map(([href, label]) => (
                <a key={href} href={href} className="rounded-md px-2.5 py-1.5 text-muted transition-colors hover:text-fg">
                  {label}
                </a>
              ))}
            </nav>
          )}
          <div className="ml-auto flex items-center gap-2">
            <InstallButton compact />
            <a className="btn-quiet hidden !px-2.5 sm:inline-flex" href={REPO_URL} target="_blank" rel="noreferrer" aria-label="Reelsmith on GitHub">
              <GithubIcon />
            </a>
            {isPro ? (
              <button className="btn-ghost" onClick={() => openPro('header')}>
                <BadgeCheck className="h-4 w-4 text-hot" aria-hidden />
                Pro
              </button>
            ) : (
              <button className="btn-primary" onClick={() => openPro('header')}>
                Get Pro
              </button>
            )}
          </div>
        </div>
      </header>

      {notice && (
        <div className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-center text-sm text-amber-900" role="status">
          {notice}
        </div>
      )}

      {legal && <Legal anchor={legal} onBack={closeLegal} />}
      {/* Kept mounted under the legal page so an open project isn't lost. */}
      <div className={legal ? 'hidden' : 'contents'}>
        {file ? (
          <Workspace file={file} isPro={isPro} onUpgrade={(feature) => openPro(feature)} onClose={() => setFile(null)} />
        ) : (
          <Landing onFile={openFile} onUpgrade={(plan) => openPro('pricing', plan)} />
        )}
      </div>

      {pro && <ProModal isPro={isPro} plan={pro.plan} message={pro.message} onChange={setPro} onClose={() => setProDialog(null)} />}
    </div>
  );
}
