"use client";

/**
 * The three boxes - Accept all, Terms and Privacy (required: a red *), Marketing communications (optional) -
 * as the owner's brief draws them (2026-12-03, replacing layout B's separate review list): the
 * document names inside the Terms and Privacy sentence are the links, each opening that document
 * (`onView` - the caller's `LegalViewer`, full screen over the page, never a new tab). Clicking a
 * name opens the document and never ticks the box. The acceptance page and the sign-up popup both
 * draw it; the caller owns the ticks. Words and rules: `consent.ts`.
 */

import type { ReactNode } from "react";

import { RequiredMark } from "@/components/ui/RequiredMark";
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
  required = false,
  text,
  checked,
  onChange,
}: {
  title: string;
  mark?: string;
  /** A mandatory box: the red `*` from the start (`RequiredMark`), "(required)" for screen readers
   *  and `aria-required` on the tick box, like every mandatory field. */
  required?: boolean;
  text: ReactNode;
  checked: boolean;
  onChange: () => void;
}) {
  // minty-web's own tick box (`Tick`: the Minty Action fill, a white tick), inside the label, so the
  // title and the sentence name it.
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border-default bg-surface-card p-3.5">
      <span className="mt-0.5 inline-flex">
        <Tick checked={checked} disabled={false} required={required} onChange={onChange} />
      </span>
      <span className="min-w-0">
        <span className="block text-[14px] font-semibold text-text-primary">
          {title}
          {required ? (
            <>
              <RequiredMark />
              <span className="sr-only"> {CONSENT_COPY.requiredMark}</span>
            </>
          ) : null}
          {mark ? <span className="font-normal text-text-secondary"> {mark}</span> : null}
        </span>
        <span className="mt-1 block text-[13px] leading-normal text-text-secondary">{text}</span>
      </span>
    </label>
  );
}

/** The sentence with each named document as a link to it (a button: it opens the viewer). */
function withLinks(
  sentence: string,
  documents: DocumentKind[],
  onView: (kind: DocumentKind) => void,
) {
  const byName = new Map(documents.map((kind) => [DOCUMENT_NAMES[kind], kind]));
  const names = [...byName.keys()].sort((a, b) => b.length - a.length);
  if (names.length === 0) return sentence;
  const pattern = new RegExp(
    `(${names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`,
  );
  return sentence.split(pattern).map((part, i) => {
    const kind = byName.get(part);
    if (!kind) return part;
    return (
      <button
        key={i}
        type="button"
        onClick={(e) => {
          // A link inside the box's label: open the document, never tick the box.
          e.preventDefault();
          e.stopPropagation();
          onView(kind);
        }}
        className="cursor-pointer font-semibold text-text-link underline underline-offset-2 hover:no-underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-border-focus"
      >
        {part}
      </button>
    );
  });
}

export function ConsentBoxes({
  documents,
  beta,
  ticks,
  onTicks,
  onView,
}: {
  /** The documents owed, in page order: their names in the Terms and Privacy sentence are links. */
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
      <div className="flex flex-col gap-2.5">
        <Box
          title={CONSENT_COPY.acceptAll}
          text={sentences.acceptAll}
          checked={allTicked(ticks)}
          onChange={() => onTicks(toggleAll(ticks))}
        />
        <Box
          title={CONSENT_COPY.required}
          required
          text={withLinks(sentences.required, documents, onView)}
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
