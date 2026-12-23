/**
 * Pro plan licensing via Lemon Squeezy's public License API — no backend required.
 *
 * Honest note: Reelsmith is open source, so a determined person can bypass this check.
 * That's fine. Pro is priced so that supporting the project is easier than hacking it.
 */
const KEY = 'reelsmith.license';
const API = 'https://api.lemonsqueezy.com/v1/licenses';

const STORE_ID: string = (import.meta.env.VITE_LS_STORE_ID ?? '').trim();
// Optional: only keys for these products unlock Pro, so other things you sell don't.
const PRODUCT_IDS: string[] = (import.meta.env.VITE_LS_PRODUCT_IDS ?? '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

type Stored = { key: string; instanceId: string; checkedAt: number };
type Meta = { store_id?: number; product_id?: number };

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
  const data = await res.json().catch(() => ({}));
  return { ...data, status: res.status };
}

/** Rate limits and server errors say nothing about the key: try again another time. */
const inconclusive = (status: number) => status === 429 || status >= 500;

const ours = (meta: Meta | undefined) =>
  (!STORE_ID || String(meta?.store_id) === STORE_ID) && (!PRODUCT_IDS.length || PRODUCT_IDS.includes(String(meta?.product_id)));

export async function activate(key: string): Promise<void> {
  const licenseKey = key.trim();
  const r = await call('activate', { license_key: licenseKey, instance_name: 'Reelsmith web app' });
  if (!r.activated) {
    if (inconclusive(r.status)) throw new Error('The license server is busy. Please try again in a minute.');
    throw new Error(r.error || 'This license key is not valid.');
  }
  if (!ours(r.meta)) {
    // Give the activation back, so a key for another product doesn't lose a slot.
    void call('deactivate', { license_key: licenseKey, instance_id: r.instance.id }).catch(() => undefined);
    throw new Error('This license key belongs to a different product.');
  }
  write({ key: licenseKey, instanceId: r.instance.id, checkedAt: Date.now() });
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
    if (inconclusive(r.status)) return true;
    // An ended subscription comes back as not valid, which turns Pro off.
    if (!r.valid || !ours(r.meta)) {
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
