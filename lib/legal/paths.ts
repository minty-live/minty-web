/**
 * Where the legal documents live IN THIS APP - the one place their addresses are spelled.
 *
 * They are this app's own pages since 2026-10-12, so every link to them is RELATIVE: opening the
 * Terms from the gate panel, from the sign-up tick box or from an "updated since you agreed"
 * notice stays on `my.dailyminty.com`, and never sends anyone to Flask (whose `/legal/terms` and
 * `/legal/privacy` are deleted). `GET /api/me/terms` no longer returns links for the same reason
 * - Flask cannot hand out a path to a page it does not serve.
 *
 * These paths must stay in `OPEN_PATHS` (lib/hubPaths.ts): someone held at the Terms gate, and
 * someone who has not signed up at all, both have to be able to read what they are agreeing to.
 */

import type { DocumentKind } from "@/lib/legal/document";

/**
 * Where the LIVE documents are read since 2026-12-01: the marketing site (www.dailyminty.com),
 * which shows this app's text (it reads `/api/legal/<kind>/current`). This app's own `/terms`,
 * `/privacy` and `/cookies` redirect there; the archived versions (`/terms/<version>`) and the
 * JSON route stay here, because a consent row names a version this app holds.
 *
 * Inside this app (the gate panel, sign-up) every link opens the VERSION being agreed to, here on
 * `my.dailyminty.com` (`termsVersion`, `privacyVersion`) - never these www addresses (the user,
 * 2026-12-01).
 */
export const PUBLIC_LEGAL_SITE = "https://www.dailyminty.com";

export const LEGAL_PATHS = {
  /** The live Terms and Conditions, on the marketing site. */
  terms: `${PUBLIC_LEGAL_SITE}/terms`,
  /** The live Privacy Policy, on the marketing site. */
  privacy: `${PUBLIC_LEGAL_SITE}/privacy`,
  /** The live Cookie Policy, on the marketing site - read only, never agreed to. */
  cookies: `${PUBLIC_LEGAL_SITE}/cookies`,
  /** One version of the Terms: the one a person is agreeing to (the panel and sign-up), or the
   *  one they agreed to before ("the version you agreed to is here"). */
  termsVersion: (version: string) => `/terms/${version}`,
  /** The Privacy Policy published with that version of the Terms (same name; the registry test
   *  holds every Terms version to a Privacy twin). */
  privacyVersion: (version: string) => `/privacy/${version}`,
  /** The document as JSON - `app/api/legal/[kind]/[version]`, this app's own route handler. */
  api: (kind: DocumentKind, version = "current") => `/api/legal/${kind}/${version}`,
} as const;
