/**
 * Pro plan licensing via Lemon Squeezy's public License API — no backend required.
 *
 * Honest note: Reelsmith is open source, so a determined person can bypass this check.
 * That's fine. Pro is priced at $5 so that supporting the project is easier than hacking it.
 */
const KEY = 'reelsmith.license';
const API = 'https://api.lemonsqueezy.com/v1/licenses';

export const CHECKOUT_URL: string = import.meta.env.VITE_PRO_CHECKOUT_URL ?? '';
const STORE_ID: string = import.meta.env.VITE_LS_STORE_ID ?? '';

type Stored = { key: string; instanceId: string; checkedAt: number };

function read(): Stored | null {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? 'null');
  } catch {
    return null;
  }
}

function write(v: Stored | null) {
  try {
    if (v) localStorage.setItem(KEY, JSON.stringify(v));
    else localStorage.removeItem(KEY);
  } catch {
    /* storage unavailable (private mode) — Pro lasts for this session only */
  }
}

async function call(path: 'activate' | 'validate' | 'deactivate', body: Record<string, string>) {
  const res = await fetch(`${API}/${path}`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(body),
  });
  return res.json();
}

const fromOurStore = (meta: { store_id?: number } | undefined) => !STORE_ID || String(meta?.store_id) === STORE_ID;

export async function activate(key: string): Promise<void> {
  const r = await call('activate', { license_key: key.trim(), instance_name: `reelsmith-${navigator.userAgent.slice(0, 40)}` });
  if (!r.activated) throw new Error(r.error || 'This license key is not valid.');
  if (!fromOurStore(r.meta)) throw new Error('This license key belongs to a different product.');
  write({ key: key.trim(), instanceId: r.instance.id, checkedAt: Date.now() });
}

/** Instant answer from storage; re-validates online at most once a week and keeps Pro if offline. */
export function hasStoredLicense(): boolean {
  return !!read();
}

export async function revalidate(): Promise<boolean> {
  const s = read();
  if (!s) return false;
  if (Date.now() - s.checkedAt < 7 * 86400_000) return true;
  try {
    const r = await call('validate', { license_key: s.key, instance_id: s.instanceId });
    if (!r.valid || !fromOurStore(r.meta)) {
      write(null);
      return false;
    }
    write({ ...s, checkedAt: Date.now() });
  } catch {
    /* offline — keep Pro */
  }
  return true;
}

export function deactivate() {
  const s = read();
  if (s) void call('deactivate', { license_key: s.key, instance_id: s.instanceId }).catch(() => undefined);
  write(null);
}
