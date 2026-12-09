/**
 * The select-company page's other pieces: the header (the payments app's header bar - the Minty
 * mark at the left, the title in the middle, the person's initials, which open My Profile, and
 * the ≡ on the right), the doors, the search box, "+ Create entity", the "Sort by" picker, and
 * the states the list can be in (loading, failed, no companies at all, nothing matching the search).
 */

import Image from "next/image";
import { useId } from "react";

import { AppHeader } from "@/components/ui/AppHeader";

import type { ArchivedFilter } from "@/features/entities/api/entities";
import {
  CREATE_COMPANY,
  CREATE_ENTITY,
  createEntityHref,
  EMPTY_TEXT,
  EMPTY_TITLE,
  FILTER_LABEL,
  FILTERS,
  NO_MATCH,
  PAGE_TITLE,
  SEARCH_PLACEHOLDER,
  SORT_LABEL,
  SORT_ORDERS,
  isSortOrder,
  type SortOrder,
} from "@/features/entities/lib/entityRows";

export function SelectCompanyHeader() {
  return <AppHeader title={PAGE_TITLE} showLogo centerTitle />;
}

/**
 * Flask's doors in Flask's box: at least 160 px tall (120 from 640 px), taller than the picture -
 * that is what gives the search box Flask's room above it.
 */
export function DoorsHero() {
  return (
    <div className="mx-auto mb-2 block min-h-[160px] w-80 sm:min-h-[120px] sm:w-60">
      <Image
        className="mx-auto block h-auto w-80 sm:w-60"
        src="/entities/select_company.webp"
        alt=""
        width={1446}
        height={524}
        priority
        unoptimized
      />
    </div>
  );
}

/**
 * The search box, held at the top of the list while the rows scroll under it (the user's call,
 * 2026-09-29) - on the page's own grey, so nothing shows through around it, and above the rows'
 * pills. Its 8 px above and below keep Flask's spacing: 65 px under the doors, 24 over the rows.
 */
export function CompanySearch({
  value,
  onChange,
}: {
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div className="sticky top-0 z-30 bg-surface-canvas py-2">
      <div className="relative">
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={SEARCH_PLACEHOLDER}
          aria-label={SEARCH_PLACEHOLDER}
          autoComplete="off"
          className="w-full rounded-2xl border border-border-default bg-surface-card py-3 pl-3 pr-10 text-text-secondary placeholder:text-text-secondary focus:border-transparent focus:outline-none focus:ring-2 focus:ring-border-focus"
        />
        <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3 text-text-muted">
          <svg viewBox="0 0 20 20" fill="currentColor" className="h-5 w-5" aria-hidden>
            <path
              fillRule="evenodd"
              d="M9 3.5a5.5 5.5 0 100 11 5.5 5.5 0 000-11zM2 9a7 7 0 1112.452 4.391l3.328 3.329a.75.75 0 11-1.06 1.06l-3.329-3.328A7 7 0 012 9z"
              clipRule="evenodd"
            />
          </svg>
        </div>
      </div>
    </div>
  );
}

/**
 * A superuser's All / Active / Archived switch, above the search (nobody else is sent an archived
 * company, so nobody else sees it). Three equal segments across the column on every width, each
 * a 44 px target; the chosen one is pressed (`aria-pressed`) and filled.
 */
export function ArchivedFilterSwitch({
  value,
  onChange,
}: {
  value: ArchivedFilter;
  onChange: (v: ArchivedFilter) => void;
}) {
  return (
    <div
      role="group"
      aria-label={FILTER_LABEL}
      className="grid grid-cols-3 gap-1 rounded-[12px] border border-border-default bg-surface-card p-1"
    >
      {FILTERS.map((f) => {
        const on = f.value === value;
        return (
          <button
            key={f.value}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(f.value)}
            className={`min-h-11 min-w-0 cursor-pointer rounded-[10px] px-2 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-focus ${
              on ? "bg-state-selected text-text-link" : "text-text-secondary hover:bg-surface-sunk"
            }`}
          >
            {f.label}
          </button>
        );
      })}
    </div>
  );
}

/**
 * "+ Create entity": a new company, through Minty's /entity/create and the onboarding wizard.
 * A green button at the column's right edge, between the doors and the search, scrolling with
 * the doors (owner, 2026-12-08). It was a floating "+" in the screen's bottom-right corner until
 * then - where the Minty cat now sits - and "Create entity" in the cat's pop-up 2026-11-05 to
 * 2026-11-11.
 */
export function AddEntityButton() {
  return (
    <a
      href={createEntityHref()}
      className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-action-primary px-4 text-sm font-semibold text-action-on-primary shadow-md transition-colors hover:bg-action-primary-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-focus"
    >
      <svg width="13" height="14" viewBox="0 0 13 14" fill="none" aria-hidden>
        <path
          d="M5.57143 5.69643V0.125H7.42857V5.69643H13V7.55357H7.42857V13.125H5.57143V7.55357H0V5.69643H5.57143Z"
          className="fill-action-on-primary"
        />
      </svg>
      {CREATE_COMPANY}
    </a>
  );
}

/** The settings tabs' select (`company-settings`' `ROLE_SELECT`), drawn here in the same roles. */
const SORT_SELECT =
  "h-11 min-w-0 cursor-pointer rounded-lg border border-border-input bg-surface-card px-3 text-sm text-text-primary focus:border-border-focus focus:outline-none focus:ring-2 focus:ring-border-focus/25";

/**
 * "Sort by" (owner, 2026-12-08): Last viewed, Created date, A - Z, Z - A - at the right of Create
 * company's row above the search (2026-12-09), its label beside it from 640px; on a phone the
 * label is read, not shown, so both fit one line. A native select: keyboard- and
 * screen-reader-complete.
 */
export function SortSelect({
  value,
  onChange,
}: {
  value: SortOrder;
  onChange: (next: SortOrder) => void;
}) {
  const id = useId();
  return (
    <div className="flex items-center justify-end gap-2">
      <label htmlFor={id} className="sr-only text-sm text-text-secondary sm:not-sr-only">
        {SORT_LABEL}
      </label>
      <select
        id={id}
        value={value}
        onChange={(e) => {
          if (isSortOrder(e.target.value)) onChange(e.target.value);
        }}
        className={SORT_SELECT}
      >
        {SORT_ORDERS.map(([order, label]) => (
          <option key={order} value={order}>
            {label}
          </option>
        ))}
      </select>
    </div>
  );
}

export function EntityListLoading() {
  return (
    <div className="flex flex-col gap-4" role="status" aria-label="Loading your entities">
      {[0, 1, 2].map((i) => (
        <div key={i} className="h-[56px] animate-pulse rounded-[12px] bg-surface-card shadow-md" />
      ))}
    </div>
  );
}

export function EntityListError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="flex flex-col items-center gap-3 py-6 text-center" role="alert">
      <p className="text-sm text-text-secondary">{message}</p>
      <button
        type="button"
        onClick={onRetry}
        className="cursor-pointer rounded-xl bg-action-primary px-5 py-2 text-sm font-medium text-action-on-primary hover:bg-action-primary-hover"
      >
        Try again
      </button>
    </div>
  );
}

export function EntityListNoMatch() {
  return <p className="py-4 text-center text-sm text-text-muted">{NO_MATCH}</p>;
}

/**
 * No company at all (Flask's `entity_list_empty.html`): the empty desk and a way to start one,
 * in the middle of the page.
 */
export function EntityListEmpty() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center">
      <div className="flex flex-col items-center gap-8 p-5">
        <Image
          className="mx-auto mb-4 block h-auto w-[260px]"
          src="/entities/no_entity.webp"
          alt=""
          width={1296}
          height={729}
          unoptimized
        />
        <h2 className="text-2xl font-bold">{EMPTY_TITLE}</h2>
        <p className="max-w-md text-center">{EMPTY_TEXT}</p>
      </div>
      <div className="mb-6 mt-6 w-full max-w-md px-6">
        <a
          href={createEntityHref()}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-action-primary py-3 font-medium text-action-on-primary shadow-md transition-colors hover:bg-action-primary-hover"
        >
          <svg width="13" height="14" viewBox="0 0 13 14" fill="none" aria-hidden>
            <path
              d="M5.57143 5.69643V0.125H7.42857V5.69643H13V7.55357H7.42857V13.125H5.57143V7.55357H0V5.69643H5.57143Z"
              className="fill-action-on-primary"
            />
          </svg>
          <span className="w-fit">{CREATE_ENTITY}</span>
        </a>
      </div>
    </div>
  );
}
