/**
 * Whether a person still owes an acceptance of the Terms & Conditions, and recording that they
 * agreed - Flask's `GET /api/me/terms` and `POST /api/me/terms/accept` (Minty
 * `blueprints/legal/routes/hub.py`).
 *
 * THE SPLIT, since the documents moved here (2026-10-12): **Flask names the version, this app
 * supplies the text.** Flask still owns the record (`terms_consent`), the checks an agreement
 * passes (ticked; still the live version) and the fingerprint it stamps - it never takes a hash
 * from a client. What it no longer sends is the document itself: the wording and the public links
 * are this app's (`lib/legal/`), so the answer here carries only the version, its fingerprint and
 * whether this is a re-acceptance. The caller fetches the matching document from
 * `lib/legal/client.ts` and MUST refuse to show one whose `sha256` differs from the one below -
 * a document Flask would misrecord must never be put in front of anyone.
 *
 * Asked once per TOKEN: once the answer is "nothing owed", or the person has just agreed, this
 * token is not asked again. A token lives 30 minutes, so a Terms revamp reaches everyone within
 * one token of going live - Flask's own gate caches per session and version the same way.
 */

import { mintyFetch } from "@/lib/apiClient";
import { getAuth } from "@/lib/auth";
import { isDocumentKind, type DocumentKind } from "@/lib/legal/document";
import { onTermsRefused } from "@/lib/termsRefused";

export type TermsDocument = {
  /** Which document: the Terms, the Privacy Policy or the Beta Transition Terms. */
  kind: DocumentKind;
  version: string;
  /** As the registry spells it; null when the version has no recorded date. */
  effective_date: string | null;
  /** SHA-256 of the wording Flask will record. The document shown must match it. */
  sha256: string | null;
  show_draft_notice: boolean;
};

/**
 * What a person owes (the T&C rework, slice 3, 2026-12-03): every live document they have not
 * agreed to - the Terms and the Privacy Policy, and the Beta Transition Terms for a beta account (one
 * loaded from the live system) - in the order the acceptance page shows them.
 */
export type OwedTerms = {
  owed: true;
  documents: TermsDocument[];
  /** A beta account owing the Beta Transition Terms: the "moving from beta" page. */
  is_beta: boolean;
  /** "31 January 2027", or null - the deadline line is hidden then. */
  deadline: string | null;
  /** Their marketing choice so far: the box starts there (unticked when null). */
  marketing: boolean | null;
  /** They agreed to an older version: "We've updated our terms". */
  is_update: boolean;
  previous_version: string | null;
};

export type TermsStatus = { owed: false } | OwedTerms;

let settledFor: string | null = null;

// A call refused for the Terms (2026-12-02): this token is no longer known to owe nothing.
onTermsRefused(() => {
  settledFor = null;
});

const currentToken = () => getAuth()?.token ?? "";

/** Whether the person behind this token has nothing to agree to - already asked and answered. */
export function termsSettled(token: string): boolean {
  return token !== "" && settledFor === token;
}

function readStatus(body: unknown): TermsStatus {
  const answer = (body ?? {}) as { owed?: unknown; documents?: unknown };
  if (answer.owed === false) return { owed: false };
  const documents = Array.isArray(answer.documents)
    ? (answer.documents as Partial<TermsDocument>[])
    : [];
  if (
    answer.owed === true &&
    documents.length > 0 &&
    documents.every(
      (d) => typeof d.kind === "string" && isDocumentKind(d.kind) && typeof d.version === "string",
    )
  ) {
    const owed = answer as unknown as OwedTerms;
    return { ...owed, marketing: typeof owed.marketing === "boolean" ? owed.marketing : null };
  }
  // Never read an answer we cannot understand as "nothing owed": the gate is told it failed.
  throw new Error(`Unreadable Terms answer from Flask: ${JSON.stringify(body)?.slice(0, 200)}`);
}

/**
 * What this person owes, or `{owed: false}`. A 401 only rejects: the page's own reads send a
 * lapsed token back through Flask. Every failure rejects - the gate decides what that means.
 */
export async function fetchTerms(signal?: AbortSignal): Promise<TermsStatus> {
  const token = currentToken();
  const status = readStatus(
    await mintyFetch<unknown>("/api/me/terms", { onUnauthorized: "reject", signal }),
  );
  if (!status.owed) settledFor = token;
  return status;
}

/**
 * Agree to every owed document - the versions on screen - and give the marketing choice, in one
 * call: accounts-api records them all or nothing. Each names the fingerprint of the document that
 * was actually shown; accounts-api compares it to its own manifest and refuses a mismatch (409
 * `document_mismatch`): a canary against a stale bundle filing a consent row against wording
 * nobody read, never the hash it stores.
 *
 * Rejects with the API's `ApiError`: 400 when not ticked, 409 `version_changed` when a document
 * changed under the reader (re-read and ask again), 500 when it could not be recorded; a 401 goes
 * back through accounts-api for a fresh token, as any page's call does.
 */
export async function acceptDocuments(
  documents: { kind: DocumentKind; version: string; sha256: string }[],
  marketing: boolean,
): Promise<void> {
  const token = currentToken();
  await mintyFetch("/api/me/terms/accept", {
    method: "POST",
    json: {
      accepted: true,
      documents: Object.fromEntries(
        documents.map((d) => [d.kind, { version: d.version, sha256: d.sha256 }]),
      ),
      marketing,
    },
  });
  settledFor = token;
}

/** Test seam: forget every answer. */
export function _resetTermsForTests() {
  settledFor = null;
}
