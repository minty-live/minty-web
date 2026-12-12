/**
 * What a module card SHOWS, derived from what the API SAYS about it.
 *
 * The Figma page (file 43YI3MYtTfX5Xzz6dRoRuT, section "03 · Settings › Module") draws six
 * states of the page; each card is in one of six states and carries one call to action. This
 * module is the one place that reads Flask's card flags (`api/moduleSettings.ts`, `ModuleCard`)
 * and turns them into that vocabulary, so the components render a `ModuleView` and never a
 * card. Pure: takes `today` so the tests are deterministic.
 *
 * Precedence, first match wins (the order matters where flags overlap - a past-due module can
 * also carry `pending_cancel`; a trial unticked (`trial_cancelled`) carries it too and is still
 * a trial - it reads `trialing`/`needs_activation`, never `pending_cancel`, owner 2026-11-10):
 *
 *   past_due        "Subscription Suspended"             Reactivate Subscription (filled)
 *   pending_cancel  "Cancellation pending / Ends in N"   Resume Subscription     (filled)
 *   needs_activation the trialing line, unchanged         Activate Subscription   (outline)
 *   trialing        "Trial / N days remaining" (red, 7 days or fewer)
 *                   "Trial Active / N days remaining" (black, more)
 *                                                        Manage Subscription     (outline)
 *   active          "Currently Active"                   Manage Subscription     (outline)
 *   terminated      "Subscription Suspended"             Reactivate Subscription (filled)
 *   trial_eligible  "Get Started / 30 days trial…"       Start Free Trial        (filled)
 *   expired         "Trial Expired"                      Activate Subscription   (outline)
 *
 * `terminated` (the owner, 2026-12-12) is an ENDED PAID module - its past-due window ran out, or
 * the days its own cancellation bought did. It reads "Subscription Suspended", as past-due does,
 * on every page (owner, 2026-12-12); "Trial Expired" is only a trial that was never paid. It
 * used to fall through to "Trial Expired", whose Activate the API refused. Its Reactivate is a different act from past-due's: one invoice for
 * the unpaid past-due days and the new period (`reactivate`), not a retry of the failed one.
 *
 * Manage and Activate Subscription are outlined, every other CTA solid (the user, 2026-12-11).
 *
 * `needs_activation` is a module that HAS a trial or subscription on a company with no
 * SUBSCRIBER: a trial is started by any admin and commits nobody, so the company gets a payer
 * only when someone confirms billing on a billing account. It deliberately sits BELOW
 * `trial_eligible` in that it never reaches a card that could still start a trial - the two
 * are mutually exclusive on one card, and "Start Free Trial" stays the first thing a module
 * with no trial offers. Its status line is `trialing`'s, verbatim: only the button differs.
 *
 * A trial that is closing (`trial_closing`) is still a trial here: it is the access gate that
 * ends a trial, never the date (Minty's `subscription-restart-screen` note).
 */

import { daysFromToday } from "@/lib/calendarDays";

import type { ModuleCard, ModuleCode } from "@/features/subscription/api/moduleSettings";

export type ModuleState =
  | "past_due"
  | "pending_cancel"
  | "needs_activation"
  | "trialing"
  | "active"
  | "terminated"
  | "trial_eligible"
  | "expired";

/** What the CTA does; the hook maps each to a handler, the component to a label and a look. */
export type ModuleCtaKind =
  | "reactivate"
  | "reactivate_ended"
  | "resume"
  | "manage"
  | "start_trial"
  | "activate"
  | "activate_trial";

export type ModuleCtaVariant = "filled" | "outline";

export type ModuleCta = { kind: ModuleCtaKind; label: string; variant: ModuleCtaVariant };

export type ModuleStatusLine = {
  /** The small first line ("Trial", "Cancellation pending", "Get Started"); absent for one-liners. */
  eyebrow?: string;
  /** The line that carries the state ("3 days remaining", "Currently Active"). */
  text: string;
  /** Which colour the design gives the text line (`plain` is black). */
  tone: "accent" | "teal" | "muted" | "info" | "plain";
};

export type ModuleView = {
  code: ModuleCode;
  name: string;
  description: string;
  state: ModuleState;
  /** The card's look: live (the teal gradient frame) or inactive (the grey frame). */
  live: boolean;
  status: ModuleStatusLine;
  /** Days until the period or access ends, where the state names one; else null. */
  daysRemaining: number | null;
  cta: ModuleCta;
};

const CTA: Record<ModuleState, ModuleCta> = {
  past_due: { kind: "reactivate", label: "Reactivate Subscription", variant: "filled" },
  pending_cancel: { kind: "resume", label: "Resume Subscription", variant: "filled" },
  needs_activation: { kind: "activate_trial", label: "Activate Subscription", variant: "outline" },
  trialing: { kind: "manage", label: "Manage Subscription", variant: "outline" },
  active: { kind: "manage", label: "Manage Subscription", variant: "outline" },
  terminated: { kind: "reactivate_ended", label: "Reactivate Subscription", variant: "filled" },
  trial_eligible: { kind: "start_trial", label: "Start Free Trial", variant: "filled" },
  expired: { kind: "activate", label: "Activate Subscription", variant: "outline" },
};

/** Free trials are thirty days (`billing_policy.TRIAL_DAYS`); the eligible card says so. */
export const TRIAL_DAYS = 30;

/**
 * A trial with this many days or fewer left is drawn as urgent (frame 03-B: "Trial" over a
 * red count); with more it is "Trial Active" over a black count.
 */
export const TRIAL_URGENT_DAYS = 7;

/**
 * Whole days from `today` to the day part of `until`, floored at zero (`daysFromToday`, which
 * the select-company list shares, is the count itself).
 */
export function daysUntil(until: string | null | undefined, today: Date): number | null {
  const days = daysFromToday(until, today);
  return days === null ? null : Math.max(0, days);
}

/** "1 day" / "N days". */
export function daysPhrase(days: number): string {
  return days === 1 ? "1 day" : `${days} days`;
}

export function daysLabel(days: number): string {
  return `${daysPhrase(days)} remaining`;
}

/**
 * `hasSubscriber` is the page's `has_subscriber`, defaulting to `true` so a caller that has
 * not got the page model behaves exactly as before. It only reaches a card that already has a
 * trial or subscription: nothing about a module you could still start a trial on changes.
 */
export function moduleState(card: ModuleCard, hasSubscriber = true): ModuleState {
  if (card.subscription_status === "past_due") return "past_due";
  // A trial that will not continue on a paid plan is still a trial (owner, 2026-11-10): the
  // API's "won't convert" phase also raises `pending_cancel` / `cancel_at_period_end`, but a
  // trial has no paid period to run out, so it is never "Cancellation pending".
  if (card.subscription_status === "trialing" && card.trial_cancelled) {
    return hasSubscriber ? "trialing" : "needs_activation";
  }
  if (card.pending_cancel || card.cancel_at_period_end) return "pending_cancel";
  if (card.subscription_status === "trialing") {
    return hasSubscriber ? "trialing" : "needs_activation";
  }
  if (card.subscription_status === "active") return "active";
  if (card.terminated) return "terminated";
  if (card.trial_eligible) return "trial_eligible";
  return "expired";
}

export function resolveModuleState(
  card: ModuleCard,
  today: Date,
  hasSubscriber = true,
): ModuleView {
  const state = moduleState(card, hasSubscriber);
  let daysRemaining: number | null = null;
  let status: ModuleStatusLine;

  switch (state) {
    case "past_due":
      status = { text: "Subscription Suspended", tone: "muted" };
      break;
    case "pending_cancel":
      daysRemaining = daysUntil(card.access_end_date ?? card.period_end, today);
      status = {
        eyebrow: "Cancellation pending",
        text: daysRemaining === null ? "Ending soon" : `Ends in ${daysPhrase(daysRemaining)}`,
        tone: "accent",
      };
      break;
    // The same line for both: a trial nobody has confirmed is still a trial, with the
    // same days left. Only the button under the card differs.
    case "needs_activation":
    case "trialing":
      daysRemaining = daysUntil(card.period_end, today);
      status =
        daysRemaining === null || daysRemaining <= TRIAL_URGENT_DAYS
          ? {
              eyebrow: "Trial",
              text: daysRemaining === null ? "Active" : daysLabel(daysRemaining),
              tone: "accent",
            }
          : { eyebrow: "Trial Active", text: daysLabel(daysRemaining), tone: "plain" };
      break;
    case "active":
      status = { text: "Currently Active", tone: "teal" };
      break;
    case "terminated":
      status = { text: "Subscription Suspended", tone: "muted" };
      break;
    case "trial_eligible":
      status = { eyebrow: "Get Started", text: `${TRIAL_DAYS} days trial available`, tone: "info" };
      break;
    case "expired":
      status = { text: "Trial Expired", tone: "muted" };
      break;
  }

  return {
    code: card.code,
    name: card.name,
    description: card.description,
    state,
    live:
      state === "pending_cancel" ||
      state === "needs_activation" ||
      state === "trialing" ||
      state === "active",
    status,
    daysRemaining,
    cta: CTA[state],
  };
}

/**
 * The CTAs that act on the COMPANY rather than on one module, so two of them side by side would
 * be the same button twice. `manage` opens the company's row; `activate_trial` confirms billing
 * for the company, which stamps every one of its module rows at once (the user, 2026-10-08:
 * "when both modules are active it should only have 1 activate subscription"). `reactivate`
 * settles the company's failed payment, so two suspended cards show it once (the user,
 * 2026-12-11), ticking every suspended module on the list's row; `reactivate_ended` likewise
 * restarts every ended module on one invoice (2026-12-12).
 */
const COMPANY_WIDE: ReadonlySet<ModuleCtaKind> = new Set<ModuleCtaKind>([
  "manage",
  "activate_trial",
  "reactivate",
  "reactivate_ended",
]);

/**
 * Frames 03-B and 03-C: when every card carries the SAME company-wide CTA, the page draws it
 * once, centred between the cards, instead of once per card. Returns that shared CTA, or null
 * when the cards keep their own - which the per-MODULE CTAs always do, since Start Free Trial
 * on Petty Cash is a different act from Start Free Trial on Payment Request.
 */
export function sharedCta(views: ModuleView[]): ModuleCta | null {
  if (views.length < 2) return null;
  const [first, ...rest] = views;
  if (!COMPANY_WIDE.has(first.cta.kind)) return null;
  return rest.every((v) => v.cta.kind === first.cta.kind && v.cta.variant === first.cta.variant)
    ? first.cta
    : null;
}

/** The page banner (frame 03-F) shows when any module is suspended. */
export function paymentFailed(views: ModuleView[]): boolean {
  return views.some((v) => v.state === "past_due");
}
