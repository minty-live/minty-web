"use client";

/**
 * The sign-up's terms popup (the T&C rework, slice 3, 2026-12-03; the owner chose a popup over boxes
 * on the page): the form asks for the name and email only, and Continue opens this over it. Layout
 * B: the Minty Terms and Conditions and the Minty Privacy Policy with View, then Accept all, Terms
 * and Privacy (required) and Marketing communications (optional). The agree button stays disabled
 * until Terms and Privacy is ticked. Back closes it and saves nothing - the account is created only
 * after agreeing. Xero and invitation sign-ups open the same popup.
 *
 * The documents are read first (accounts-api names the live versions, this app holds the text):
 * the boxes never appear for a document that cannot be shown (spec §3.8).
 */

import { useEffect, useId, useState } from "react";

import { ModalFrame } from "@/components/ui/ModalFrame";
import { ConsentBoxes } from "@/components/ui/legal/ConsentBoxes";
import { LegalViewer } from "@/components/ui/legal/LegalViewer";
import { CONSENT_COPY, type Ticks } from "@/components/ui/legal/consent";
import { PRIVACY, TERMS, type DocumentKind } from "@/lib/legal/document";

import { signUpDocuments, type SignUpDocuments } from "@/features/auth/api/signIn";
import { AUTH_ERROR, AUTH_GHOST, AUTH_PRIMARY } from "@/features/auth/components/AuthShell";

export const POPUP_COPY = {
  title: "Before we send your code",
  xeroTitle: "Before we create your account",
  lead: "Please review Minty's terms and tick to agree. Your account is created only after you agree.",
  agree: "Agree and send code",
  xeroAgree: "Agree and create account",
  back: "Back",
  loading: "Loading the terms…",
  unavailable: "We can't show the terms just now. Try again.",
  retry: "Try again",
} as const;

export type SignUpAgreement = { termsVersion: string; privacyVersion: string; marketing: boolean };

export function SignUpTermsPopup({
  xero,
  busy,
  onAgree,
  onBack,
}: {
  /** A Xero sign-up: no code is sent, the account is made straight away. */
  xero: boolean;
  busy: boolean;
  onAgree: (agreement: SignUpAgreement) => void;
  onBack: () => void;
}) {
  const titleId = useId();
  const hintId = useId();
  const [docs, setDocs] = useState<SignUpDocuments | null>(null);
  const [failed, setFailed] = useState(false);
  const [reading, setReading] = useState(0);
  const [ticks, setTicks] = useState<Ticks>({ required: false, marketing: false });
  const [viewing, setViewing] = useState<DocumentKind | null>(null);

  useEffect(() => {
    let live = true;
    signUpDocuments()
      .then((read) => {
        if (!live) return;
        setFailed(false);
        setDocs(read);
      })
      .catch((err) => {
        console.error("[sign-up] the terms could not be read; the boxes are not shown", err);
        if (live) setFailed(true);
      });
    return () => {
      live = false;
    };
  }, [reading]);

  const agree = () => {
    if (!docs || !ticks.required || busy) return;
    onAgree({
      termsVersion: docs[TERMS].version,
      privacyVersion: docs[PRIVACY].version,
      marketing: ticks.marketing,
    });
  };

  const viewed = viewing && docs ? docs[viewing as typeof TERMS | typeof PRIVACY] : undefined;

  return (
    <>
      <ModalFrame
        labelledBy={titleId}
        busy={busy}
        onDismiss={onBack}
        dismissLabel={POPUP_COPY.back}
        className="max-h-[calc(100dvh-2rem)] max-w-[480px] overflow-y-auto rounded-2xl bg-white p-6 shadow-[0px_20px_25px_-5px_rgba(0,0,0,0.25)]"
      >
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <h2 id={titleId} className="text-[16px] font-bold text-text-primary">
              {xero ? POPUP_COPY.xeroTitle : POPUP_COPY.title}
            </h2>
            <p className="text-[14px] leading-normal text-text-secondary">{POPUP_COPY.lead}</p>
          </div>
          {docs ? (
            <ConsentBoxes
              documents={[TERMS, PRIVACY]}
              beta={false}
              ticks={ticks}
              onTicks={setTicks}
              onView={setViewing}
            />
          ) : failed ? (
            <div className="flex flex-col gap-3">
              <p className={AUTH_ERROR} role="alert">
                {POPUP_COPY.unavailable}
              </p>
              <button type="button" className={AUTH_GHOST} onClick={() => setReading((n) => n + 1)}>
                {POPUP_COPY.retry}
              </button>
            </div>
          ) : (
            <p className="text-[14px] text-text-muted">{POPUP_COPY.loading}</p>
          )}
          <div className="flex flex-col gap-2">
            <button
              type="button"
              className={AUTH_PRIMARY}
              disabled={!docs || !ticks.required || busy}
              aria-describedby={ticks.required ? undefined : hintId}
              onClick={agree}
            >
              {xero ? POPUP_COPY.xeroAgree : POPUP_COPY.agree}
            </button>
            {ticks.required ? null : (
              <p id={hintId} className="text-[12.5px] text-text-muted">
                {CONSENT_COPY.hint}
              </p>
            )}
            <button type="button" className={AUTH_GHOST} disabled={busy} onClick={onBack}>
              {POPUP_COPY.back}
            </button>
          </div>
        </div>
      </ModalFrame>
      {viewed ? <LegalViewer document={viewed} onClose={() => setViewing(null)} /> : null}
    </>
  );
}
