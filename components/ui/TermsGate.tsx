"use client";

/**
 * The Terms gate over every page of this app - Flask's request gate (Minty
 * `blueprints/legal/routes/gate.py`) as this app draws it. While the person owes an acceptance,
 * `AcceptancePage` stands alone - the page behind is not drawn (2026-12-02: its calls are refused
 * until they agree); accepting draws it and they stay on the page they are on. Since the T&C rework
 * (slice 3, 2026-12-03) what is owed is a list - the Terms and the Privacy Policy, and the Beta
 * Transition Terms for a beta account - each read and fingerprint-checked below. Since 2026-09-29 Flask's `/entity` hands the browser here whether or not
 * Terms are owed (always, since phase 2), so this is where most people meet them.
 *
 * TWO READS, since the documents moved here (2026-10-12): Flask says WHICH version is owed and
 * what its fingerprint is (`lib/terms.ts`), then this app reads that version's text from its own
 * registry (`lib/legal/client.ts`). The two must agree - see the fail-open note below.
 *
 * - Asked once per token (`lib/terms.ts`), on every page but the open ones (`isOpenPath`: the
 *   landing, where the token arrives, the sign-in pages and the maintenance page) - again after a
 *   client-side move, because the landing stores the token and then moves on without a reload,
 *   and again whenever a call is refused for the Terms (403 `terms_acceptance_required`,
 *   `lib/termsRefused.ts`) - a new version went live while the page sat open.
 * - FAILS CLOSED (the T&C rework, 2026-12-02; it failed open before, as Flask's gate did): a
 *   check that errors - a VERSION OR FINGERPRINT MISMATCH included (accounts-api names a version
 *   this app does not hold, or holds under another hash: the two are deployed out of step, and
 *   nobody may be shown a document that would be misrecorded) - logs loudly and says "We can't
 *   check your terms just now" with Try again and Sign out; the page is not drawn. Every API
 *   refuses an owing person too, so this is no longer the only line.
 */

import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";

import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { AcceptancePage } from "@/components/ui/legal/AcceptancePage";
import { getAuth } from "@/lib/auth";
import { isOpenPath } from "@/lib/hubPaths";
import { fetchLegalDocument } from "@/lib/legal/client";
import type { DocumentKind, LegalDocumentBody } from "@/lib/legal/document";
import { logOut } from "@/lib/logout";
import { fetchTerms, termsSettled, type OwedTerms } from "@/lib/terms";
import { onTermsRefused } from "@/lib/termsRefused";

type Owed = { status: OwedTerms; documents: Partial<Record<DocumentKind, LegalDocumentBody>> };

/** What the gate says when it cannot tell whether the Terms are owed. */
export const TERMS_CHECK_COPY = {
  title: "We can't check your terms just now",
  text: "Try again in a moment. If it keeps happening, sign out and back in.",
  retry: "Try again",
  signOut: "Sign out",
} as const;

export function TermsGate({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? "";
  const [owed, setOwed] = useState<Owed | null>(null);
  const [failed, setFailed] = useState(false);
  // Bumped to read the Terms again - after a 409, when they changed under the reader; after Try
  // again; and when a call is refused for the Terms.
  const [reading, setReading] = useState(0);

  useEffect(() => onTermsRefused(() => setReading((n) => n + 1)), []);

  useEffect(() => {
    if (isOpenPath(pathname)) return;
    const token = getAuth()?.token ?? "";
    if (!token || termsSettled(token)) return;
    const controller = new AbortController();
    const signal = controller.signal;

    const ask = async (): Promise<Owed | null> => {
      const status = await fetchTerms(signal);
      if (!status.owed) return null;
      const read = await Promise.all(
        status.documents.map(async (owed) => {
          const document = await fetchLegalDocument(owed.kind, owed.version, signal);
          // The fingerprint accounts-api would record must be that of what we are about to show.
          if (owed.sha256 && owed.sha256 !== document.sha256) {
            throw new Error(
              `${owed.kind} ${owed.version}: accounts-api expects ${owed.sha256}, this app holds ${document.sha256}`,
            );
          }
          return [owed.kind, document] as const;
        }),
      );
      return { status, documents: Object.fromEntries(read) };
    };

    ask()
      .then((next) => {
        if (signal.aborted) return;
        setFailed(false);
        setOwed(next);
      })
      .catch((err: unknown) => {
        if (signal.aborted) return;
        console.error(
          "Terms check failed: the page is NOT drawn until it succeeds (the gate fails closed).",
          err,
        );
        setOwed(null);
        setFailed(true);
      });
    return () => controller.abort();
  }, [pathname, reading]);

  const open = isOpenPath(pathname);
  const blocking = owed !== null && !open;
  const unchecked = failed && !open;

  return (
    <>
      {blocking || unchecked ? null : children}
      {unchecked ? (
        <ConfirmDialog
          title={TERMS_CHECK_COPY.title}
          image="surprised"
          busy={false}
          confirmLabel={TERMS_CHECK_COPY.retry}
          backLabel={TERMS_CHECK_COPY.signOut}
          onConfirm={() => setReading((n) => n + 1)}
          onBack={() => void logOut()}
          // Escape and the backdrop do nothing: there is no page to go back to.
          onDismiss={() => {}}
        >
          <p>{TERMS_CHECK_COPY.text}</p>
        </ConfirmDialog>
      ) : null}
      {blocking ? (
        <AcceptancePage
          // New versions are a new reading: unticked again.
          key={owed.status.documents.map((d) => `${d.kind}/${d.version}`).join("|")}
          owed={owed.status}
          documents={owed.documents}
          onAccepted={() => setOwed(null)}
          onChanged={() => setReading((n) => n + 1)}
        />
      ) : null}
    </>
  );
}
