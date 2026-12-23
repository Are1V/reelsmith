/// <reference types="vite/client" />
interface ImportMetaEnv {
  readonly VITE_REPO_URL?: string;
  readonly VITE_CONTACT_EMAIL?: string;
  readonly VITE_SITE_URL?: string;
  readonly VITE_ANDROID_APK_URL?: string;
  readonly VITE_PLAY_STORE_URL?: string;
  // Pro (Lemon Squeezy)
  readonly VITE_CHECKOUT_MONTHLY?: string;
  readonly VITE_CHECKOUT_YEARLY?: string;
  readonly VITE_CHECKOUT_LIFETIME?: string;
  /** Older name for the monthly checkout link. */
  readonly VITE_PRO_CHECKOUT_URL?: string;
  readonly VITE_PRICE_MONTHLY?: string;
  readonly VITE_PRICE_YEARLY?: string;
  readonly VITE_PRICE_LIFETIME?: string;
  readonly VITE_LS_STORE_ID?: string;
  readonly VITE_LS_PRODUCT_IDS?: string;
  /** SHA-256 of the demo key in capital letters: unlocks Pro for testing and app-store reviewers. */
  readonly VITE_DEMO_KEY_SHA256?: string;
  // Analytics (optional, cookieless)
  readonly VITE_PLAUSIBLE_DOMAIN?: string;
  readonly VITE_PLAUSIBLE_SRC?: string;
  readonly VITE_UMAMI_WEBSITE_ID?: string;
  readonly VITE_UMAMI_SRC?: string;
}
