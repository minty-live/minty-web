/**
 * What the open row SHOWS, derived from what the API SAYS about the company - and from what the
 * person has ticked since.
 *
 * Figma section 05·A ("Subscription Summary — all 36 module-status combinations") draws the
 * Manage Subscriptions list with one row open: the company's two module cards, a checkbox under
 * each, a summary panel and two footer sentences. Section 05·B ("Subscription to be updated as
 * — every tick / untick") is its partner: every checkbox works in both directions, a change is
 * PENDING until "Confirm Subscription Change" is pressed, and can be undone without leaving.
 * This module turns the company's page model (`GET /api/entities/{id}/modules`: the cards,
 * `summary`, `panel`), its nominated card and the pending ticks into that view. Pure, and the
 * one place the design's rules are written down:
 *
 * - a card is TICKED when the module is ACTIVE (and not winding down), or when a trial is
 *   confirmed (card + consent in place - `needs_card` false); only a ticked card carries the
 *   teal fill, border and glow. A module never started gets a Start Free Trial button instead.
 * - each module has exactly one change from a given state: a card that is not ACTIVE can be
 *   ticked, an ACTIVE card unticked. A ticked card turns teal exactly like an active one, and
 *   the changed card carries a chip - Adding (a trial confirmed, an expired trial subscribed),
 *   Restoring (a cancellation resumed, a suspension reactivated), Removing (an active module
 *   cancelled); a confirmed trial unticked carries none (the NX-frames).
 * - "Billable" = ACTIVE or CANCELLATION_PENDING. The bundle (`summary.bundle_name`, its price)
 *   applies only when BOTH are billable; a trial is not billable, so the price is HKD 0 while a
 *   trial is the only thing alive, and the amount box is greyed when nothing is charged.
 * - when something changes at the period end - a cancellation pending, a trial that will
 *   convert, or a pending tick - the panel splits into "Current Subscription" and "Future
 *   Subscription", with no dates under them (the user, 2026-12-12: they confused); otherwise it reads "No pending
 *   changes". The future is what the ticks say; the current is what the API says today.
 * - the payment method shows when a card is nominated for the company; the footer names the
 *   day the company was created and the next renewal date the panel knows.
 *
 * Money is printed as a PRICE (owner 2026-10-21: one money rule, `@minty/shared/money`): the
 * summary's ISO code, a non-breaking space, the number, a trailing ".00" dropped - `HKD 400`, `HKD 400.50`,
 * `HKD 1,500` (`formatPrice`, the API's `format_price`). Never a symbol; no code, the number alone.
 *
 * `forecast()` is the panel's arithmetic on its own - what bills now, what bills after the
 * change day, and when that is - so the result screens (`lib/changeResult.ts`, Figma 05·C) say
 * the same numbers the panel did.
 *
 * `pageFromList()` is the company as the LIST already knows it (`/api/me/subscriptions`: a
 * status and a date per module), shaped as a page model: the row opens with its cards drawn
 * from that while the real page model is fetched and the panel says "Calculating…" (Figma
 * 05·B-C). A trial's card and consent are not known there, so it is drawn unconfirmed until
 * the page model answers.
 */

import type {
  EntityPaymentMethod,
  PortalEntity,
  PortalModule,
  SavedPaymentMethod,
} from "@/features/subscription/api/payerPortal";
import type {
  ModuleCard,
  ModuleCode,
  ModulePage,
} from "@/features/subscription/api/moduleSettings";
import { resolveModuleState, type ModuleView } from "@/features/subscription/lib/moduleState";
import { formatPrice, parseAmount } from "@minty/shared/money";

/** The plan names' colours: the design paints each module's name in its own colour. */
export type PlanTone = "petty" | "payment" | "bundle" | "none";

export type PlanLine = { name: string; tone: PlanTone; tag: string | null };

/** What sits under a module card. */
export type TickState = "ticked" | "unticked" | "start_trial";

/** What a change to a module IS - the action it becomes when confirmed (`api/moduleChanges.ts`). */
export type TickSeam =
  | "confirm_trial"
  | "subscribe"
  | "cancel"
  | "resume"
  | "reactivate"
  /** An ENDED paid module ticked: `reactivate` - its unpaid days and the new period (2026-12-12). */
  | "reactivate_ended";

/** The chip on a changed card (05·B). */
export type Chip = "Adding" | "Removing" | "Restoring";

/** The ticks the person has changed and not yet confirmed: the tick they want per module. */
export type PendingTicks = Partial<Record<ModuleCode, boolean>>;

export type SummaryModule = {
  code: ModuleCode;
  name: string;
  view: ModuleView;
  /** The tick as shown - the pending one when the person changed it. */
  tick: TickState;
  /** What the change to this module would be, if the tick were flipped; null for Start Free Trial. */
  seam: TickSeam | null;
  /** Set while this module's tick differs from what the API says. */
  chip: Chip | null;
  changed: boolean;
};

export type SummaryBlock = {
  heading: string;
  lines: PlanLine[];
  price: string;
  /** The singles' sum struck through when the bundle price applies. */
  struck: string | null;
  /** "No additional charges will apply during the trial period." */
  note: string | null;
  greyed: boolean;
};

export type SummaryPanel =
  | { kind: "simple"; lines: PlanLine[]; price: string; greyed: boolean }
  | { kind: "changing"; current: SummaryBlock; future: SummaryBlock | null };

/**
 * The nominated card: `brand` is its display name ("Visa"), `network` Stripe's id for it (`visa`) -
 * what the brand mark above "Visa 4121" is drawn from; null for a wallet with no card object.
 */
export type SummaryPayment = {
  brand: string;
  network: string | null;
  last4: string | null;
  label: string;
};

/** A pending change to confirm: the first module changed decides which confirmation opens. */
export type PendingChange = { code: ModuleCode; seam: TickSeam; codes: ModuleCode[] };

export type SummaryView = {
  modules: SummaryModule[];
  /** The blue ⓘ line: a trial is running. */
  trialNotice: boolean;
  panel: SummaryPanel;
  paymentMethod: SummaryPayment | null;
  footer: RowFooterFacts;
  /** Set while a tick is pending: the "Confirm Subscription Change" button. */
  pendingChange: PendingChange | null;
};

/**
 * The paragraph under an open row (`components/RowFooter.tsx`): its two dates, and whether the
 * company is on free trials only (`trial`) - nothing paid, nothing suspended, a trial running -
 * which swaps the standing terms for the trial's (owner, 2026-11-10).
 */
export type RowFooterFacts = {
  createdOn: string | null;
  /** Set when billing starts on a different day from the renewals that follow (2026-12-11). */
  firstChargeOn: string | null;
  renewalOn: string | null;
  trial: boolean;
};

export const TRIAL_NOTICE =
  "Confirm your subscription at any time during the trial. You'll continue to enjoy all remaining trial days before billing begins.";
export const TRIAL_NO_CHARGE = "No additional charges will apply during the trial period.";
export const NO_MODULE = "No module selected";
export const NO_MODULES = "No modules selected";
export const CONFIRM_CHANGE = "Confirm Subscription Change";
/**
 * What takes CONFIRM_CHANGE's place on a company with no SUBSCRIBER (the user, 2026-10-08):
 * confirming billing is what gives it one, and nothing can be confirmed before that.
 */
export const ACTIVATE_SUBSCRIPTION = "Activate Subscription";

const TONE: Record<ModuleCode, PlanTone> = { PETTY_CASH: "petty", PAYMENT_REQUEST: "payment" };

// ---- money ---------------------------------------------------------------------------------

/**
 * A card's monthly price in major units. `parseAmount` (`@minty/shared/money`) drops the grouping,
 * so a "1,500.00" from `formatted_amount` reads as 1500 where `Number()` gave NaN, then 0.
 */
function amountOf(card: ModuleCard): number {
  return parseAmount(card.amount ?? card.formatted_amount) ?? 0;
}

// ---- dates ---------------------------------------------------------------------------------

/**
 * The DAY a server date names, in UTC.
 *
 * ISO is read off the front, deliberately: `2026-10-18T23:00:00+08:00` is the 18th to the
 * person who wrote it, and parsing it would slide that to the 18th or 19th depending on where
 * it is read. The payer portal, though, writes its datetimes RFC 822 - `"Sun, 18 Oct 2026
 * 12:00:00 GMT"` - so anything the prefix cannot read is parsed and reduced to its UTC day.
 * Without that second arm every portal date was silently dropped against the real API while
 * the ISO fixtures made the tests pass: the handover's "paid up until", "Sent <day>", the
 * charge window, an inherited trial's end and a request's expiry.
 */
export function utcDay(value: string | null | undefined): Date | null {
  if (!value) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (m) return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  const parsed = Date.parse(value);
  if (Number.isNaN(parsed)) return null;
  const d = new Date(parsed);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

/**
 * The day an instant falls on in `zone` - a company's own calendar (the owner's rule,
 * 2026-11-04: its country's zone, never the browser's) - as midnight UTC, the form `utcDay`
 * returns so `longDate`/`shortDate` print it unchanged. No zone (an older API): `utcDay`. A
 * bare `YYYY-MM-DD` is already a day and is not moved.
 */
export function zonedDay(
  value: string | null | undefined,
  zone: string | null | undefined,
): Date | null {
  if (!value || !zone || /^\d{4}-\d{2}-\d{2}$/.test(value)) return utcDay(value);
  const instant = Date.parse(value);
  if (Number.isNaN(instant)) return null;
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(instant));
  const part = (type: string) => Number(parts.find((p) => p.type === type)!.value);
  return new Date(Date.UTC(part("year"), part("month") - 1, part("day")));
}

/** "16 August 2026" */
export function longDate(day: Date): string {
  return day.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** "11 Sept 2025" - the footer's form (en-GB's short month). */
export function shortDate(day: Date): string {
  return day.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

// ---- the cards -----------------------------------------------------------------------------

export function billable(card: ModuleCard): boolean {
  return card.subscription_status === "active";
}

export function winding(card: ModuleCard): boolean {
  return (
    billable(card) &&
    Boolean(card.pending_cancel || card.cancel_at_period_end || card.trial_cancelled)
  );
}

export function trialing(card: ModuleCard): boolean {
  return card.subscription_status === "trialing";
}

/**
 * A trial that converts on its own - the N-frames: THIS module confirmed (the API's per-module
 * `trial_confirmed`, the owner 2026-12-11), with a card and this company's consent.
 */
export function trialConfirmed(card: ModuleCard): boolean {
  return (
    trialing(card) &&
    !card.needs_card &&
    !card.trial_cancelled &&
    // Absent from an older API, which decided per company: read as before.
    card.trial_confirmed !== false
  );
}

/** The tick the API's state gives a card, and the change a press would make. */
export function tickOf(card: ModuleCard): { tick: TickState; seam: TickSeam | null } {
  if (card.subscription_status === "past_due") return { tick: "unticked", seam: "reactivate" };
  // A cancellation that still owes unpaid past-due days: keeping it pays them, so it goes the
  // quoted reactivate way (the API refuses a plain `renew` for it with a 409).
  if (winding(card) && (card.arrears_owed ?? 0) > 0)
    return { tick: "unticked", seam: "reactivate_ended" };
  if (winding(card)) return { tick: "unticked", seam: "resume" };
  if (billable(card)) return { tick: "ticked", seam: "cancel" };
  // A confirmed trial unticked: still a trial, and ticking it again RESUMES it (`renew` puts the
  // row back to converting). Not `confirm_trial`: authorize-billing only records the company's
  // consent, which it already has, and left the trial to expire at its end (owner, 2026-11-10).
  if (trialing(card) && card.trial_cancelled) return { tick: "unticked", seam: "resume" };
  if (trialing(card)) {
    return trialConfirmed(card)
      ? { tick: "ticked", seam: "cancel" }
      : { tick: "unticked", seam: "confirm_trial" };
  }
  if (card.terminated) return { tick: "unticked", seam: "reactivate_ended" };
  if (card.trial_eligible) return { tick: "start_trial", seam: null };
  return { tick: "unticked", seam: "subscribe" };
}

/** The chip a changed card carries: what the confirmed change would do to it. */
function chipOf(card: ModuleCard, wanted: boolean): Chip | null {
  if (wanted)
    return winding(card) || card.subscription_status === "past_due" || card.terminated
      ? "Restoring"
      : "Adding";
  // Unticking: an active module is removed; a confirmed trial simply stops converting (no chip).
  return billable(card) ? "Removing" : null;
}

/** The tick as shown - the pending one when the person changed it - and whether it changed. */
function shownTick(card: ModuleCard, pending: PendingTicks): { tick: TickState; changed: boolean } {
  const own = tickOf(card).tick;
  const wanted = pending[card.code];
  const changed = own !== "start_trial" && wanted !== undefined && wanted !== (own === "ticked");
  return { tick: changed ? (wanted ? "ticked" : "unticked") : own, changed };
}

function moduleOf(card: ModuleCard, today: Date, pending: PendingTicks): SummaryModule {
  const view = resolveModuleState(card, today);
  const { seam } = tickOf(card);
  const wanted = pending[card.code];
  const { tick, changed } = shownTick(card, pending);
  // Only a ticked card is drawn live (the teal fill, border and glow); the design's "Active"
  // reads as one word here.
  const live = tick === "ticked";
  const status = view.state === "active" ? { ...view.status, text: "Active" } : view.status;
  return {
    code: card.code,
    name: card.name,
    view: { ...view, live, status },
    tick,
    seam,
    chip: changed ? chipOf(card, Boolean(wanted)) : null,
    changed,
  };
}

// ---- the panel -----------------------------------------------------------------------------

function line(card: ModuleCard, tag: string | null): PlanLine {
  return { name: card.name, tone: TONE[card.code] ?? "none", tag };
}

export function isBundleSet(cards: ModuleCard[], page: ModulePage): boolean {
  const bundleCodes = (page.summary?.bundle_codes ?? []).map((c) => String(c).toUpperCase()).sort();
  const codes = cards.map((c) => c.code.toUpperCase()).sort();
  return (
    bundleCodes.length > 1 &&
    codes.length === bundleCodes.length &&
    codes.every((c, i) => c === bundleCodes[i])
  );
}

function priceOf(cards: ModuleCard[], page: ModulePage): { price: number; struck: number | null } {
  const sum = cards.reduce((acc, c) => acc + amountOf(c), 0);
  if (isBundleSet(cards, page)) {
    const bundle = Number(page.summary?.bundle_amount);
    if (Number.isFinite(bundle)) return { price: bundle, struck: sum > bundle ? sum : null };
  }
  return { price: sum, struck: null };
}

function bundleLine(page: ModulePage): PlanLine {
  return { name: page.summary?.bundle_name || "Super Minty", tone: "bundle", tag: null };
}

// ---- the forecast ----------------------------------------------------------------------------

export type Forecast = {
  /** The summary's ISO currency code ("HKD"); "" when none is known. */
  currency: string;
  /** The company's zone, which its dates are read on (`ModulePage.timezone`). */
  timezone: string | undefined;
  /** What bills today: ACTIVE, winding down or not. */
  billed: ModuleCard[];
  trials: ModuleCard[];
  /** Billing today but scheduled to stop at its period end. */
  cancelling: ModuleCard[];
  /** A trial that converts at its term end. */
  converting: ModuleCard[];
  /** The cards whose tick is pending. */
  changed: ModuleCard[];
  /** What bills after the change day: the ticks as shown. */
  future: ModuleCard[];
  /** Something ends or starts at a period end, or a tick is pending. */
  changing: boolean;
  /** The earliest period end that changes; null when nothing does, or the change is today. */
  until: Date | null;
  now: { price: number; struck: number | null };
  after: { price: number; struck: number | null };
};

/**
 * The panel's arithmetic: what bills now, what will after the change day, and when that is.
 * `pending` are the ticks the person changed (none for the state as the API says it).
 */
export function forecast(page: ModulePage, today: Date, pending: PendingTicks = {}): Forecast {
  const cards = page.cards;
  // The CODE first: `currency_code` can never be a symbol, where `currency` was one ("HK$")
  // before the subscription API wrote codes only (owner 2026-10-21).
  const currency =
    page.summary?.currency_code ||
    page.summary?.currency ||
    page.cards.find((c) => c.currency_code)?.currency_code ||
    "";
  const billed = cards.filter(billable);
  const trials = cards.filter(trialing);
  const cancelling = billed.filter(winding);
  const converting = trials.filter(trialConfirmed);
  const shown = cards.map((c) => ({ card: c, ...shownTick(c, pending) }));
  const changed = shown.filter((s) => s.changed).map((s) => s.card);
  // With nothing pending, the future is the API's own (`page.future`, worked out from the rule
  // the trial-end job bills by); pending ticks preview a change on top of the cards' state.
  const serverFuture = changed.length === 0 ? page.future?.codes : undefined;
  const future = serverFuture
    ? cards.filter((c) => serverFuture.includes(c.code))
    : shown.filter((s) => s.tick === "ticked").map((s) => s.card);
  const day = (value: string | null | undefined) => zonedDay(value, page.timezone);
  // Ends at the period end of whatever changes; the future starts the day after. A module with
  // no period running (expired, suspended - a date already behind it, or none) changes today,
  // and names no date.
  const until =
    [
      ...[...cancelling, ...converting].map((c) => day(c.period_end) ?? day(c.access_end_date)),
      ...changed.map((c) => day(c.period_end)),
    ]
      .filter((d): d is Date => d !== null && d.getTime() > today.getTime())
      .sort((a, b) => a.getTime() - b.getTime())[0] ?? null;
  return {
    currency,
    timezone: page.timezone,
    billed,
    trials,
    cancelling,
    converting,
    changed,
    future,
    changing: cancelling.length > 0 || converting.length > 0 || changed.length > 0,
    until,
    now: priceOf(billed, page),
    after: priceOf(future, page),
  };
}

export function buildSummaryView(
  page: ModulePage,
  entity: Pick<PortalEntity, "created_at"> | null,
  wallet: EntityPaymentMethod | null,
  today: Date,
  pending: PendingTicks = {},
): SummaryView {
  const cards = page.cards;
  const modules = cards.map((c) => moduleOf(c, today, pending));
  const byCode = new Map(modules.map((m) => [m.code, m]));
  const shown = (card: ModuleCode) => byCode.get(card)!;
  const trialNotice = cards.some(trialing);

  // Today as the API says it, the future as the ticks say it - the API's own when none pends.
  const f = forecast(page, today, pending);
  const { billed, trials, cancelling, future, changing } = f;
  const changedCards = f.changed;
  const money = (n: number) => formatPrice(n, f.currency);

  let panel: SummaryPanel;
  if (!changing) {
    const lines: PlanLine[] =
      billed.length > 0 && isBundleSet(billed, page)
        ? [bundleLine(page)]
        : [...billed.map((c) => line(c, null)), ...trials.map((c) => line(c, "(Free Trial)"))];
    const { price } = priceOf(billed, page);
    panel = {
      kind: "simple",
      lines: lines.length > 0 ? lines : [{ name: NO_MODULE, tone: "none", tag: null }],
      price: money(price),
      greyed: price === 0,
    };
  } else {
    const currentLines: PlanLine[] =
      billed.length > 0 && isBundleSet(billed, page) && cancelling.length === 0
        ? [bundleLine(page), ...trials.map((c) => line(c, "(Free Trial)"))]
        : [
            ...billed.map((c) => line(c, winding(c) ? "(Cancellation in progress)" : "(Active)")),
            ...trials.map((c) => line(c, "(Free Trial)")),
          ];
    const current = f.now;
    const futureLines: PlanLine[] =
      future.length > 0 && isBundleSet(future, page)
        ? [bundleLine(page)]
        : future.map((c) => line(c, future.length === 1 ? "only" : null));
    const futurePrice = f.after;
    // Nothing billing now and nothing after (a confirmed trial unticked - the NX-frames): the
    // current block says it all and there is no future to draw.
    const showFuture = future.length > 0 || billed.length > 0;
    panel = {
      kind: "changing",
      current: {
        heading: "Current Subscription",
        lines:
          currentLines.length > 0 ? currentLines : [{ name: NO_MODULE, tone: "none", tag: null }],
        price: money(current.price),
        struck: current.struck !== null ? money(current.struck) : null,
        note: current.price === 0 && trials.length > 0 ? TRIAL_NO_CHARGE : null,
        greyed: true,
      },
      future: showFuture
        ? {
            heading: "Future Subscription",
            lines:
              futureLines.length > 0
                ? futureLines
                : [{ name: NO_MODULES, tone: "none", tag: null }],
            price: money(futurePrice.price),
            struck: null,
            note: null,
            greyed: false,
          }
        : null,
    };
  }

  const nominated: SavedPaymentMethod | undefined = wallet?.nominated_id
    ? wallet.methods.find((m) => m.id === wallet.nominated_id)
    : undefined;
  const paymentMethod: SummaryPayment | null = nominated
    ? {
        brand: nominated.brand_label || nominated.wallet_label || "Card",
        network: nominated.brand || null,
        last4: nominated.last4,
        label: nominated.last4
          ? `${nominated.brand_label || "Card"} ${nominated.last4}`
          : nominated.label,
      }
    : null;

  const first = changedCards[0];
  const pendingChange: PendingChange | null =
    first && shown(first.code).seam
      ? {
          code: first.code,
          seam: shown(first.code).seam!,
          codes: changedCards.map((c) => c.code),
        }
      : null;

  return {
    modules,
    trialNotice,
    panel,
    paymentMethod,
    footer: rowFooter(entity, page),
    pendingChange,
  };
}

/**
 * The dates of the paragraph under an open row (Figma RV11's footer), for both the summary row
 * and the result row - derived ONCE so the two cannot say different things.
 *
 * The renewal date is the panel's next invoice when the company bills. It does not when the
 * company's only modules are trials: the API withholds `next_invoice` until there is a cycle
 * ("Absent while the entity has only trials", `panel.py`). The day the soonest running trial
 * ends is then the day billing would begin, so that is what the sentence names. A trial already
 * cancelled will not renew and is skipped; a company with nothing started has no date at all,
 * and the sentence is left out.
 */
export function rowFooter(
  entity: Pick<PortalEntity, "created_at"> | null | undefined,
  page: ModulePage | null,
): RowFooterFacts {
  const created = zonedDay(entity?.created_at ?? null, page?.timezone);
  const cards = page?.cards ?? [];
  const { firstChargeOn, renewalOn } = renewalDates(page);
  return {
    createdOn: created ? shortDate(created) : null,
    firstChargeOn,
    renewalOn,
    // A trial confirmed, unconfirmed or unticked: all trial. A paid module (winding down too) or
    // a suspended one beside it keeps the standing terms - there is something paid to end.
    trial:
      cards.some(trialing) &&
      !cards.some((c) => billable(c) || c.subscription_status === "past_due"),
  };
}

/**
 * The footer's dates. A company that bills names the panel's next invoice. One on trials only
 * names when billing starts: the API's `trial_billing` (2026-12-11) when the page model carries
 * it - a subscriber who already has a billing day is charged at the trial's end and then renews
 * on THEIR day, so both dates are named; one never billed renews on the first charge's day, so
 * that one date is. Before the page model lands (or with nobody to bill), the trial's end.
 */
function renewalDates(page: ModulePage | null): {
  firstChargeOn: string | null;
  renewalOn: string | null;
} {
  const invoice = page?.panel?.next_invoice?.date;
  if (invoice) return { firstChargeOn: null, renewalOn: invoice };
  const billing = page?.trial_billing;
  const first = zonedDay(billing?.first_charge, page?.timezone);
  const renews = zonedDay(billing?.renews, page?.timezone);
  if (!first || !renews) return { firstChargeOn: null, renewalOn: nextTrialEnd(page) };
  const monthOn = new Date(
    Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, first.getUTCDate()),
  );
  if (monthOn.getTime() === renews.getTime()) {
    return { firstChargeOn: null, renewalOn: shortDate(first) };
  }
  return { firstChargeOn: shortDate(first), renewalOn: shortDate(renews) };
}

/** The soonest running trial's end, in the same form the API writes `next_invoice.date`. */
function nextTrialEnd(page: ModulePage | null): string | null {
  const days = (page?.cards ?? [])
    // `trialing` stays true for a trial since CANCELLED (the trap `startedTrialResult` documents
    // too) and a cancelled trial renews nothing, so it cannot be the date. A trial with no card
    // will not convert either - it lapses - but the blue ⓘ notice above the panel says so, and
    // excluding it would leave the sentence off exactly the company this fixes.
    .filter((c) => trialing(c) && !c.trial_cancelled)
    .map((c) => zonedDay(c.period_end, page?.timezone))
    .filter((d): d is Date => d !== null)
    .sort((a, b) => a.getTime() - b.getTime());
  // Formatted here rather than taken from the card's `period_end_long`: the API writes that as
  // "5 Aug 2026" (`display.day`) but the fixtures write a full month name, and this sentence
  // has to read like the `next_invoice.date` beside it and the created date above it.
  return days[0] ? shortDate(days[0]) : null;
}

// ---- the company as the list knows it ---------------------------------------------------------

const MODULE_NAME: Record<ModuleCode, string> = {
  PETTY_CASH: "Petty Cash",
  PAYMENT_REQUEST: "Payment Request",
};

function cardFromList(m: PortalModule): ModuleCard {
  const code = m.code as ModuleCode;
  const day = m.date_iso ?? null;
  const card: ModuleCard = {
    code,
    name: m.name || MODULE_NAME[code] || m.code,
    description: "",
    learn_more: null,
    is_subscribed: false,
    trial_eligible: false,
    trial_closing: false,
    trial_expired: false,
    lapsed_long: false,
    has_access: false,
    subscription_status: null,
    can_cancel: false,
    formatted_amount: "",
    currency_code: "",
    billing_interval: "month",
    cancel_at_period_end: false,
    pending_cancel: false,
    trial_cancelled: false,
    formatted_period_end: null,
    period_end_short: null,
    period_end_long: null,
    period_end: null,
    extension_formatted: null,
    access_end_date: null,
    access_end_long: null,
    needs_card: false,
    needs_consent_only: false,
  };
  switch (m.status) {
    case "not_subscribed":
      return { ...card, trial_eligible: true };
    case "trialing":
      return {
        ...card,
        is_subscribed: true,
        has_access: true,
        subscription_status: "trialing",
        period_end: day,
        needs_card: true,
      };
    case "trial_expired":
      return { ...card, trial_expired: true, access_end_date: day };
    case "active":
      return {
        ...card,
        is_subscribed: true,
        has_access: true,
        subscription_status: "active",
        period_end: day,
      };
    case "cancelled":
      return {
        ...card,
        is_subscribed: true,
        has_access: true,
        subscription_status: "active",
        pending_cancel: true,
        cancel_at_period_end: true,
        period_end: day,
        access_end_date: day,
      };
    case "past_due":
      return {
        ...card,
        is_subscribed: true,
        has_access: true,
        subscription_status: "past_due",
        access_end_date: day,
      };
    case "ended":
      // Paid for once and ended (owner, 2026-12-12): Subscription Suspended, never Trial Expired.
      return { ...card, terminated: true, access_end_date: day };
    default:
      return card;
  }
}

/** The company's page model as far as the list's row can tell it - the cards, no money. */
export function pageFromList(entity: PortalEntity): ModulePage {
  return {
    entity_id: entity.entity_id,
    entity_name: entity.entity_name,
    cards: entity.modules.map(cardFromList),
    can_manage_modules: true,
    // The list row cannot tell; the company page answers it. True keeps the CTAs as
    // they were before a subscriber was something to be missing.
    has_subscriber: true,
    payer: null,
    viewer: { name: "", initials: "" },
    next_payment_date: null,
    summary: null,
    panel: null,
  };
}

/** Flip one module's tick: undone when it is already pending, otherwise the opposite of today's. */
export function toggleTick(pending: PendingTicks, card: ModuleCard): PendingTicks {
  const own = tickOf(card);
  if (own.tick === "start_trial") return pending;
  if (card.code in pending) {
    const next = { ...pending };
    delete next[card.code];
    return next;
  }
  return { ...pending, [card.code]: own.tick !== "ticked" };
}
