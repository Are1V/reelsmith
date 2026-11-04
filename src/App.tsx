import { useEffect, useState } from 'react';
import { REPO_URL } from './config';
import Landing from './components/Landing';
import Legal from './components/Legal';
import Workspace from './components/Workspace';
import ProModal from './components/ProModal';
import { hasStoredLicense, revalidate } from './lib/pro';

const LEGAL = ['privacy', 'terms', 'refunds'];
const legalAnchor = () => {
  const h = location.hash.slice(1);
  return LEGAL.includes(h) ? h : null;
};

export default function App() {
  const [file, setFile] = useState<File | null>(null);
  const [isPro, setPro] = useState(hasStoredLicense);
  const [proOpen, setProOpen] = useState(false);
  const [legal, setLegal] = useState(legalAnchor);

  useEffect(() => {
    const onHash = () => setLegal(legalAnchor());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  const closeLegal = () => {
    if (location.hash) history.pushState(null, '', location.pathname + location.search);
    setLegal(null);
  };
  const home = () => {
    closeLegal();
    setFile(null);
  };

  useEffect(() => {
    void revalidate().then(setPro);
  }, []);

  return (
    <div className="flex min-h-full flex-col">
      <header className="sticky top-0 z-30 border-b border-line bg-ink/85 backdrop-blur">
        <div className="mx-auto flex max-w-[1500px] items-center gap-3 px-4 py-3">
          <button className="flex items-center gap-2" onClick={home} title="Home">
            <img src="./favicon.svg" alt="" className="h-7 w-7" />
            <span className="font-display text-xl tracking-wide">REELSMITH</span>
          </button>
          <span className="hidden rounded-full border border-line px-2.5 py-1 text-xs text-muted sm:inline">
            🔒 100% in your browser · nothing is uploaded
          </span>
          <div className="ml-auto flex items-center gap-2">
            <a className="btn-ghost hidden sm:inline-flex" href={REPO_URL} target="_blank" rel="noreferrer">
              ★ GitHub
            </a>
            <button className={isPro ? 'btn-ghost' : 'btn-primary'} onClick={() => setProOpen(true)}>
              {isPro ? '✦ Pro active' : '✦ Go Pro · $5'}
            </button>
          </div>
        </div>
      </header>

      {legal && <Legal anchor={legal} onBack={closeLegal} />}
      {/* Kept mounted under the legal page so an open project isn't lost. */}
      <div className={legal ? 'hidden' : 'contents'}>
        {file ? (
          <Workspace file={file} isPro={isPro} onUpgrade={() => setProOpen(true)} onClose={() => setFile(null)} />
        ) : (
          <Landing onFile={setFile} onUpgrade={() => setProOpen(true)} />
        )}
      </div>

      {proOpen && <ProModal isPro={isPro} onChange={setPro} onClose={() => setProOpen(false)} />}
    </div>
  );
}
