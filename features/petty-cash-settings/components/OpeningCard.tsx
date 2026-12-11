"use client";

/**
 * The start date and opening balance (the user, 2026-12-11): onboarding's answers - the day the
 * entity's petty cash starts and the cash in the box that day - changed here until its first
 * report. The page draws this card only while the API sends `opening` (no report yet, a draft
 * included); once a report exists the API sends null and there is no card.
 *
 * Both fields are held until Save changes, then one `PUT /settings/opening`. The day is the shared
 * calendar (`@minty/shared/ui` DatePicker, onboarding's), never past Hong Kong's today; the amount
 * is the shared amount field (commas as typed, the currency's places) beside the currency's code.
 * Both are required: the red `*` from the start, each problem under its field after a refused Save,
 * with focus on the first. A cashier sees both, read-only.
 */

import { useEffect, useMemo, useRef, useState } from "react";

import { useAmountInput } from "@minty/shared/amountInput";
import { todayIso } from "@minty/shared/dates";
import { fingerprint } from "@minty/shared/drafts";
import { formatAmount, toAmountString } from "@minty/shared/money";
import { DatePicker, DraftRestore } from "@minty/shared/ui";

import { RequiredMark } from "@/components/ui/RequiredMark";
import { SETTINGS_PRIMARY } from "@/components/ui/settingsButtons";
import {
  SETTINGS_FIELD_ERROR,
  SETTINGS_INPUT_BAD,
  SETTINGS_INPUT_OK,
  SETTINGS_LABEL,
} from "@/components/ui/settingsFields";

import { PettyCashCard } from "@/features/petty-cash-settings/components/parts";
import {
  DRAFT_FORMS,
  useCardDraft,
  type CardDrafts,
} from "@/features/petty-cash-settings/lib/drafts";
import {
  openingBody,
  openingProblems,
  type Opening,
  type OpeningBody,
} from "@/features/petty-cash-settings/lib/settings";

export const OPENING_TITLE = "Start date and opening balance";
/** Under the day, for whoever can change it (the user, 2026-12-11). The card is drawn only before
 * the first report, so this says ahead what locks it. */
export const START_DATE_LOCKS =
  "The start date can't be changed once your first report is started.";

type OpeningDraft = { day: string; amount: string };

/** The saved values as the card holds them: the day, and the amount grouped in its places. */
function heldFrom(saved: Opening, decimals: number): OpeningDraft {
  return {
    day: saved.start_date ?? "",
    amount: saved.opening_balance === null ? "" : formatAmount(saved.opening_balance, decimals),
  };
}

/** The amount as one comparable string ("" for none), so "1,234.5" and "1234.50" are the same. */
function sameAmount(a: string, b: string, decimals: number): boolean {
  return (toAmountString(a, decimals) ?? "") === (toAmountString(b, decimals) ?? "");
}

export function OpeningCard({
  saved,
  canEdit,
  busy,
  onSave,
  onDirty,
  drafts,
}: {
  saved: Opening;
  canEdit: boolean;
  busy: boolean;
  /** Sends the card in one `PUT /settings/opening`; true when the API took it. */
  onSave: (body: OpeningBody) => Promise<boolean>;
  /** Unsaved changes, for the page's "Leave without saving?". */
  onDirty: (on: boolean) => void;
  /** The card's auto-saved draft (`lib/drafts.ts`). */
  drafts?: CardDrafts;
}) {
  const decimals = saved.decimal_places ?? 2;
  const [held, setHeld] = useState<OpeningDraft>(() => heldFrom(saved, decimals));
  // A save answers a new read: the card starts again from it.
  const [base, setBase] = useState(saved);
  if (base !== saved) {
    setBase(saved);
    setHeld(heldFrom(saved, decimals));
  }
  const [refused, setRefused] = useState(false);
  const dayRef = useRef<HTMLDivElement>(null);
  const amountRef = useRef<HTMLInputElement>(null);

  const start = heldFrom(saved, decimals);
  const changes =
    (held.day !== start.day ? 1 : 0) + (sameAmount(held.amount, start.amount, decimals) ? 0 : 1);
  useEffect(() => onDirty(changes > 0), [changes, onDirty]);
  // gone from the page (a report was started meanwhile): nothing of it holds the page any more
  useEffect(() => () => onDirty(false), [onDirty]);

  const savedMark = useMemo(() => fingerprint(saved), [saved]);
  const draft = useCardDraft<OpeningDraft>(drafts, {
    form: DRAFT_FORMS.opening,
    ready: canEdit,
    basedOn: savedMark,
    value: held,
    dirty: canEdit && changes > 0,
  });
  const restoreDraft = () => {
    const kept = draft.restore()?.value;
    if (!kept) return;
    setHeld({
      day: typeof kept.day === "string" ? kept.day : "",
      amount: typeof kept.amount === "string" ? kept.amount : "",
    });
  };

  const today = todayIso();
  // A day after today is said at once; an empty field only after a refused Save.
  const all = openingProblems(held.day, held.amount, today);
  const dayProblem = refused ? all.day : held.day > today ? all.day : undefined;
  const amountProblem = refused ? all.amount : undefined;

  const amountInput = useAmountInput({
    value: held.amount,
    onValue: (amount) => setHeld((h) => ({ ...h, amount })),
    decimals,
  });

  const save = async () => {
    if (!changes) return;
    if (all.day || all.amount) {
      setRefused(true);
      // focus the first field with a problem (the calendar's button, or the amount)
      if (all.day) dayRef.current?.querySelector("button")?.focus();
      else amountRef.current?.focus();
      return;
    }
    if (await onSave(openingBody(held.day, held.amount, decimals))) {
      setRefused(false);
      draft.clear();
    }
  };

  const code = saved.currency_code ?? "";
  return (
    <PettyCashCard title={OPENING_TITLE} readOnly={!canEdit} testId="opening">
      {draft.offer ? (
        <DraftRestore
          stale={draft.offer.stale}
          onRestore={restoreDraft}
          onDiscard={draft.discard}
        />
      ) : null}
      <div className="grid min-w-0 gap-4 md:grid-cols-2">
        <div className="flex min-w-0 flex-col" ref={dayRef}>
          <span id="opening-day-label" className={SETTINGS_LABEL}>
            Start date
            <RequiredMark />
            <span className="sr-only"> (required)</span>
          </span>
          <DatePicker
            id="opening-day"
            aria-labelledby="opening-day-label opening-day"
            value={held.day}
            onChange={(day) => setHeld((h) => ({ ...h, day }))}
            maxDate={today}
            todayTag={false}
            clearable={false}
            disabled={!canEdit || busy}
            invalid={Boolean(dayProblem)}
            aria-describedby={
              [canEdit ? "opening-day-hint" : "", dayProblem ? "opening-day-problem" : ""]
                .filter(Boolean)
                .join(" ") || undefined
            }
          />
          {canEdit ? (
            <p id="opening-day-hint" className="mt-1.5 text-[12.5px] leading-[1.4] text-set-mute">
              {START_DATE_LOCKS}
            </p>
          ) : null}
          {dayProblem ? (
            <p id="opening-day-problem" className={SETTINGS_FIELD_ERROR}>
              {dayProblem}
            </p>
          ) : null}
        </div>
        <div className="flex min-w-0 flex-col">
          <label className={SETTINGS_LABEL} htmlFor="opening-amount">
            Opening balance
            <RequiredMark />
            <span className="sr-only"> (required)</span>
          </label>
          <div
            className={`flex min-h-11 w-full min-w-0 items-stretch overflow-hidden rounded-[12px] border transition-[border-color] duration-150 ${
              // refused: the red edge stays while typing in it; otherwise teal on focus
              amountProblem
                ? SETTINGS_INPUT_BAD
                : `${SETTINGS_INPUT_OK} focus-within:border-border-focus`
            } ${canEdit ? "bg-surface-card" : "bg-surface-sunk"}`}
          >
            <span className="flex shrink-0 items-center border-r border-set-line px-3.5 text-[14.5px] font-semibold text-set-mute">
              {code}
            </span>
            <input
              ref={amountRef}
              id="opening-amount"
              placeholder={decimals > 0 ? `0.${"0".repeat(decimals)}` : "0"}
              aria-required="true"
              aria-invalid={amountProblem ? true : undefined}
              aria-describedby={amountProblem ? "opening-amount-problem" : undefined}
              disabled={!canEdit || busy}
              className="min-w-0 flex-1 bg-transparent px-3.5 py-3 text-[14.5px] text-set-ink focus:!outline-none disabled:cursor-not-allowed disabled:text-text-disabled"
              {...amountInput}
            />
          </div>
          {amountProblem ? (
            <p id="opening-amount-problem" className={SETTINGS_FIELD_ERROR}>
              {amountProblem}
            </p>
          ) : null}
        </div>
      </div>
      {canEdit ? (
        <div className="flex flex-wrap items-center justify-end gap-3">
          <span className="text-[13px] text-set-mute">
            {changes
              ? `${changes} change${changes === 1 ? "" : "s"} not saved yet`
              : "No changes to save yet"}
          </span>
          <button
            type="button"
            className={SETTINGS_PRIMARY}
            disabled={busy || !changes}
            onClick={() => void save()}
          >
            Save changes
          </button>
        </div>
      ) : null}
    </PettyCashCard>
  );
}
