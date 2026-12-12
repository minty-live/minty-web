/**
 * The module settings page of one company: one page model and thirteen actions.
 *
 * `GET  /api/entities/{id}/modules`            the page model
 * `POST /api/entities/{id}/modules/{action}`    one of ModuleAction, JSON body per action
 *
 * Company-scoped: every call sends `X-Entity-Id` (the token may be unscoped when the page is
 * reached from the portal). minty-subscription-api's `billing/tests/test_contract.py` pins the same
 * thirteen names. NONE of them hands the browser to Stripe (the user, 2026-10-01): the actions that
 * did - `checkout`, `payment-method`, `manage-billing`, `checkout-complete`, `confirm-billing`
 * and the company-scoped `payment-methods*` - are gone. A card is only ever added through a
 * billing account, in the app (`AccountSheet`), and a company is billed to its account's card.
 *
 * The card is Flask's card dict verbatim (`blueprints/subscription/services/cards.py`, the
 * step-3 API emits the same keys); the page model adds `viewer` (the person looking, for the
 * header's initials) and keeps `summary` / `panel` / `consent_takeover` opaque until the screens
 * that read them (the Manage Subscription flow) are built. Bodies and answers of the actions
 * the page calls are typed here; the rest are typed when their screen lands.
 */

import { apiFetch } from "@/lib/apiClient";

export const MODULE_ACTIONS = [
  "authorize-billing",
  "activate-subscription",
  "restart-quote",
  "restart-billing",
  "start-trial",
  "resume-preview",
  "subscribe-preview",
  "cancel-preview",
  "retry-payment",
  "cancel",
  "renew",
  "reactivate-quote",
  "reactivate",
] as const;

export type ModuleAction = (typeof MODULE_ACTIONS)[number];

export type ModuleCode = "PETTY_CASH" | "PAYMENT_REQUEST";

/** Flask's `subscription_status` on a card: the phase the page reasons about, or none. */
export type ModuleSubscriptionStatus = "trialing" | "active" | "past_due" | null;

/** One module's card, as the page model lists it (Flask's `get_module_cards` dict). */
export type ModuleCard = {
  code: ModuleCode;
  name: string;
  description: string;
  learn_more: string | null;
  is_subscribed: boolean;
  trial_eligible: boolean;
  trial_closing: boolean;
  trial_expired: boolean;
  lapsed_long: boolean;
  has_access: boolean;
  subscription_status: ModuleSubscriptionStatus;
  can_cancel: boolean;
  /** The monthly price in MAJOR units as the API's decimal string ("280"); `formatted_amount` is its "280.00". */
  amount?: string;
  formatted_amount: string;
  currency_code: string;
  billing_interval: string;
  cancel_at_period_end: boolean;
  pending_cancel: boolean;
  trial_cancelled: boolean;
  formatted_period_end: string | null;
  period_end_short: string | null;
  period_end_long: string | null;
  /** ISO datetime; the day the trial or paid period ends. */
  period_end: string | null;
  extension_formatted: string | null;
  /** ISO date; when access actually stops (cancellation, past-due grace). */
  access_end_date: string | null;
  access_end_long: string | null;
  needs_card: boolean;
  needs_consent_only: boolean;
  /** A running trial THIS module was confirmed to continue after (ticked and activated; the
   *  owner, 2026-12-11) - per module, never the company's consent. Absent from an older API. */
  trial_confirmed?: boolean;
  /** What the trial-end job will do: confirmed, consent standing, and a card. */
  will_convert?: boolean;
  /**
   * An ENDED paid module (the owner, 2026-12-12): terminated when its past-due window ran out,
   * or when the days its own cancellation bought ran out. "Subscription Suspended", with
   * Reactivate Subscription (`reactivateModules`). Absent from an older API.
   */
  terminated?: boolean;
  /**
   * The unpaid past-due days reactivating it will charge, in minor units (0 = none). Also set
   * on a paid module whose cancellation is still pending: Resume then goes the quoted
   * reactivate way (`tickOf`), paying them.
   */
  arrears_owed?: number;
};

export type ModulePage = {
  entity_id: string;
  /** The company's name as the API holds it; "" when it has none recorded. */
  entity_name: string;
  cards: ModuleCard[];
  /** Admin AND the payer (or no payer yet) - whether the CTAs render at all. */
  can_manage_modules: boolean;
  /**
   * Whether the company has a SUBSCRIBER at all. A trial is started by any admin and
   * establishes no payer, so a running trial on `false` offers "Activate Subscription"
   * where a confirmed one offers "Manage Subscription". `payer` cannot answer this: it is
   * null both when nobody pays and when the viewer is the one who does.
   */
  has_subscriber: boolean;
  /**
   * Whether anyone holds the subscription at all (owner, 2026-11-13): false = no subscriber
   * assigned yet, so nobody may change it. Absent on an older answer, which means "set".
   */
  subscriber_set?: boolean;
  /**
   * Who holds this company's subscription when it is not the viewer - the payer, or before
   * billing is confirmed its designated subscriber (its creator); named in the notice.
   */
  payer: { user_id: string; name: string; email: string } | null;
  /** The person looking, for the header. */
  viewer: { name: string; initials: string };
  next_payment_date: string | null;
  /** The catalogue's money, as `get_subscription_summary` builds it (the keys the summary reads). */
  summary?: ModuleSummary | null;
  /** The "Your subscription" panel model (`build_subscription_panel`); the keys the summary reads. */
  panel?: ModulePanel | null;
  consent_takeover?: unknown;
  /**
   * While the company has only trials (the panel then names no next invoice): the first charge,
   * at the soonest running trial's end, and the renewal after it - the subscriber's own billing
   * day when they have one. Null when nobody would be billed; absent on an older answer.
   */
  /** The company's IANA zone: every date on this page is on its calendar (2026-12-11). Absent
   *  from an older API, read as UTC. */
  timezone?: string;
  trial_billing?: {
    first_charge: string;
    first_charge_on: string;
    renews: string;
    renews_on: string;
  } | null;
  /** "Future Subscription" as the API bills it (the owner, 2026-12-11): the modules billed going
   *  forward - paid ones not cancelling, trials that will convert. Absent from an older API. */
  future?: { codes: ModuleCode[]; amount: number; currency: string | null; from: string | null };
};

/**
 * What the Subscription Summary (Figma 05·A) reads of the API's `summary`: the currency - its
 * ISO code in both `currency_code` and `currency` ("HKD"; the API wrote a symbol in `currency`
 * before the owner's one money rule of 2026-10-21, so the code field is read first), the
 * bundle - its price in MAJOR units as a decimal string ("400"), the codes it covers and its
 * name (`Super Minty`, the API's; the design writes "SuperMinty"). Everything else the API puts
 * beside these stays opaque.
 */
export type ModuleSummary = {
  currency: string;
  currency_code: string | null;
  bundle_amount: string;
  bundle_amount_formatted: string;
  bundle_codes: ModuleCode[];
  bundle_name: string;
  [key: string]: unknown;
};

/** The two things the summary's footer reads of the panel. */
export type ModulePanel = {
  /** {date "6 Oct 2026", amount "HKD 280", overdue, includes_extension}, or null when nothing bills. */
  next_invoice: {
    date: string;
    amount: string;
    overdue: boolean;
    includes_extension: boolean;
  } | null;
  total: string;
  [key: string]: unknown;
};

function base(entityId: string): string {
  return `/api/entities/${encodeURIComponent(entityId)}/modules`;
}

export function getModulePage(entityId: string): Promise<ModulePage> {
  return apiFetch<ModulePage>(base(entityId), { entityId });
}

export function postModuleAction<T = unknown>(
  entityId: string,
  action: ModuleAction,
  body: Record<string, unknown> = {},
): Promise<T> {
  return apiFetch<T>(`${base(entityId)}/${action}`, { method: "POST", entityId, json: body });
}

/** `start-trial`: opens the free trial of one module; the answer names what is enabled now. */
export function startTrial(
  entityId: string,
  code: ModuleCode,
): Promise<{ modules: Record<string, boolean> }> {
  return postModuleAction(entityId, "start-trial", { codes: [code] });
}

// ---- the changes the open row confirms (Figma 05·B → 05·C) ---------------------------------

/**
 * `cancel`: one module stops at its access end (a paid one under the prorated rule, a trial at
 * once). `reason` is the person's own words from the cancellation dialog (required there for a
 * paid cancellation; a trial stop has none) - sent only
 * when something was typed; the API trims it and records it in the audit log.
 */
export function cancelModule(
  entityId: string,
  code: ModuleCode,
  reason?: string,
): Promise<{ ok: true; access_until: string | null }> {
  return postModuleAction(entityId, "cancel", reason?.trim() ? { code, reason } : { code });
}

/**
 * `renew`: a module scheduled to cancel carries on. `confirm` says the person saw the price and
 * billing date (the summary's Confirm): a cancelled PAID module is refused 409 without it (the
 * owner, 2026-12-11), and the API records that module's new consent.
 */
export function renewModule(entityId: string, code: ModuleCode): Promise<{ ok: true }> {
  return postModuleAction(entityId, "renew", { code, confirm: true });
}

/** `retry-payment`: collect a suspended company's outstanding invoice now; `ok` says whether it settled. */
export function retryPayment(
  entityId: string,
): Promise<{ ok: boolean; status: string; message: string }> {
  return postModuleAction(entityId, "retry-payment");
}

/**
 * `restart-billing`: buy back lapsed trials - THIS CHARGES the card of the company's billing
 * account. A 402 "Choose a card before restarting billing." when the company has no card
 * nominated; any other 402 is the bank's decline.
 */
export function restartBilling(
  entityId: string,
  codes: ModuleCode[],
): Promise<{ ok?: true; restarted?: ModuleCode[] }> {
  return postModuleAction(entityId, "restart-billing", { codes });
}

/**
 * `authorize-billing`: confirm the named running trials, ONE MODULE AT A TIME, so those - and
 * only those - convert at term end (the owner, 2026-12-11). Nothing is charged.
 */
export function authorizeBilling(entityId: string, codes: ModuleCode[]): Promise<{ ok: true }> {
  return postModuleAction(entityId, "authorize-billing", { codes });
}

/**
 * `activate-subscription`: confirm a started trial, which is what gives the company its
 * SUBSCRIBER. `account` places it on one of the caller's billing accounts in the same
 * request, so a chosen account and the payer it was chosen for cannot be left half-written.
 *
 * `charged` says which of the two the API did, and WHETHER is the API's to decide, not ours.
 * Passing no `codes` confirms and never charges, which is what a still-running trial wants: a
 * company can have one module trialling and another lapsed, and confirming the first must not
 * buy back the second. `codes` names the lapsed modules to buy back, and the API still refuses
 * (422) any it will not restart.
 *
 * A 402 "Choose a billing account…" / "Choose a card…" asks the picker again; any other 402 is
 * the bank's decline. 409 means somebody else activated first.
 */
export function activateSubscription(
  entityId: string,
  accountId: string,
  codes?: ModuleCode[],
): Promise<{ ok: true; charged: boolean; restarted?: ModuleCode[] }> {
  return postModuleAction(entityId, "activate-subscription", {
    account: accountId,
    ...(codes?.length ? { codes } : {}),
  });
}

// ---- reactivating an ended paid module (the owner, 2026-12-12) ------------------------------

/** One line of the reactivation invoice: the unpaid days, or the new period (or a credit). */
export type ReactivationLine = {
  kind: "unpaid_days" | "new_period" | "credit";
  product: string;
  /** ISO datetimes: the days the line pays for. */
  period_start: string | null;
  period_end: string | null;
  /** Minor units; `amount_formatted` is the plain number ("135.48"), without the code. */
  amount: number;
  amount_formatted: string;
};

/** `reactivate-quote`: what reactivating ended paid modules charges, line by line. Reads only. */
export type ReactivationQuote = {
  codes: ModuleCode[];
  currency: string;
  lines: ReactivationLine[];
  total: number;
  total_formatted: string;
  /** ISO datetime: the next billing date, which the new period runs to. */
  next_billing_date: string;
  monthly: number | null;
  monthly_formatted: string | null;
  label: string | null;
  needs_consent: boolean;
  card: string | null;
};

export function reactivationQuote(
  entityId: string,
  codes: ModuleCode[],
): Promise<ReactivationQuote> {
  return postModuleAction(entityId, "reactivate-quote", { codes });
}

/**
 * `reactivate`: start ended paid modules again - THIS CHARGES one invoice on the company's card:
 * the unpaid past-due days and the new period to the next billing date. `confirm` says the
 * person saw the quote. A 402 "Choose a card before reactivating …" when the company has no card
 * nominated; any other 402 is the bank's decline.
 */
export function reactivateModules(
  entityId: string,
  codes: ModuleCode[],
): Promise<{ ok: true; reactivated: ModuleCode[]; charged: ReactivationQuote }> {
  return postModuleAction(entityId, "reactivate", { codes, confirm: true });
}
