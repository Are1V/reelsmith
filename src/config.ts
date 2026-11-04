// Site settings. Set them as repository variables (see README) or in a local .env file.

/** Your GitHub repository, linked from the header and the legal pages. */
export const REPO_URL = import.meta.env.VITE_REPO_URL || 'https://github.com/YOUR-USERNAME/reelsmith';

/** Where people can reach you about privacy, licenses and refunds. Falls back to GitHub issues. */
export const CONTACT = import.meta.env.VITE_CONTACT_EMAIL ? `mailto:${import.meta.env.VITE_CONTACT_EMAIL}` : `${REPO_URL}/issues`;
export const CONTACT_LABEL = import.meta.env.VITE_CONTACT_EMAIL || 'GitHub issues';
