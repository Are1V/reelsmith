import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { matchesDemoKey } from './pro';

const KEY = 'RS-DEMO-7K3PQ-XM9TA-2WHFN-C8RVE';
const hash = (s: string) => createHash('sha256').update(s).digest('hex');

describe('demo key', () => {
  it('matches the key whose SHA-256 is configured', async () => {
    expect(await matchesDemoKey(KEY, hash(KEY))).toBe(true);
  });

  it('ignores case and surrounding spaces, for typing on a phone', async () => {
    expect(await matchesDemoKey(`  ${KEY.toLowerCase()}\n`, hash(KEY))).toBe(true);
  });

  it('rejects any other key', async () => {
    expect(await matchesDemoKey('RS-DEMO-7K3PQ-XM9TA-2WHFN-C8RVF', hash(KEY))).toBe(false);
    expect(await matchesDemoKey('', hash(''))).toBe(false); // too short to be a key at all
  });

  it('does nothing without a well-formed hash', async () => {
    expect(await matchesDemoKey(KEY, '')).toBe(false);
    expect(await matchesDemoKey(KEY, 'not-a-hash')).toBe(false);
    expect(await matchesDemoKey(KEY, hash(KEY).toUpperCase())).toBe(false); // settings are stored lower-case
  });
});
