/**
 * The select-company list's rules, pure - what each card says and where it leads. The look is
 * today's Flask page (`templates/entity/index.html`): Figma 02's background IS that page, so
 * the list moved as it looks.
 */

import { env } from "@/lib/env";
import { HUB_PATHS } from "@/lib/hubPaths";
import { mintyEnterCompanyUrl } from "@/lib/mintyEntry";

import type { EntityRow } from "@/features/entities/api/entities";

export const PAGE_TITLE = "Select Entity";
export const SEARCH_PLACEHOLDER = "Search entity";
export const SETUP_IN_PROGRESS = "Setup in progress";
/** Under a company someone else is still setting up (owner, 2026-12-08). */
export const SETUP_LOCKED_HINT = "You can open it once its setup is finished.";
/** Lead-in before the contact, when there is one. */
export const SETUP_CONTACT_LEAD = " For updates, contact ";

/** The hint, with whom to contact - the subscriber accounts-api names - when it names one. */
export function setupLockedHint(row: EntityRow): string {
  const who = row.setup_contact?.trim();
  return who ? `${SETUP_LOCKED_HINT}${SETUP_CONTACT_LEAD}${who}.` : SETUP_LOCKED_HINT;
}

/**
 * The contact split for the mailto link (the user, 2026-12-10): accounts-api sends
 * "name, address" (or the address alone), and the address - after the last ", " - is linked
 * only when it is an email; a username that is not stays in `name`, unlinked. Null without one.
 */
export function setupContact(row: EntityRow): { name: string | null; email: string | null } | null {
  const who = row.setup_contact?.trim();
  if (!who) return null;
  const cut = who.lastIndexOf(", ");
  const address = cut === -1 ? who : who.slice(cut + 2).trim();
  if (!/^[^\s@,]+@[^\s@,]+$/.test(address)) return { name: who, email: null };
  return { name: cut === -1 ? null : who.slice(0, cut).trim() || null, email: address };
}
/** The Xero mark and the last-opened clock - development only since 2026-12-11 (EntityCard). */
export const NOT_OPENED_YET = "Not opened yet";
export const XERO_CONNECTED = "Connected to Xero";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/**
 * "9 Jun 5:42 PM" in the VIEWER's zone - the format and the zone Flask's page ended up with. Null
 * for a missing or unreadable value: the clock then says "Not opened yet" rather than a guess.
 */
export function lastAccessedLabel(iso: string | null): string | null {
  if (!iso) return null;
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return null;
  const hour24 = at.getHours();
  const minute = String(at.getMinutes()).padStart(2, "0");
  return `${at.getDate()} ${MONTHS[at.getMonth()]} ${hour24 % 12 || 12}:${minute} ${hour24 < 12 ? "AM" : "PM"}`;
}

/** The clock's accessible name: when, and by whom when known. */
export function lastOpenedLabel(when: string, by: string | null): string {
  return `Last opened ${when}${by ? ` by ${by}` : ""}`;
}

export const NO_MATCH = "No entities found.";
export const EMPTY_TITLE = "No Entity Found";
/** Xero is optional (2026-11-10): the empty page never sends a person to Xero first. */
export const EMPTY_TEXT = "You don't have any entities yet. Create one to get started.";
export const CREATE_ENTITY = "Create Entity";
/** "+ Create entity", above the search (owner, 2026-12-08; a floating "+" before). */
export const CREATE_COMPANY = "Create entity";
export const LOAD_FAILED = "Your entities didn't load. Mind trying again?";

/** Archived companies (superusers only): the pill, the filter and the way back. */
export const ARCHIVED = "Archived";
export const RESTORE = "Restore";
export const RESTORE_TITLE = (name: string) => `Restore ${name}?`;
export const RESTORE_TEXT = "It comes back for everyone who belongs to it.";
export const RESTORED = "Entity restored.";
export const ARCHIVE_COMPANY = "Archive entity";
export const ARCHIVE_TITLE = (name: string) => `Archive ${name}?`;
export const ARCHIVE_TEXT = "It disappears for everyone. Only Minty support can bring it back.";
export const ARCHIVED_DONE = "Entity archived.";
/** The list's manage mode (superusers): its "Archive entities" tab turns it on, and again off. */
export const MANAGE_ARCHIVE = "Archive entities";
/** A superuser's AI allowances mode (owner, 2026-11-19: like Archive entities, no page of its own). */
export const MANAGE_AI = "AI allowances";
export const FILTER_LABEL = "Show entities";
export const FILTERS = [
  { value: "all", label: "All" },
  { value: "active", label: "Active" },
  { value: "archived", label: "Archived" },
] as const;

/** Case-insensitive, anywhere in the name - Flask's `filterCompanies`, as a person types. */
export function filterRows(rows: EntityRow[], query: string): EntityRow[] {
  const q = query.trim().toLowerCase();
  if (!q) return rows;
  return rows.filter((row) => row.name.toLowerCase().includes(q));
}

/** The list's sorts, in the order the "Sort by" picker offers them (owner, 2026-12-08). */
export const SORT_ORDERS = [
  ["last_viewed", "Last viewed"],
  ["created", "Created date"],
  ["az", "A - Z"],
  ["za", "Z - A"],
] as const;
export type SortOrder = (typeof SORT_ORDERS)[number][0];
export const DEFAULT_SORT: SortOrder = "last_viewed";
export const SORT_LABEL = "Sort by";

export function isSortOrder(value: unknown): value is SortOrder {
  return SORT_ORDERS.some(([order]) => order === value);
}

const byName = (a: EntityRow, b: EntityRow) =>
  a.name.localeCompare(b.name, undefined, { sensitivity: "base", numeric: true });

/** An ISO instant as a number to sort by, newest first; none (or unreadable) sorts last. */
function instant(iso: string | null | undefined): number {
  const at = iso ? Date.parse(iso) : NaN;
  return Number.isNaN(at) ? -Infinity : at;
}

const newestFirst = (a: string | null | undefined, b: string | null | undefined) =>
  instant(b) - instant(a) || 0;

/**
 * The list in the order picked (owner, 2026-12-08; every row sorts together - a setup in progress
 * is no longer pinned first): Last viewed = the viewer's own latest visit first, never viewed
 * last; Created date = newest first; A - Z / Z - A by name - case-insensitive, numbers in numeric
 * order ("Scenario 2" before "Scenario 10"). Ties, and the never-viewed, go A - Z. Archived
 * companies (a superuser's "All") go last, in the same order among themselves.
 */
export function sortRows(rows: EntityRow[], order: SortOrder): EntityRow[] {
  const compare = (a: EntityRow, b: EntityRow): number => {
    switch (order) {
      case "last_viewed":
        return newestFirst(a.last_viewed_at, b.last_viewed_at) || byName(a, b);
      case "created":
        return newestFirst(a.created_at, b.created_at) || byName(a, b);
      case "za":
        return byName(b, a);
      case "az":
        return byName(a, b);
    }
  };
  return [...rows].sort((a, b) => Number(isArchived(a)) - Number(isArchived(b)) || compare(a, b));
}

const DAY_MS = 86_400_000;

/**
 * Calendar days from the viewer's today to the trial's end (owner, 2026-12-08) - `trial_ends_on`,
 * the earliest trial end on the company's calendar, as accounts-api sends it. Null without a
 * trial, without a readable date, or past it (the hourly pass has not ended the trial yet).
 */
export function trialDaysLeft(row: EntityRow, today: Date = new Date()): number | null {
  if (row.trial_modules.length === 0 || !row.trial_ends_on) return null;
  const end = /^(\d{4})-(\d{2})-(\d{2})$/.exec(row.trial_ends_on);
  if (!end) return null;
  const days = Math.round(
    (Date.UTC(Number(end[1]), Number(end[2]) - 1, Number(end[3])) -
      Date.UTC(today.getFullYear(), today.getMonth(), today.getDate())) /
      DAY_MS,
  );
  return days < 0 ? null : days;
}

/** The trial countdown after the name, for the whole trial (owner, 2026-12-08). */
export function trialCountdown(row: EntityRow, today: Date = new Date()): string | null {
  const days = trialDaysLeft(row, today);
  if (days === null) return null;
  if (days === 0) return "Trial ends today";
  if (days === 1) return "Trial ending tomorrow";
  return `Trial ending in ${days} days`;
}

/**
 * Where the countdown leads: Manage subscriptions with the company brought into view and opened
 * (`ManageSubscriptions` reads `entity`). Offered only where accounts-api says that list shows
 * the company to this person (`can_manage_subscription`).
 */
export function manageSubscriptionHref(row: EntityRow): string {
  return `${HUB_PATHS.subscription}/subscriptions?entity=${encodeURIComponent(row.id)}`;
}

export function isSettingUp(row: EntityRow): boolean {
  return row.status === "onboarding" && !isArchived(row);
}

/**
 * A company still being set up by someone else (owner, 2026-12-08): only the person who started
 * the setup (or a superuser) may open it - accounts-api says so per row (`can_set_up`), and
 * refuses the way in for anyone else as well. Its row is drawn, never a link. An older API that
 * sends no `can_set_up` leaves the row as it was.
 */
export function isLockedSetup(row: EntityRow): boolean {
  return isSettingUp(row) && row.can_set_up === false;
}

/** The row offers Archive in a superuser's manage mode: any company not archived yet. */
export function canArchive(row: EntityRow): boolean {
  return !isArchived(row);
}

/** Archived: hidden from everyone but superusers, and never opened until it is restored. */
export function isArchived(row: EntityRow): boolean {
  return Boolean(row.archived_at);
}

/**
 * Into the company: Minty's `/entity/<id>/enter` signs the person in on the token and hands on
 * to the company's module selector - which sends a company still in onboarding back into the
 * wizard (its creator's only: `isLockedSetup`), and otherwise to its module (or the module
 * selection when both are on).
 */
export function enterHref(row: EntityRow): string {
  return mintyEnterCompanyUrl(row.id);
}

/** A new company: Minty's /entity/create launches the onboarding wizard with its own token. */
export function createEntityHref(): string {
  return `${env.ACCOUNTS_API_URL}/entity/create`;
}
