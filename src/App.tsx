import { useCallback, useEffect, useState } from 'react';
import { REPO_URL, type PlanId } from './config';
import InstallButton from './components/InstallButton';
import Landing from './components/Landing';
import Legal from './components/Legal';
import Workspace from './components/Workspace';
import ProModal from './components/ProModal';
import { track } from './lib/analytics';
import { onLaunchFiles, takeSharedFile } from './lib/inbox';
import { hasStoredLicense, revalidate } from './lib/pro';

const LEGAL = ['privacy', 'terms', 'refunds'];
const legalAnchor = () => {
  const h = location.hash.slice(1);
  return LEGAL.includes(h) ? h : null;
};

/** How a file reached the editor, for the (optional, anonymous) usage counts. */
export type FileSource = 'picker' | 'drop' | 'share' | 'open-with';

export default function App() {
  const [file, setFile] = useState<File | null>(null);
  const [isPro, setPro] = useState(hasStoredLicense);
  const [pro, setProDialog] = useState<{ plan?: PlanId } | null>(null);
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

  // #privacy, #terms and #refunds show the legal pages; #pro opens the Pro dialog (for links in posts and emails).
  useEffect(() => {
    const onHash = () => {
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

  const home = () => {
    closeLegal();
    setFile(null);
  };

  return (
    <div className="flex min-h-full flex-col">
      <header className="sticky top-0 z-30 border-b border-line bg-ink/85 backdrop-blur">
        <div className="mx-auto flex max-w-[1500px] items-center gap-3 px-4 py-3">
          <button className="flex shrink-0 items-center gap-2" onClick={home} title="Home">
            <img src="./favicon.svg" alt="" className="h-8 w-8" />
            <span className="font-display text-xl tracking-wide">REELSMITH</span>
          </button>
          <span className="hidden rounded-full border border-line px-2.5 py-1 text-xs text-muted md:inline">
            🔒 100% in your browser · nothing is uploaded
          </span>
          <div className="ml-auto flex items-center gap-2">
            <InstallButton compact />
            <a className="btn-ghost hidden sm:inline-flex" href={REPO_URL} target="_blank" rel="noreferrer">
              ★ GitHub
            </a>
            <button className={isPro ? 'btn-ghost' : 'btn-primary'} onClick={() => openPro('header')}>
              {isPro ? '✦ Pro active' : '✦ Go Pro'}
            </button>
          </div>
        </div>
      </header>

      {notice && (
        <div className="border-b border-warm/40 bg-warm/10 px-4 py-2 text-center text-sm" role="status">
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

      {pro && <ProModal isPro={isPro} plan={pro.plan} onChange={setPro} onClose={() => setProDialog(null)} />}
    </div>
  );
}
