"use client";

/**
 * The three boxes - Agree All ("All": the user, 2026-12-11), then Terms and Privacy (required) and Marketing communications
 * (optional) indented under it - as the owner's brief draws them (2026-12-03, replacing layout B's
 * separate review list) with the user's markup of 2026-12-08 (Agree has no sentence; "(required)"
 * is written out, not a red *; the two boxes Agree ticks sit indented under it): the document names
 * inside the Terms and Privacy sentence are the links. The Terms and the Privacy Policy open the
 * Legal centre on www.dailyminty.com in a new tab (the user, 2026-12-09: this app has no T&C page
 * of its own); the Beta Transition Terms, not on www yet, open in the caller's `LegalViewer`
 * (`onView`). Clicking a name never ticks the box. Each description (and so its links) is closed until the
 * chevron at the box's right is clicked (the user, 2026-12-08) - a button beside the label, so it
 * never ticks the box. The acceptance page and the sign-up popup both draw it; the caller owns the
 * ticks. Words and rules: `consent.ts`.
 */

import { useId, useState, type ReactNode } from "react";

import { Icon } from "@/components/ui/Icon";
import { Tick } from "@/components/ui/Tick";
import type { DocumentKind } from "@minty/shared/legal";
import { legalCentreUrl } from "@/lib/legal/paths";

import {
  CONSENT_COPY,
  DOCUMENT_NAMES,
  allTicked,
  requiredSentence,
  toggleAll,
  type Ticks,
} from "./consent";

function Box({
  title,
  mark,
  required = false,
  text,
  bordered = true,
  checked,
  onChange,
}: {
  title: string;
  /** "(required)" or "(optional)", after the title in the sentence's grey. */
  mark?: string;
  /** A mandatory box: `aria-required` on the tick box (its mark says "(required)"). */
  required?: boolean;
  /** The sentence under the title, closed until the chevron opens it; Agree has none. */
  text?: ReactNode;
  /** Agree All keeps its border; the two boxes under it have none (the user, 2026-12-11). */
  bordered?: boolean;
  checked: boolean;
  onChange: () => void;
}) {
  const [open, setOpen] = useState(false);
  const textId = useId();
  // minty-web's own tick box (`Tick`: the Minty Action fill, a white tick), inside the label, so the
  // title and the sentence name it. The chevron sits outside the label, over its top right corner
  // beside the title: opening never ticks, and an open sentence keeps the box's full width.
  return (
    <div
      className={`relative rounded-xl bg-surface-card ${bordered ? "border border-border-default" : ""}`}
    >
      <label className="flex cursor-pointer items-start gap-3 p-3.5">
        <span className="mt-0.5 inline-flex">
          <Tick checked={checked} disabled={false} required={required} onChange={onChange} />
        </span>
        <span className="min-w-0 flex-1">
          <span
            className={`block text-[14px] font-semibold text-text-primary ${text ? "pr-8" : ""}`}
          >
            {title}
            {mark ? <span className="font-normal text-text-secondary"> {mark}</span> : null}
          </span>
          {text && open ? (
            <span id={textId} className="mt-1 block text-[13px] leading-normal text-text-secondary">
              {text}
            </span>
          ) : null}
        </span>
      </label>
      {text ? (
        <button
          type="button"
          aria-label={`${title} details`}
          aria-expanded={open}
          aria-controls={open ? textId : undefined}
          onClick={() => setOpen((o) => !o)}
          className="absolute top-1 right-1 inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-lg text-text-muted hover:bg-surface-sunk focus-visible:outline focus-visible:outline-2 focus-visible:outline-border-focus"
        >
          <Icon name={open ? "chevron-up" : "chevron-down"} size={20} />
        </button>
      ) : null}
    </div>
  );
}

const LINK =
  "cursor-pointer text-left font-semibold text-text-link underline underline-offset-2 hover:no-underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-border-focus";

/**
 * The sentence with each named document as a link to it: the Legal centre on www in a new tab
 * (the user, 2026-12-09 - this app has no T&C page of its own), or - for a document www does not
 * publish yet (the Beta Transition Terms) - a button that opens it in this app's viewer.
 */
function withLinks(
  sentence: string,
  documents: DocumentKind[],
  onView?: (kind: DocumentKind) => void,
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
    const href = legalCentreUrl(kind);
    if (href) {
      return (
        <a
          key={i}
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          // A link inside the box's label: follow it, never tick the box (a label does not
          // activate its tick for a click on a link inside it; this keeps any handler above out).
          onClick={(e) => e.stopPropagation()}
          className={LINK}
        >
          {part}
          <span className="sr-only">{CONSENT_COPY.newTab}</span>
        </a>
      );
    }
    if (!onView) {
      throw new Error(`ConsentBoxes: ${kind} has no Legal centre page and no viewer was given`);
    }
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
        className={LINK}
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
  /** A beta account: the sentence names the Beta Transition Terms too. */
  beta: boolean;
  ticks: Ticks;
  onTicks: (next: Ticks) => void;
  /** Opens a document www does not publish yet (the Beta Transition Terms) in this app's viewer. */
  onView?: (kind: DocumentKind) => void;
}) {
  return (
    <div className="flex flex-col gap-2.5">
      <Box
        title={CONSENT_COPY.agree}
        checked={allTicked(ticks)}
        onChange={() => onTicks(toggleAll(ticks))}
      />
      {/* The two boxes Agree ticks, indented under it: their tick boxes line up under "Agree"
          (the tick's 20 px + the 12 px gap). */}
      <div className="flex flex-col gap-2.5 pl-8">
        <Box
          title={CONSENT_COPY.required}
          mark={CONSENT_COPY.requiredMark}
          required
          bordered={false}
          text={withLinks(requiredSentence(beta), documents, onView)}
          checked={ticks.required}
          onChange={() => onTicks({ ...ticks, required: !ticks.required })}
        />
        <Box
          title={CONSENT_COPY.marketing}
          mark={CONSENT_COPY.optionalMark}
          bordered={false}
          text={CONSENT_COPY.marketingText}
          checked={ticks.marketing}
          onChange={() => onTicks({ ...ticks, marketing: !ticks.marketing })}
        />
      </div>
    </div>
  );
}
