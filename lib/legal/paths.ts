/**
 * Where people read the legal documents - the one place their addresses are spelled.
 *
 * Since 2026-12-01 every legal link this app shows opens the Legal centre on the marketing site,
 * www.dailyminty.com/legal (minty-www), never a page of this app (the user: "all links should be
 * in dailyminty.com. remove the my.dailyminty links", with no redirects). That covers the sign-up
 * tick box and the Terms gate panel. The Legal centre shows this app's text (it reads
 * `/api/legal/<kind>/current`), so the words are the same ones the panel records against.
 *
 * This app shows no legal pages at all, and only the latest version is ever shown (2026-12-01):
 * no `/terms`, `/privacy`, `/cookies` and no `/<kind>/<version>` pages, no redirects. Old versions
 * stay as files and in the JSON route, because a consent row names a version and its
 * fingerprint.
 */

import type { DocumentKind } from "@minty/shared/legal";

/** The marketing site's Legal centre. */
export const LEGAL_CENTRE = "https://www.dailyminty.com/legal";

export const LEGAL_PATHS = {
  /** The Terms and Conditions, in the Legal centre. */
  terms: `${LEGAL_CENTRE}/terms`,
  /** The Privacy Policy, in the Legal centre. */
  privacy: `${LEGAL_CENTRE}/privacy`,
  /** The Cookie Policy, in the Legal centre - read only, never agreed to. */
  cookies: `${LEGAL_CENTRE}/cookies`,
  /** The document as JSON - `app/api/legal/[kind]/[version]`, this app's own route handler. */
  api: (kind: DocumentKind, version = "current") => `/api/legal/${kind}/${version}`,
} as const;

/**
 * The Legal centre page of a document, or null while www does not publish it. The Beta Transition
 * Terms are not on www until the owner says to publish them (minty-www's `enabled` flag), so they
 * alone still open this app's viewer (the user, 2026-12-09).
 */
export function legalCentreUrl(kind: DocumentKind): string | null {
  switch (kind) {
    case "terms":
      return LEGAL_PATHS.terms;
    case "privacy":
      return LEGAL_PATHS.privacy;
    case "cookies":
      return LEGAL_PATHS.cookies;
    default:
      return null;
  }
}
