"use client";

/**
 * The acceptance page (the T&C rework, slice 3, 2026-12-03; the owner's brief: the document names in the sentence are the links): a full page of
 * its own - no menu, nothing behind it - shown by `TermsGate` whenever the person owes a live
 * document. A beta account (loaded from the live system) owes the Beta Transition Terms, the Terms
 * and the Privacy Policy, and reads "Minty is moving from beta to the full service"; anyone else
 * owing a newer Terms or Privacy Policy reads "We've updated our terms". The owner's words: "T&C
 * application development instruction" §3.3.
 *
 * - A document's name opens the Legal centre on www in a new tab (the user, 2026-12-09); the Beta
 *   Transition Terms, not on www yet, open full screen here (`LegalViewer`); closing keeps the ticks.
 * - The cat holding the Terms sits above the heading (the user, 2026-12-08).
 * - Accept and continue stays disabled until Terms and Privacy is ticked (directly or by Agree);
 *   no hint line under it (the user, 2026-12-08). It records every owed document and the marketing choice
 *   together (`acceptDocuments`) - access comes only after that save succeeds; a failure says so
 *   and lets them try again (§3.8). A document that changed meanwhile is read again.
 * - Cancel ("Not now" until the user's word, 2026-12-08) signs out; nothing is deleted (§3.5).
 * - The deadline line shows only when accounts-api names a deadline.
 */

import { useId, useState } from "react";

import { ApiError } from "@/lib/apiClient";
import type { DocumentKind, LegalDocumentBody } from "@minty/shared/legal";
import { logOut } from "@/lib/logout";
import { acceptDocuments, type OwedTerms } from "@/lib/terms";

import { type Ticks } from "./consent";
import { ConsentBoxes } from "./ConsentBoxes";
import { LegalViewer } from "./LegalViewer";
import { TermsPicture } from "./TermsPicture";

export const ACCEPTANCE_COPY = {
  betaTitle: "Minty is moving from beta to the full service",
  betaLead:
    "Before you can continue into Minty, please review and accept the terms that will apply to your existing account and data.",
  updateTitle: "We've updated our terms",
  updateLead: "Before you continue into Minty, please review and accept the updated terms.",
  accept: "Accept and continue",
  accepting: "Saving…",
  cancel: "Cancel",
  failed: "We couldn't save your answer just now. Please try again.",
  deadline: (date: string) =>
    `Please complete your transition by ${date}. If you don't accept the required terms by this date, your account will not transition to the full Minty service and your existing data may subsequently be permanently deleted and may not be recoverable.`,
} as const;

const PRIMARY =
  "inline-flex min-h-12 w-full items-center justify-center rounded-lg bg-action-primary px-5 text-[15px] font-semibold text-action-on-primary transition-colors hover:bg-action-primary-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-focus disabled:cursor-not-allowed disabled:bg-action-disabled disabled:text-text-disabled";
const GHOST =
  "inline-flex min-h-12 w-full items-center justify-center rounded-lg border border-border-default bg-surface-card px-5 text-[15px] font-semibold text-text-primary transition-colors hover:bg-surface-sunk focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-focus";

export type AcceptancePageProps = {
  owed: OwedTerms;
  /** The text of every owed document, already checked against accounts-api's fingerprints. */
  documents: Partial<Record<DocumentKind, LegalDocumentBody>>;
  /** Recorded: the gate lifts and the person stays on the page they are on. */
  onAccepted: () => void;
  /** 409 - a document changed while this sat open: read them again and ask again. */
  onChanged: () => void;
  /** What agreeing does. Default: record it. */
  agree?: typeof acceptDocuments;
};

export function AcceptancePage({
  owed,
  documents,
  onAccepted,
  onChanged,
  agree = acceptDocuments,
}: AcceptancePageProps) {
  const titleId = useId();
  // Nothing starts ticked, whatever the person chose before (the user, 2026-12-11).
  const [ticks, setTicks] = useState<Ticks>({ required: false, marketing: false });
  const [viewing, setViewing] = useState<DocumentKind | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const kinds = owed.documents.map((d) => d.kind);
  const beta = owed.is_beta;
  const viewed = viewing ? documents[viewing] : undefined;

  const accept = async () => {
    if (!ticks.required || saving) return;
    setSaving(true);
    setError("");
    try {
      await agree(
        owed.documents.map((d) => ({
          kind: d.kind,
          version: d.version,
          sha256: documents[d.kind]?.sha256 ?? "",
        })),
        ticks.marketing,
      );
      onAccepted();
    } catch (err) {
      setSaving(false);
      const body =
        err instanceof ApiError ? (err.body as { error?: unknown } | undefined) : undefined;
      if (err instanceof ApiError && err.status === 409 && body?.error === "version_changed") {
        onChanged();
        return;
      }
      console.error("[terms] the agreement could not be recorded", err);
      setError(ACCEPTANCE_COPY.failed);
    }
  };

  return (
    <main className="flex min-h-dvh justify-center bg-surface-canvas px-4 py-6 sm:py-16">
      <section
        aria-labelledby={titleId}
        className="flex h-fit w-full max-w-[560px] flex-col gap-5 rounded-2xl border border-border-subtle bg-surface-card p-6 sm:p-10"
      >
        <TermsPicture height={140} />
        <div className="flex flex-col gap-2">
          <h1 id={titleId} className="text-[20px] font-bold leading-tight text-text-primary">
            {beta ? ACCEPTANCE_COPY.betaTitle : ACCEPTANCE_COPY.updateTitle}
          </h1>
          <p className="text-[14px] leading-normal text-text-secondary">
            {beta ? ACCEPTANCE_COPY.betaLead : ACCEPTANCE_COPY.updateLead}
          </p>
        </div>
        <ConsentBoxes
          documents={kinds}
          beta={beta}
          ticks={ticks}
          onTicks={setTicks}
          onView={setViewing}
        />
        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            className={PRIMARY}
            disabled={!ticks.required || saving}
            onClick={() => void accept()}
          >
            {saving ? ACCEPTANCE_COPY.accepting : ACCEPTANCE_COPY.accept}
          </button>
          {error ? (
            <p role="alert" className="text-[13px] text-danger">
              {error}
            </p>
          ) : null}
          <button type="button" className={GHOST} disabled={saving} onClick={() => void logOut()}>
            {ACCEPTANCE_COPY.cancel}
          </button>
        </div>
        {beta && owed.deadline ? (
          <p className="text-[12.5px] leading-normal text-text-muted">
            {ACCEPTANCE_COPY.deadline(owed.deadline)}
          </p>
        ) : null}
      </section>
      {viewed ? <LegalViewer document={viewed} onClose={() => setViewing(null)} /> : null}
    </main>
  );
}
