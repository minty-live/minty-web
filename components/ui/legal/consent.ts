/**
 * The words and the tick-box rules shared by the acceptance page (`AcceptancePage`) and the sign-up
 * popup (`features/auth/components/SignUpTermsPopup`) - the T&C rework, slice 3 (2026-12-03).
 *
 * The sentences are the owner's, word for word ("T&C application development instruction", §2 and
 * §3.3). Layout B (owner, 2026-12-03): the documents to review, each with View, then three boxes:
 * Accept all, Terms and Privacy (required) and Marketing communications (optional). Figma:
 * Independent Minty, section "T&C rework - what will be built".
 */

import { BETA_TRANSITION, PRIVACY, TERMS, type DocumentKind } from "@/lib/legal/document";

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
  reviewCaption: "Please review before continuing",
  view: "View",
  acceptAll: "Accept all",
  required: "Terms and Privacy",
  requiredMark: "(required)",
  marketing: "Marketing communications",
  optionalMark: "(optional)",
  marketingText:
    "I agree to Minty using my name and email address to send me news, product updates, tips and offers about Minty products and services by email. I can change my preference or opt out at any time, without charge.",
  hint: "Tick Terms and Privacy to continue.",
} as const;

/** The two sentences that name the documents: with the Beta Transition Terms for a beta account. */
export function consentSentences(beta: boolean): { acceptAll: string; required: string } {
  const terms = beta
    ? "the Beta Transition Terms and Minty Terms and Conditions"
    : "the Minty Terms and Conditions";
  return {
    acceptAll: `I accept ${terms}, acknowledge that I have read the Minty Privacy Policy, and agree to receive marketing communications from Minty as described below.`,
    required: beta
      ? `I accept ${terms}, and acknowledge that I have read the Minty Privacy Policy.`
      : `I accept ${terms} and acknowledge that I have read the Minty Privacy Policy.`,
  };
}

export type Ticks = { required: boolean; marketing: boolean };

/** Accept all is ticked exactly when both boxes are. */
export const allTicked = (ticks: Ticks) => ticks.required && ticks.marketing;

/** Ticking Accept all ticks both boxes; unticking it unticks both. */
export function toggleAll(ticks: Ticks): Ticks {
  const on = !allTicked(ticks);
  return { required: on, marketing: on };
}
