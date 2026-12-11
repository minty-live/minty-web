/**
 * The words and the tick-box rules shared by the acceptance page (`AcceptancePage`) and the sign-up
 * popup (`features/auth/components/SignUpTermsPopup`) - the T&C rework, slice 3 (2026-12-03).
 *
 * The sentences are the owner's, word for word ("T&C application development instruction", §2 and
 * §3.3). The brief's design (owner, 2026-12-03): three boxes - Agree, Terms and Privacy
 * (required) and Marketing communications (optional) - with the document names inside the Terms and
 * Privacy sentence as the links. The user's markup of 2026-12-08: "Accept all" reads "Agree" with no
 * sentence, the two boxes it ticks sit indented under it, "(required)" is written out instead of a
 * red *, and there is no "tick to continue" hint. Figma: Independent Minty, page "Redesign · Xero &
 * Accounting Setup", section "T&C UI · as built".
 */

import { BETA_TRANSITION, PRIVACY, TERMS, type DocumentKind } from "@minty/shared/legal";

/** Each document as the page names it. */
export const DOCUMENT_NAMES: Record<DocumentKind, string> = {
  [BETA_TRANSITION]: "Beta Transition Terms",
  [TERMS]: "Minty Terms and Conditions",
  [PRIVACY]: "Minty Privacy Policy",
  cookies: "Minty Cookie Policy",
};

/** The order the documents are listed in: Beta Transition first, as the owner's wording reads. */
export const DOCUMENT_ORDER: DocumentKind[] = [BETA_TRANSITION, TERMS, PRIVACY];

export const CONSENT_COPY = {
  /** "Agree All" (the user, 2026-12-11; was "Agree"). */
  agree: "Agree All",
  required: "Terms and Privacy",
  requiredMark: "(required)",
  marketing: "Marketing communications",
  optionalMark: "(optional)",
  /** Read after a document link's name: it opens the Legal centre in a new tab. */
  newTab: " (opens in a new tab)",
  marketingText:
    "I agree to Minty using my name and email address to send me news, product updates, tips and offers about Minty products and services by email. I can change my preference or opt out at any time, without charge.",
} as const;

/** The Terms and Privacy sentence: with the Beta Transition Terms for a beta account. */
export function requiredSentence(beta: boolean): string {
  return beta
    ? "I accept the Beta Transition Terms and Minty Terms and Conditions, and acknowledge that I have read the Minty Privacy Policy."
    : "I accept the Minty Terms and Conditions and acknowledge that I have read the Minty Privacy Policy.";
}

export type Ticks = { required: boolean; marketing: boolean };

/** Agree is ticked exactly when both boxes are. */
export const allTicked = (ticks: Ticks) => ticks.required && ticks.marketing;

/** Ticking Agree ticks both boxes; unticking it unticks both. */
export function toggleAll(ticks: Ticks): Ticks {
  const on = !allTicked(ticks);
  return { required: on, marketing: on };
}
