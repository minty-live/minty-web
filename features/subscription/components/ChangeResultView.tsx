"use client";

/**
 * Where a confirmed change lands (Figma 05·C, "After Confirm — the result screens"). Two
 * layouts of one `ChangeResult` (`lib/changeResult.ts`):
 *
 * - `ChangeResultRow` - the list with this company's row open: "Congratulations!" (or
 *   "Subscription updated", or 07-M's "Subscription Transfer Completed" with its sentences), a
 *   line per module, the line of money, Back to Manage Subscriptions, Minty celebrating, and
 *   the row's footer sentences (05·C-1/-5/-6, the RU/RV/RW frames).
 * - `ChangeResultPage` - the whole page for a cancellation: the banner retitled by the screen,
 *   one card with the ⋮, the headline, the company, three paragraphs, the button and Minty with
 *   a heart (05·C-2/-3).
 *
 * The button is the one way out: the hook drops the result, closes the row and reloads the list.
 */

import Image from "next/image";
import { useEffect, useRef } from "react";

import type { MenuItem } from "@/features/subscription/lib/portalRows";
import type { PortalEntity } from "@/features/subscription/api/payerPortal";
import {
  BACK_TO_LIST,
  type ChangeResult,
  type ResultPart,
} from "@/features/subscription/lib/changeResult";
import type { PlanTone } from "@/features/subscription/lib/subscriptionSummary";

import { RowFooter } from "@/features/subscription/components/RowFooter";
import { RowMenu } from "@/features/subscription/components/RowMenu";

/** The module names' colours, as the summary panel paints them. */
export const PLAN_TONE: Record<PlanTone, string> = {
  petty: "text-module-pettycash-ink",
  payment: "text-module-payment-ink",
  bundle: "text-text-primary",
  none: "text-text-primary",
};

function BackButton({ label = BACK_TO_LIST, onBack }: { label?: string; onBack: () => void }) {
  return (
    <button
      type="button"
      onClick={onBack}
      className="h-[56px] w-[368px] max-w-full rounded-[24px] bg-brand-primary text-lg font-semibold text-action-on-primary hover:opacity-90"
    >
      {label}
    </button>
  );
}

function Part({ part }: { part: ResultPart }) {
  if (part.style === "plain") return <>{part.text}</>;
  if (part.style === "strong")
    return <strong className="font-semibold text-text-primary">{part.text}</strong>;
  if (part.style === "company") return <span className="text-text-link">{part.text}</span>;
  return <span className={PLAN_TONE[part.style]}>{part.text}</span>;
}

export function ChangeResultRow({
  entity,
  result,
  menu,
  onMenu,
  onBack,
  backLabel,
}: {
  entity: Pick<PortalEntity, "entity_id" | "entity_name">;
  result: ChangeResult;
  menu: MenuItem[];
  onMenu: (item: MenuItem) => void;
  onBack: () => void;
  /** Overrides the button's words; the default is "Back to Manage Subscriptions". */
  backLabel?: string;
}) {
  const celebrate = result.kind === "celebrate" || result.kind === "transferred";
  // The news is what the person is waiting for: bring it into view where it lands, rather than
  // leave it wherever the list's own re-read left the scroll (the user, 2026-09-29: "i have to
  // scroll down to find it"). Once per landing - the row mounts again only when the list does.
  const ref = useRef<HTMLLIElement>(null);
  useEffect(() => {
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    ref.current?.scrollIntoView?.({ block: "start", behavior: reduce ? "auto" : "smooth" });
  }, []);
  return (
    <li
      ref={ref}
      data-entity={entity.entity_id}
      data-result={result.kind}
      className="scroll-mt-[var(--list-sticky-top)] flex flex-col gap-6 rounded-xl bg-surface-card px-4 pb-6 pt-6 shadow-[0px_2px_8px_0px_rgba(0,0,0,0.1)] sm:gap-8 sm:px-8 sm:pb-8 sm:pt-10"
    >
      <div className="flex items-center justify-between gap-4">
        <h3 className="min-w-0 truncate text-xl font-bold text-text-primary sm:text-[25px]">
          {entity.entity_name}
        </h3>
        <RowMenu entityName={entity.entity_name} items={menu} onSelect={onMenu} />
      </div>

      <div className="grid grid-cols-1 items-center gap-8 md:grid-cols-[minmax(0,1fr)_auto] md:px-12">
        <div className="flex flex-col gap-8">
          <h4
            className={`text-[28px] font-bold leading-tight sm:text-[36px] ${celebrate ? "text-text-link" : "text-text-primary"}`}
          >
            {result.headline.text}
          </h4>
          <div className="flex flex-col gap-1 text-lg text-text-primary">
            {result.paragraphs.map((parts, i) => (
              <p key={i} className="text-base leading-relaxed text-text-secondary">
                {parts.map((part, j) => (
                  <Part key={j} part={part} />
                ))}
              </p>
            ))}
            {result.lines.map((line) => (
              <p key={line.module.code} data-line={line.module.code}>
                <span className={`font-bold ${PLAN_TONE[line.module.tone]}`}>
                  {line.module.name}
                </span>
                {line.text.slice(line.module.name.length)}
              </p>
            ))}
            {result.money && (
              <p className="mt-4 font-semibold text-text-primary" data-money>
                {result.money}
              </p>
            )}
          </div>
          <BackButton label={backLabel} onBack={onBack} />
        </div>
        {/* FLIPPED to face the words. The art is drawn facing right, which on this layout
            turned the cat away from the message it is celebrating; mirroring is the whole
            fix and leaves the asset alone (nothing else uses this file). */}
        <Image
          src="/portal/minty-celebrating.png"
          alt=""
          width={300}
          height={360}
          unoptimized
          className="-scale-x-100 justify-self-center"
        />
      </div>

      <RowFooter
        entityName={entity.entity_name}
        createdOn={result.footer.createdOn}
        firstChargeOn={result.footer.firstChargeOn}
        renewalOn={result.footer.renewalOn}
        trial={result.footer.trial}
      />
    </li>
  );
}

/**
 * The page layout (05·C-2/-3) carries NO row footer, deliberately: it is a different frame with
 * its own prose, and its company name is already drawn in orange above. Do not add `RowFooter`
 * here without checking those frames - the second teal copy of the company's name would also
 * make this file's colour assertion ambiguous.
 */
export function ChangeResultPage({
  entity,
  result,
  menu,
  onMenu,
  onBack,
  backLabel,
}: {
  entity: Pick<PortalEntity, "entity_id" | "entity_name">;
  result: ChangeResult;
  menu: MenuItem[];
  onMenu: (item: MenuItem) => void;
  onBack: () => void;
  /** Overrides the button's words; the default is "Back to Manage Subscriptions". */
  backLabel?: string;
}) {
  return (
    <section
      aria-label={result.hero ?? result.headline.text}
      data-result={result.kind}
      data-entity={entity.entity_id}
      className="relative rounded-xl bg-surface-card px-5 pb-10 pt-14 shadow-[0px_2px_8px_0px_rgba(0,0,0,0.1)] sm:px-8 sm:pb-16"
    >
      <div className="absolute right-4 top-4 sm:right-8 sm:top-8">
        <RowMenu entityName={entity.entity_name} items={menu} onSelect={onMenu} />
      </div>
      <div className="grid grid-cols-1 items-center gap-8 md:grid-cols-[minmax(0,1fr)_auto] md:px-12">
        <div className="flex flex-col gap-6">
          <div className="flex flex-col gap-2">
            <h2 className="text-[28px] font-bold leading-tight text-text-primary sm:text-[36px]">
              {result.headline.module && (
                <span className={PLAN_TONE[result.headline.module.tone]}>
                  {result.headline.module.name}
                </span>
              )}
              {result.headline.text}
            </h2>
            <p className="text-xl text-text-primary">{result.company}</p>
          </div>
          <div className="flex max-w-[520px] flex-col gap-3 text-base leading-relaxed text-text-secondary">
            {result.paragraphs.map((parts, i) => (
              <p key={i}>
                {parts.map((part, j) => (
                  <Part key={j} part={part} />
                ))}
              </p>
            ))}
          </div>
          <BackButton label={backLabel} onBack={onBack} />
        </div>
        <Image
          src="/portal/minty-heart.png"
          alt=""
          width={313}
          height={404}
          unoptimized
          className="justify-self-center"
        />
      </div>
    </section>
  );
}
