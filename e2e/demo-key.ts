import { createHash } from 'node:crypto';

/**
 * A demo key for the browser tests' own build only (see playwright.config.ts). The live site is
 * built with its own private key's hash, so this public one unlocks nothing there.
 */
export const TEST_DEMO_KEY = 'RS-DEMO-E2E-TEST-ONLY';
export const TEST_DEMO_KEY_SHA256 = createHash('sha256').update(TEST_DEMO_KEY).digest('hex');
