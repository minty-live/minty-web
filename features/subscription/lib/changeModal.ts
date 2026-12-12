/**
 * What the confirmation ASKS before a change is applied - Figma section 06 ("Confirm modals —
 * every button that costs money asks first, and names the module"). One modal per pending
 * screen of 05·B, because the sentence depends on what each module is doing; the section's
 * frames (PU/PV/PW + the 05·B frame they follow) reduce to seven shapes, read off the ticks:
 *
 * - a removal beside an addition → "Subscription Changes" (C-01): what leaves and what arrives;
 * - a removal leaving nothing ticked → "Cancel Subscription?" (B-06), the red button;
 * - a removal while the other module stays → "Remove <Module>?" (B-05), the orange button;
 * - a confirmed TRIAL unticked → "Stop <Module> after the trial?" (owner, 2026-11-10): the trial
 *   runs on and only stops continuing on a paid plan, so it never says cancel or remove, and a
 *   trial removed beside an addition gets that sentence in "Subscription Changes" too;
 * - additions leaving both ticked → "You have unlocked <bundle>" (B-07);
 * - one addition: a trial confirmed or an expired trial bought back → "Activate <Module>"
 *   (B-01); a cancellation resumed → "Continue <Module>" (B-04), for an unticked trial ticked
 *   again "…will continue on a paid plan when its trial ends"; a suspension reactivated →
 *   "Reactivating <Module>" (B-03), and so is an ENDED paid module started again (a past-due
 *   termination or a cancellation that ran out) - once paid, after its quote.
 *
 * An ended paid module is the one change that is QUOTED before the Billing Accounts sheet:
 * `reactivationQuoteModal` names the unpaid past-due days, the new period to the unchanged next
 * billing date and the total charged today (minty-subscription-api's `reactivate-quote`).
 *
 * (B-02, the free trial, is the list's own Start Trial dialog, 04-G.) The copy is the design's;
 * "another 30 days" is the prorated rule's floor (access until the later of the period end and
 * thirty days out), and the result screen then names the exact day. Pure.
 *
 * The ⋮'s items (section 05·D, "Other options — the entity panel ⋮") are the same ticks:
 * `menuCodes` names the modules Cancel subscription unticks (every ACTIVE one) or Reactivate
 * ticks (every one that is not - a trial running or expired, a cancellation pending, a
 * suspension; a module never started has no tick, its Start Free Trial button is on the row),
 * and the same modal asks.
 *
 * Copied to minty-payment-request-web at the same path and ported to Flask (Minty `static/js/minty_dialog.js` + `static/css/minty_dialog.css`) - change all three.
 */

import { formatMoney } from "@minty/shared/money";
import type {
  ModuleCard,
  ModuleCode,
  ModulePage,
  ReactivationLine,
  ReactivationQuote,
} from "@/features/subscription/api/moduleSettings";
import type { ConfirmTone, ModalImage } from "@/components/ui/ConfirmDialog";
import type { ModuleRef, ResultPart } from "@/features/subscription/lib/changeResult";
import {
  billable,
  longDate,
  tickOf,
  trialing,
  zonedDay,
  winding,
  type PendingTicks,
  type PlanTone,
} from "@/features/subscription/lib/subscriptionSummary";

export type ModalKind =
  | "activate"
  | "reactivate"
  | "reactivate_quote"
  | "continue"
  | "remove"
  | "cancel_subscription"
  | "trial_stop"
  | "bundle"
  | "changes";

export type ChangeModal = {
  kind: ModalKind;
  /** "Remove" + Petty Cash (in its colour) + "?"; "You have unlocked" + the bundle (teal). */
  title: { lead: string; module: ModuleRef | null; tail: string };
  image: ModalImage;
  paragraphs: ResultPart[][];
  confirmLabel: string;
  confirmTone: ConfirmTone;
};

export const CONFIRM = "Confirm";
export const CONFIRM_CHANGE = "Confirm Change";
export const CONFIRM_CHANGES = "Confirm Changes";
export const CONFIRM_CANCELLATION = "Confirm Cancellation";
export const GO_BACK = "Go back";

const TONE: Record<ModuleCode, PlanTone> = { PETTY_CASH: "petty", PAYMENT_REQUEST: "payment" };

function ref(card: ModuleCard): ModuleRef {
  return { code: card.code, name: card.name, tone: TONE[card.code] ?? "none" };
}

const plain = (text: string): ResultPart => ({ text, style: "plain" });
const strong = (text: string): ResultPart => ({ text, style: "strong" });
const named = (m: ModuleRef): ResultPart => ({ text: m.name, style: m.tone });

/** The day a trial's free days end ("13 November 2026"), or null when the card names none. */
function trialEnds(card: ModuleCard, zone: string | undefined): string | null {
  const day = zonedDay(card.period_end, zone);
  return day ? longDate(day) : null;
}

/**
 * Confirmed trials unticked, nothing else changing (owner, 2026-11-10): the trial keeps running
 * and only stops continuing on a paid plan, so the question names the trial's end and how to
 * undo it - never cancel, remove or the red button.
 */
function trialStop(cards: ModuleCard[], zone: string | undefined): ChangeModal {
  const paragraphs = cards.map((card) => {
    const end = trialEnds(card, zone);
    return [
      named(ref(card)),
      plain(
        end
          ? ` stays free until ${end}, and you can keep using it until then.`
          : " stays free until its trial ends, and you can keep using it until then.",
      ),
    ];
  });
  const only = cards.length === 1 ? cards[0] : null;
  const end = only ? trialEnds(only, zone) : null;
  paragraphs.push([
    plain(
      only
        ? `It won't continue on a paid plan after that. Tick it again before ${end ?? "then"} to keep it.`
        : "They won't continue on a paid plan after that. Tick one again before its trial ends to keep it.",
    ),
  ]);
  return {
    kind: "trial_stop",
    title: only
      ? { lead: "Stop", module: ref(only), tail: " after the trial?" }
      : { lead: "Stop after the trial?", module: null, tail: "" },
    image: "surprised",
    paragraphs,
    confirmLabel: CONFIRM_CHANGE,
    confirmTone: "orange",
  };
}

/** The modules a ⋮ item changes (05·D): Cancel subscription unticks every ACTIVE module … */
export function menuCodes(
  page: ModulePage,
  item: "cancel_subscription" | "reactivate",
): ModuleCode[] {
  if (item === "cancel_subscription") {
    return page.cards.filter((c) => billable(c) && !winding(c)).map((c) => c.code);
  }
  // … Reactivate ticks every module that is not, and has a tick to give.
  return page.cards.filter((c) => tickOf(c).tick === "unticked").map((c) => c.code);
}

/** The ticks that flip the modules named: each to the opposite of what the API says. */
export function ticksFor(page: ModulePage, codes: ModuleCode[]): PendingTicks {
  const pending: PendingTicks = {};
  for (const code of codes) {
    const card = page.cards.find((c) => c.code === code);
    if (!card) continue;
    const own = tickOf(card);
    if (own.tick === "start_trial") continue;
    pending[code] = own.tick !== "ticked";
  }
  return pending;
}

/** The modal for the change the ticks describe: the cards changed, by code. */
export function buildChangeModal(page: ModulePage, codes: ModuleCode[]): ChangeModal | null {
  const changed = codes
    .map((code) => page.cards.find((c) => c.code === code))
    .filter((c): c is ModuleCard => c !== undefined)
    .map((card) => ({ card, ...tickOf(card) }))
    .filter((c) => c.seam !== null);
  if (changed.length === 0) return null;

  const removed = changed.filter((c) => c.seam === "cancel");
  const added = changed.filter((c) => c.seam !== "cancel");
  // A trial "removed" is a confirmed trial unticked: it keeps running, it just won't continue.
  const removedPaid = removed.filter((c) => !trialing(c.card));
  // Ticked once the change is made: every card's own tick, flipped where it changed.
  const changedCodes = new Set(changed.map((c) => c.card.code));
  const tickedAfter = page.cards.filter((card) => {
    const own = tickOf(card).tick === "ticked";
    return changedCodes.has(card.code) ? !own : own;
  });

  if (removed.length > 0 && added.length > 0) {
    const paragraph: ResultPart[] = [];
    for (const r of removed) {
      if (trialing(r.card)) {
        const end = trialEnds(r.card, page.timezone);
        paragraph.push(
          named(ref(r.card)),
          plain(
            end
              ? ` will stay free until ${end} and won't continue after that. `
              : " will stay free until its trial ends and won't continue after that. ",
          ),
        );
        continue;
      }
      paragraph.push(
        named(ref(r.card)),
        plain(" will be "),
        strong("removed"),
        plain(". You'll continue to have access for another 30 days. "),
      );
    }
    for (const a of added) {
      paragraph.push(
        named(ref(a.card)),
        plain(" will be "),
        strong("added"),
        plain(". You'll have access immediately."),
      );
    }
    return {
      kind: "changes",
      title: { lead: "Subscription Changes", module: null, tail: "" },
      image: "surprised",
      paragraphs: [paragraph],
      confirmLabel: CONFIRM_CHANGES,
      confirmTone: "orange",
    };
  }

  if (removed.length > 0) {
    if (removedPaid.length === 0)
      return trialStop(
        removed.map((c) => c.card),
        page.timezone,
      );
    if (tickedAfter.length === 0) {
      return {
        kind: "cancel_subscription",
        title: { lead: "Cancel Subscription?", module: null, tail: "" },
        image: "sad",
        paragraphs: [
          [plain("No modules are selected.")],
          [plain("Your Minty subscription will be cancelled after 30 days.")],
        ],
        confirmLabel: CONFIRM_CANCELLATION,
        confirmTone: "red",
      };
    }
    const m = ref(removedPaid[0].card);
    return {
      kind: "remove",
      title: { lead: "Remove", module: m, tail: "?" },
      image: "surprised",
      paragraphs: [
        [plain(`You've chosen to remove ${m.name}. You'll still have access for another 30 days.`)],
        [
          plain(
            "Your other module will stay active, and your subscription fee will be updated accordingly.",
          ),
        ],
      ],
      confirmLabel: CONFIRM_CHANGE,
      confirmTone: "orange",
    };
  }

  if (tickedAfter.length >= 2 && page.cards.length >= 2) {
    const bundle = page.summary?.bundle_name || "Super Minty";
    return {
      kind: "bundle",
      title: {
        lead: "You have unlocked",
        module: { code: "PETTY_CASH", name: bundle, tone: "bundle" },
        tail: "",
      },
      image: "super",
      paragraphs: [
        [plain("You’ve activated both modules.")],
        [plain("Enjoy bundled pricing and access to all available modules.")],
      ],
      confirmLabel: CONFIRM,
      confirmTone: "teal",
    };
  }

  const only = added[0];
  const m = ref(only.card);
  switch (only.seam) {
    case "resume": {
      if (only.card.trial_cancelled) {
        const end = trialEnds(only.card, page.timezone);
        return {
          kind: "continue",
          title: { lead: "Continue", module: m, tail: "" },
          image: "celebrating",
          paragraphs: [
            [
              plain(
                end
                  ? `${m.name} will continue on a paid plan when its trial ends on ${end}.`
                  : `${m.name} will continue on a paid plan when its trial ends.`,
              ),
            ],
          ],
          confirmLabel: CONFIRM,
          confirmTone: "teal",
        };
      }
      return {
        kind: "continue",
        title: { lead: "Continue", module: m, tail: "" },
        image: "celebrating",
        paragraphs: [
          [plain(`${m.name} will remain in your subscription.`)],
          [plain("Your scheduled cancellation will be removed.")],
        ],
        confirmLabel: CONFIRM,
        confirmTone: "teal",
      };
    }
    case "reactivate":
    case "reactivate_ended":
      return {
        kind: "reactivate",
        title: { lead: "Reactivating", module: m, tail: "" },
        image: "celebrating",
        paragraphs: [
          [plain(`${m.name} will be reactivated.`)],
          [plain("Your subscription billing will resume.")],
        ],
        confirmLabel: CONFIRM,
        confirmTone: "teal",
      };
    default:
      return {
        kind: "activate",
        title: { lead: "Activate", module: m, tail: "" },
        image: "celebrating",
        paragraphs: [[plain(`You've chosen to activate ${m.name}.`)]],
        confirmLabel: CONFIRM,
        confirmTone: "teal",
      };
  }
}

const QUOTE_LINE: Record<ReactivationLine["kind"], string> = {
  unpaid_days: "Unpaid days",
  new_period: "New period",
  credit: "Credit",
};

/**
 * What reactivating ended paid modules charges, asked BEFORE the Billing Accounts sheet: one
 * paragraph per invoice line ("Unpaid days: 15 January 2027 to 30 January 2027 - HKD 135.48"),
 * the total charged today, and the next billing date, which does not move. Billed amounts keep
 * their cents (`formatMoney`). Null when the quote names no card the page has.
 */
export function reactivationQuoteModal(
  page: ModulePage,
  quote: ReactivationQuote,
): ChangeModal | null {
  const cards = quote.codes
    .map((code) => page.cards.find((c) => c.code === code))
    .filter((c): c is ModuleCard => c !== undefined);
  if (cards.length === 0) return null;
  const day = (value: string | null) => {
    const d = zonedDay(value, page.timezone);
    return d ? longDate(d) : null;
  };
  const money = (amount: string) => formatMoney(amount, quote.currency);
  const paragraphs: ResultPart[][] = quote.lines.map((line) => {
    const start = day(line.period_start);
    const end = day(line.period_end);
    const span = start && end ? `${start} to ${end}` : null;
    return [
      strong(`${QUOTE_LINE[line.kind]}:`),
      plain(
        span ? ` ${span} - ${money(line.amount_formatted)}` : ` ${money(line.amount_formatted)}`,
      ),
    ];
  });
  paragraphs.push([strong("Total today:"), plain(` ${money(quote.total_formatted)}`)]);
  const next = day(quote.next_billing_date);
  if (next) paragraphs.push([plain(`Your next billing date stays ${next}.`)]);
  const only = cards.length === 1 ? cards[0] : null;
  return {
    kind: "reactivate_quote",
    title: only
      ? { lead: "Reactivate", module: ref(only), tail: "" }
      : { lead: "Reactivate Subscription", module: null, tail: "" },
    image: "surprised",
    paragraphs,
    confirmLabel: CONFIRM,
    confirmTone: "teal",
  };
}
