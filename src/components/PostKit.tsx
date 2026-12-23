import { Check, Copy, Megaphone } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { SHORTS_TITLE_MAX, type PlatformId, type PostKit } from '../lib/postKit';

type Props = { kit: PostKit; scope: 'clip' | 'video'; onCopy(platform: PlatformId, part: string): void };

/** Copy text, with a fallback for browsers or frames without the async clipboard. */
async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  }
}

function CopyButton({ text, label, onCopied }: { text: string; label: string; onCopied(): void }) {
  const [state, setState] = useState<'idle' | 'ok' | 'fail'>('idle');
  const timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <button
      className="btn-ghost h-7 !gap-1 !px-2 text-[11px]"
      aria-label={label}
      onClick={async () => {
        const ok = await copyText(text);
        setState(ok ? 'ok' : 'fail');
        if (ok) onCopied();
        clearTimeout(timer.current);
        timer.current = window.setTimeout(() => setState('idle'), 1600);
      }}
    >
      {state === 'ok' ? <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden /> : <Copy className="h-3.5 w-3.5" aria-hidden />}
      {state === 'ok' ? 'Copied' : state === 'fail' ? 'Select and copy' : 'Copy'}
    </button>
  );
}

function Field({ name, text, rows, limit, copyLabel, onCopied }: { name: string; text: string; rows: number; limit?: number; copyLabel: string; onCopied(): void }) {
  return (
    <div>
      <div className="mb-1 flex items-center justify-between">
        <span className="text-[11px] font-semibold text-muted">
          {name}
          {limit && (
            <span className={`ml-1.5 font-mono font-normal ${text.length > limit ? 'text-hot' : ''}`}>
              {text.length}/{limit}
            </span>
          )}
        </span>
        <CopyButton text={text} label={copyLabel} onCopied={onCopied} />
      </div>
      <textarea readOnly dir="auto" rows={rows} value={text} className="select w-full resize-none !py-1.5 text-xs leading-relaxed" aria-label={copyLabel.replace(/^Copy /, '')} />
    </div>
  );
}

/** Ready-to-paste title, caption and hashtags for each platform. */
export default function PostKitPanel({ kit, scope, onCopy }: Props) {
  const [tab, setTab] = useState<PlatformId>('tiktok');
  const post = kit.posts.find((p) => p.platform === tab) ?? kit.posts[0];
  const empty = !kit.hook && !kit.hashtags.length;

  return (
    <div className="card p-4" data-testid="post-kit">
      <div className="flex items-center justify-between gap-2">
        <span className="label flex items-center gap-2">
          <Megaphone className="h-4 w-4 text-muted" aria-hidden />
          Post kit
        </span>
        <span className="text-[11px] text-muted">Written on your device, from this {scope}</span>
      </div>

      {empty ? (
        <p className="mt-2 text-sm text-muted">Nothing is said in this {scope} yet, so there's nothing to write about.</p>
      ) : (
        <>
          <div className="segmented mt-3 grid grid-cols-3" role="tablist" aria-label="Platform">
            {kit.posts.map((p) => (
              <button
                key={p.platform}
                role="tab"
                aria-selected={p.platform === tab}
                onClick={() => setTab(p.platform)}
                className="seg"
              >
                {p.name}
              </button>
            ))}
          </div>

          <div className="mt-3 space-y-2.5" role="tabpanel" aria-label={`${post.name} post`}>
            {post.title !== undefined && (
              <Field name="Title" text={post.title} rows={2} limit={SHORTS_TITLE_MAX} copyLabel={`Copy ${post.name} title`} onCopied={() => onCopy(post.platform, 'title')} />
            )}
            <Field
              name={post.title !== undefined ? 'Description' : 'Caption'}
              text={post.caption}
              rows={post.platform === 'reels' ? 6 : 4}
              copyLabel={`Copy ${post.name} ${post.title !== undefined ? 'description' : 'caption'}`}
              onCopied={() => onCopy(post.platform, 'caption')}
            />
          </div>
        </>
      )}
    </div>
  );
}
