/**
 * One company on the select-company list - Flask's row (`templates/entity/index.html`), moved
 * as it looks: the "Setup in progress" pill over its top edge, the name, then the free-trial
 * badge, one badge per module that is on, the Xero badge (a connected company; its organisation
 * on hover, 2026-11-16), the last-opened clock and the chevron, on one row while the name fits;
 * a longer name goes lower left with the badges top right and the chevron lower right (owner,
 * 2026-11-16). The whole row leads into the company.
 *
 * In the list's manage mode (2026-11-10, "Archive companies") a row is not a link: just its name,
 * and Archive on each company not archived yet (`canArchive`) - a superuser's mode only, asked
 * first by the screen. Out of manage mode the row is unchanged, so a phone keeps the whole width for the name.
 *
 * An archived company (a superuser's list only) is not a link: it never opens until it is
 * restored. It carries a Neutral "Archived" pill where "Setup in progress" would sit, and a
 * Restore button in place of the clock and chevron.
 */

import Image from "next/image";

import type { AiCompanyRow } from "@/features/entities/api/aiAllowances";
import type { EntityRow } from "@/features/entities/api/entities";
import { AI_PILL, AI_PILL_TONE } from "@/features/entities/components/AiGrantDialog";
import { blockedLabel, rowAllowance, rowReads } from "@/features/entities/lib/aiGrant";
import {
  ARCHIVE_COMPANY,
  ARCHIVED,
  canArchive,
  enterHref,
  isArchived,
  isLockedSetup,
  isSettingUp,
  lastAccessedLabel,
  lastOpenedLabel,
  NOT_OPENED_YET,
  RESTORE,
  SETUP_IN_PROGRESS,
  setupLockedHint,
  trialLabel,
  XERO_CONNECTED,
} from "@/features/entities/lib/entityRows";

const CLOCK_PATH =
  "m612-292 56-56-148-148v-184h-80v216l172 172ZM480-80q-83 0-156-31.5T197-197q-54-54-85.5-127T80-480q0-83 31.5-156T197-763q54-54 127-85.5T480-880q83 0 156 31.5T763-763q54 54 85.5 127T880-480q0 83-31.5 156T763-197q-54 54-127 85.5T480-80Z";

function ClockGlyph() {
  return (
    <svg className="h-4 w-4" viewBox="0 -960 960 960" fill="currentColor" aria-hidden>
      <path d={CLOCK_PATH} />
    </svg>
  );
}

/**
 * The free-trial badge: the design's own tag artwork (Figma "Group 345", the SVG Flask kept as
 * a symbol) in its pill, every measure the @2x spec's times 28/63 - the ratio that makes the
 * pill exactly as tall as the module badges beside it.
 */
function TrialBadge({ label }: { label: string }) {
  return (
    <span
      className="inline-flex h-[28px] shrink-0 items-center justify-center rounded-[14.889px] bg-action-primary/15 pb-[4.222px] pl-[11.778px] pr-[6.444px] pt-[4.222px]"
      role="img"
      title={label}
      aria-label={label}
    >
      <Image
        className="block h-[19.556px] w-[68.444px]"
        src="/entities/free-trial-tag.svg"
        alt=""
        width={154}
        height={44}
        unoptimized
      />
    </span>
  );
}

/**
 * Connected to Xero (2026-11-16): the mark Settings > Integration draws, at the module badges'
 * size, and the organisation's name alone in the same hover card as the clock's ("Connected to
 * Xero" only when no name was sent) - two companies may share a name (owner, 2026-11-16), their
 * organisations tell them apart. A disconnected company keeps its organisation but gets no badge.
 */
function XeroBadge({ row }: { row: EntityRow }) {
  if (row.status !== "connected") return null;
  const org = row.xero_org_name?.trim() || null;
  return (
    <span className="group relative inline-flex">
      <span
        className="inline-flex h-7 w-7"
        role="img"
        aria-label={org ? `Xero: ${org}` : XERO_CONNECTED}
      >
        <Image
          className="h-7 w-7"
          src="/settings/xero-mark.svg"
          alt=""
          width={40}
          height={40}
          unoptimized
        />
      </span>
      <span
        className="pointer-events-none absolute bottom-full right-0 z-20 mb-2 hidden w-max max-w-[16rem] rounded-lg border border-border-default bg-surface-raised px-3 py-1.5 text-right shadow-md group-hover:block"
        aria-hidden
      >
        <span className="block break-words text-[12px] leading-snug text-text-muted">
          {org ?? XERO_CONNECTED}
        </span>
      </span>
    </span>
  );
}

function LastOpened({ row }: { row: EntityRow }) {
  const when = lastAccessedLabel(row.last_accessed_at);
  if (!when) {
    return (
      <span
        className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-border-subtle text-text-muted"
        role="img"
        title={NOT_OPENED_YET}
        aria-label={NOT_OPENED_YET}
      >
        <ClockGlyph />
      </span>
    );
  }
  return (
    <span className="group relative inline-flex">
      <span
        className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-accent-avatar-bg text-accent-avatar-ink"
        role="img"
        aria-label={lastOpenedLabel(when, row.last_accessed_by)}
      >
        <ClockGlyph />
      </span>
      <span
        className="pointer-events-none absolute bottom-full right-0 z-20 mb-2 hidden whitespace-nowrap rounded-lg border border-border-default bg-surface-raised px-3 py-1.5 text-right shadow-md group-hover:block"
        aria-hidden
      >
        <span className="block text-[12px] leading-snug text-text-muted">{when}</span>
        {row.last_accessed_by ? (
          <span className="block text-[12px] leading-snug text-text-muted">
            By {row.last_accessed_by}
          </span>
        ) : null}
      </span>
    </span>
  );
}

/**
 * A company's badges - free trial, its modules, Xero, last opened - the same on the browsing row
 * and on Archive companies' row (owner, 2026-11-19), so they never drift apart.
 */
/** "Setup in progress", hung over the row's top edge - on the browsing row and in both modes. */
function SetupPill({ row }: { row: EntityRow }) {
  return isSettingUp(row) ? (
    <span className="absolute -top-2 left-3 z-10 rounded-full bg-status-progress-bg px-2.5 py-0.5 text-[11px] font-medium text-status-progress-ink shadow-sm">
      {SETUP_IN_PROGRESS}
    </span>
  ) : null;
}

function CompanyBadges({ row }: { row: EntityRow }) {
  const trial = trialLabel(row);
  return (
    <>
      {trial ? <TrialBadge label={trial} /> : null}
      {row.modules.includes("PETTY_CASH") ? (
        <span
          className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-module-pettycash-wash"
          role="img"
          title="Petty Cash"
          aria-label="Petty Cash module"
        >
          <Image
            className="h-4 w-4 object-contain"
            src="/entities/cash_reg.webp"
            alt=""
            width={678}
            height={569}
            unoptimized
          />
        </span>
      ) : null}
      {row.modules.includes("PAYMENT_REQUEST") ? (
        // The sidebar's Payment Request icon (@minty/shared SideMenu) on its wash disc - drawn
        // here, not in the SVG, so it deepens in Dark like Petty Cash's (2026-12-04).
        <span
          className="inline-flex h-7 w-7 rounded-full bg-module-payment-wash"
          role="img"
          title="Bills"
          aria-label="Bills module"
        >
          <Image
            className="h-7 w-7"
            src="/menu/payment-request.svg"
            alt=""
            width={76}
            height={76}
            unoptimized
          />
        </span>
      ) : null}
      <XeroBadge row={row} />
      <LastOpened row={row} />
    </>
  );
}

function ManageCard({ row, onArchive }: { row: EntityRow; onArchive?: (row: EntityRow) => void }) {
  return (
    <li className="relative">
      <SetupPill row={row} />
      <div className="flex min-h-[56px] w-full flex-wrap items-center justify-between gap-2 rounded-[12px] border border-border-subtle bg-surface-card px-4 py-3 font-semibold text-text-primary shadow-md">
        {/* The browsing row's layout (owner, 2026-11-19): the name, then its badges - which move
            up when the name needs the width - and Archive at the end. */}
        <span className="flex min-w-0 flex-1 flex-wrap-reverse items-center gap-x-2 gap-y-1">
          <span className="min-w-0 break-words text-[17px]">{row.name}</span>
          <span className="ml-auto flex shrink-0 flex-wrap items-center justify-end gap-1.5">
            <CompanyBadges row={row} />
          </span>
        </span>
        {onArchive && canArchive(row) ? (
          <button
            type="button"
            onClick={() => onArchive(row)}
            aria-label={`${ARCHIVE_COMPANY} ${row.name}`}
            title={ARCHIVE_COMPANY}
            className="inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-[12px] border border-action-danger/30 text-status-danger-ink transition-colors hover:bg-status-danger-bg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-focus"
          >
            <span className="material-symbols-outlined" aria-hidden>
              archive
            </span>
          </button>
        ) : null}
      </div>
    </li>
  );
}

/**
 * The "AI allowances" mode's row (owner, 2026-11-19): the name and its badges (as browsing), what
 * is left of the company's AI grants and its reads, a Used up (or No subscription) pill when it can't read, and Manage
 * (the company's dialog).
 */
function AiCard({
  row,
  ai,
  onManage,
}: {
  row: EntityRow;
  /** Undefined while it is asked for. */
  ai: AiCompanyRow | undefined;
  onManage: (row: EntityRow) => void;
}) {
  return (
    <li className="relative">
      <SetupPill row={row} />
      <div className="flex min-h-[56px] w-full flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-[12px] border border-border-subtle bg-surface-card px-4 py-3 text-text-primary shadow-md">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap-reverse items-center gap-x-2 gap-y-1">
            <span className="min-w-0 break-words text-[17px] font-semibold">{row.name}</span>
            <span className="ml-auto flex shrink-0 flex-wrap items-center justify-end gap-1.5">
              <CompanyBadges row={row} />
            </span>
          </div>
          {ai ? (
            <>
              <p className="mt-1 flex flex-wrap items-center gap-2 text-sm">
                {ai.blocked ? (
                  <span
                    className={`${AI_PILL} ${AI_PILL_TONE[ai.why === "no_subscription" ? "Ended" : "Used up"]}`}
                  >
                    {blockedLabel(ai.why)}
                  </span>
                ) : null}
                <span>{rowAllowance(ai)}</span>
              </p>
              <p className="text-sm text-text-secondary">{rowReads(ai)}</p>
            </>
          ) : (
            <p className="mt-1 text-sm text-text-secondary">Checking its AI allowance…</p>
          )}
        </div>
        <button
          type="button"
          onClick={() => onManage(row)}
          aria-label={`Manage the AI allowance of ${row.name}`}
          title="Manage AI allowance"
          className="inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-[12px] border border-border-default bg-surface-card text-text-primary transition-colors hover:bg-surface-sunk focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-focus"
        >
          <span className="material-symbols-outlined" aria-hidden>
            tune
          </span>
        </button>
      </div>
    </li>
  );
}

/**
 * A company someone else is still setting up (owner, 2026-12-08): the browsing row's name and
 * badges, never a link and no arrow, and why it does not open.
 */
function LockedSetupCard({ row }: { row: EntityRow }) {
  return (
    <li className="relative">
      <SetupPill row={row} />
      {/* Grey, flat and no pointer (the user, 2026-12-08): it reads as not to be clicked. */}
      <div
        aria-disabled="true"
        className="grid min-h-[56px] w-full cursor-not-allowed grid-cols-[minmax(0,1fr)] items-center gap-x-2 rounded-[12px] border border-border-subtle bg-surface-sunk px-4 py-3 font-semibold text-text-muted"
      >
        <span className="flex min-w-0 flex-wrap-reverse items-center gap-x-2 gap-y-1">
          <span className="min-w-0 break-words text-[17px]">{row.name}</span>
          <span className="ml-auto flex shrink-0 flex-wrap items-center justify-end gap-1.5 opacity-60 grayscale">
            <CompanyBadges row={row} />
          </span>
        </span>
        <p className="mt-1 text-sm font-normal text-text-muted">{setupLockedHint(row)}</p>
      </div>
    </li>
  );
}

function ArchivedCard({
  row,
  onRestore,
}: {
  row: EntityRow;
  onRestore?: (row: EntityRow) => void;
}) {
  return (
    <li className="relative" data-archived="">
      {/* Archived, and Setup in progress beside it for a company archived mid-onboarding
          (owner, 2026-11-19) */}
      <span className="absolute -top-2 left-3 z-10 flex flex-wrap gap-1.5">
        <span className="rounded-full bg-status-neutral-bg px-2.5 py-0.5 text-[12px] font-medium text-status-neutral-ink shadow-sm">
          {ARCHIVED}
        </span>
        {row.status === "onboarding" ? (
          <span className="rounded-full bg-status-progress-bg px-2.5 py-0.5 text-[11px] font-medium text-status-progress-ink shadow-sm">
            {SETUP_IN_PROGRESS}
          </span>
        ) : null}
      </span>
      <div className="flex min-h-[56px] w-full flex-wrap items-center justify-between gap-2 rounded-[12px] border border-border-subtle bg-surface-card px-4 py-3 font-semibold text-text-muted shadow-md">
        <span className="min-w-0 flex-1 truncate text-[17px]">{row.name}</span>
        {onRestore ? (
          <button
            type="button"
            onClick={() => onRestore(row)}
            aria-label={`${RESTORE} ${row.name}`}
            className="inline-flex min-h-11 shrink-0 cursor-pointer items-center justify-center rounded-[12px] border border-border-default px-4 text-sm font-semibold text-text-primary transition-colors hover:bg-surface-sunk focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-focus"
          >
            {RESTORE}
          </button>
        ) : null}
      </div>
    </li>
  );
}

export function EntityCard({
  row,
  onRestore,
  managing = false,
  onArchive,
  ai,
}: {
  row: EntityRow;
  /** A superuser's Restore on an archived row; without it an archived row offers nothing. */
  onRestore?: (row: EntityRow) => void;
  /** The list's manage mode: the row is its name and, for an admin, Archive. */
  managing?: boolean;
  onArchive?: (row: EntityRow) => void;
  /** The list's AI allowances mode (superusers): the row is the company's allowance and Manage. */
  ai?: { row: AiCompanyRow | undefined; onManage: (row: EntityRow) => void };
}) {
  if (isArchived(row)) return <ArchivedCard row={row} onRestore={onRestore} />;
  if (ai) return <AiCard row={row} ai={ai.row} onManage={ai.onManage} />;
  if (managing) return <ManageCard row={row} onArchive={onArchive} />;
  if (isLockedSetup(row)) return <LockedSetupCard row={row} />;
  return (
    // The pill hangs off this wrapper, not the link, so it is hidden with the card it labels.
    <li className="relative">
      <SetupPill row={row} />
      <a
        href={enterHref(row)}
        className="grid min-h-[56px] w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 rounded-[12px] border border-border-subtle bg-surface-card px-4 py-3 font-semibold text-text-primary shadow-md transition-[background-color,transform,box-shadow] hover:-translate-y-0.5 hover:bg-surface-sunk hover:shadow-lg"
      >
        {/* Owner, 2026-11-16: one row while the whole name fits beside the badges; a name too
            long for that goes lower left (whole, wrapped, never cut short), the badges top right
            and the arrow lower right. CSS alone: the row wraps in reverse, so the badges are what
            moves, and they move up. The name comes first in the markup, so it leads the link's name. */}
        <span className="flex min-w-0 flex-wrap-reverse items-center gap-x-2 gap-y-1">
          <span className="min-w-0 break-words text-[17px]">{row.name}</span>
          <span className="ml-auto flex shrink-0 flex-wrap items-center justify-end gap-1.5">
            <CompanyBadges row={row} />
          </span>
        </span>
        {/* As tall as the badges, at the bottom: beside a one-row card's middle, by a stacked
            card's name. */}
        <span className="flex h-7 items-center self-end">
          <svg
            width="20"
            height="20"
            viewBox="0 0 20 20"
            fill="none"
            aria-hidden
            className="text-text-primary"
          >
            <path
              d="M10.8234 9.99945L6.98561 13.8395L8.07324 14.9434L13.0142 9.99945L8.07324 5.05555L6.98561 6.15938L10.8234 9.99945Z"
              fill="currentColor"
            />
          </svg>
        </span>
      </a>
    </li>
  );
}
