"use client";

/**
 * Layout B (owner, 2026-12-03): "Please review before continuing" with a View per document, then the
 * three boxes - Accept all, Terms and Privacy (required), Marketing communications (optional). The
 * acceptance page and the sign-up popup both draw it; the caller owns the ticks and what View opens
 * (`LegalViewer`, full screen over the page - never a new tab). Words and rules: `consent.ts`.
 */

import { Tick } from "@/components/ui/Tick";
import type { DocumentKind } from "@/lib/legal/document";

import {
  CONSENT_COPY,
  DOCUMENT_NAMES,
  allTicked,
  consentSentences,
  toggleAll,
  type Ticks,
} from "./consent";

function Box({
  title,
  mark,
  text,
  checked,
  onChange,
}: {
  title: string;
  mark?: string;
  text: string;
  checked: boolean;
  onChange: () => void;
}) {
  // minty-web's own tick box (`Tick`: the Minty Action fill, a white tick), inside the label, so the
  // title and the sentence name it.
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border-default bg-white p-3.5">
      <span className="mt-0.5 inline-flex">
        <Tick checked={checked} disabled={false} onChange={onChange} />
      </span>
      <span className="min-w-0">
        <span className="block text-[14px] font-semibold text-text-primary">
          {title}
          {mark ? <span className="font-normal text-text-secondary"> {mark}</span> : null}
        </span>
        <span className="mt-1 block text-[13px] leading-normal text-text-secondary">{text}</span>
      </span>
    </label>
  );
}

export function ConsentBoxes({
  documents,
  beta,
  ticks,
  onTicks,
  onView,
}: {
  /** The documents to review, in page order. */
  documents: DocumentKind[];
  /** A beta account: the sentences name the Beta Transition Terms too. */
  beta: boolean;
  ticks: Ticks;
  onTicks: (next: Ticks) => void;
  onView: (kind: DocumentKind) => void;
}) {
  const sentences = consentSentences(beta);
  return (
    <div className="flex flex-col gap-4">
      <section
        aria-label={CONSENT_COPY.reviewCaption}
        className="rounded-xl bg-surface-sunk px-3.5 py-2"
      >
        <p className="pt-1 text-[12.5px] font-semibold text-text-secondary">
          {CONSENT_COPY.reviewCaption}
        </p>
        <ul>
          {documents.map((kind) => (
            <li key={kind} className="flex min-h-11 items-center justify-between gap-3">
              <span className="min-w-0 text-[14px] font-semibold text-text-primary">
                {DOCUMENT_NAMES[kind]}
              </span>
              <button
                type="button"
                onClick={() => onView(kind)}
                aria-label={`${CONSENT_COPY.view} ${DOCUMENT_NAMES[kind]}`}
                className="-mr-2 inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg px-2 text-[13px] font-semibold text-text-link hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-border-focus"
              >
                {CONSENT_COPY.view}
              </button>
            </li>
          ))}
        </ul>
      </section>
      <div className="flex flex-col gap-2.5">
        <Box
          title={CONSENT_COPY.acceptAll}
          text={sentences.acceptAll}
          checked={allTicked(ticks)}
          onChange={() => onTicks(toggleAll(ticks))}
        />
        <Box
          title={CONSENT_COPY.required}
          mark={CONSENT_COPY.requiredMark}
          text={sentences.required}
          checked={ticks.required}
          onChange={() => onTicks({ ...ticks, required: !ticks.required })}
        />
        <Box
          title={CONSENT_COPY.marketing}
          mark={CONSENT_COPY.optionalMark}
          text={CONSENT_COPY.marketingText}
          checked={ticks.marketing}
          onChange={() => onTicks({ ...ticks, marketing: !ticks.marketing })}
        />
      </div>
    </div>
  );
}
