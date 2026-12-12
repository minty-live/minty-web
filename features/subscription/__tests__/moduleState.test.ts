// The card flags -> what the card shows. Every state the Figma page draws, the precedence
// where flags overlap, and the day arithmetic that must not drift across a timezone.

import { describe, expect, it } from "vitest";

import type { ModuleCard } from "@/features/subscription/api/moduleSettings";
import { FIXTURES, SUMMARY_FIXTURES, TODAY } from "@/features/subscription/__fixtures__/modulePage";
import {
  daysLabel,
  daysUntil,
  moduleState,
  paymentFailed,
  resolveModuleState,
  sharedCta,
} from "@/features/subscription/lib/moduleState";

const petty = (frame: keyof typeof FIXTURES) => FIXTURES[frame].cards[0];
const payment = (frame: keyof typeof FIXTURES) => FIXTURES[frame].cards[1];

describe("moduleState", () => {
  it("names each frame's cards", () => {
    expect(moduleState(petty("A"))).toBe("trialing");
    expect(moduleState(payment("A"))).toBe("trial_eligible");
    expect(moduleState(payment("C"))).toBe("active");
    expect(moduleState(petty("D"))).toBe("expired");
    expect(moduleState(petty("E"))).toBe("pending_cancel");
    expect(moduleState(petty("F"))).toBe("past_due");
  });

  it("past due wins over a pending cancellation, which wins over the phase", () => {
    const both: ModuleCard = { ...petty("F"), pending_cancel: true };
    expect(moduleState(both)).toBe("past_due");
    expect(moduleState(petty("E"))).toBe("pending_cancel");
  });

  // R1 (owner, 2026-11-10): unticking a trial only stops it continuing on a paid plan. It is
  // still a trial - never "Cancellation pending" - even though the API's internal "won't
  // convert" phase also raises `pending_cancel` / `cancel_at_period_end` on the card.
  it("a trial that will not continue is still a trial, with its days left", () => {
    const stopped = SUMMARY_FIXTURES.NX21a.cards[0];
    expect(stopped).toMatchObject({ trial_cancelled: true, pending_cancel: true });
    expect(moduleState(stopped)).toBe("trialing");
    expect(moduleState(stopped, false)).toBe("needs_activation");
    const view = resolveModuleState(stopped, TODAY);
    expect(view.status).toEqual({ eyebrow: "Trial", text: "3 days remaining", tone: "accent" });
    expect(view.cta.kind).toBe("manage");
    expect(JSON.stringify(view)).not.toMatch(/cancel/i);
  });

  it("a closing trial is still a trial - the access gate ends it, not the date", () => {
    expect(moduleState({ ...petty("A"), trial_closing: true })).toBe("trialing");
  });

  it("a lapsed module that is no longer trial-eligible is expired", () => {
    expect(moduleState({ ...payment("A"), trial_eligible: false, lapsed_long: true })).toBe(
      "expired",
    );
  });

  // A trial establishes no SUBSCRIBER (the user, 2026-10-08): the company gets a payer only
  // when someone confirms billing on a billing account.
  it("a running trial on a company with no subscriber needs activating", () => {
    expect(moduleState(petty("A"), false)).toBe("needs_activation");
    expect(moduleState(petty("A"), true)).toBe("trialing");
  });

  it("Start Free Trial still wins - a module with no trial yet is untouched by it", () => {
    expect(moduleState(payment("A"), false)).toBe("trial_eligible");
  });

  it("a suspended or cancelling module still says so - both outrank activating", () => {
    expect(moduleState(petty("F"), false)).toBe("past_due");
    expect(moduleState({ ...petty("A"), pending_cancel: true }, false)).toBe("pending_cancel");
  });

  it("defaults to having a subscriber, so a caller without the page model is unchanged", () => {
    expect(moduleState(petty("A"))).toBe("trialing");
  });
});

describe("resolveModuleState", () => {
  it("03-A: trial with days remaining, and a trial on offer", () => {
    const pc = resolveModuleState(petty("A"), TODAY);
    expect(pc.status).toEqual({ eyebrow: "Trial", text: "3 days remaining", tone: "accent" });
    expect(pc.live).toBe(true);
    expect(pc.cta).toEqual({ kind: "manage", label: "Manage Subscription", variant: "outline" });

    const pr = resolveModuleState(payment("A"), TODAY);
    expect(pr.status).toEqual({
      eyebrow: "Get Started",
      text: "30 days trial available",
      tone: "info",
    });
    expect(pr.live).toBe(false);
    expect(pr.cta).toEqual({ kind: "start_trial", label: "Start Free Trial", variant: "filled" });
  });

  it("an unconfirmed trial keeps the trial line verbatim; only the button changes", () => {
    const confirmed = resolveModuleState(petty("A"), TODAY, true);
    const unconfirmed = resolveModuleState(petty("A"), TODAY, false);

    expect(unconfirmed.status).toEqual(confirmed.status);
    expect(unconfirmed.daysRemaining).toBe(confirmed.daysRemaining);
    expect(unconfirmed.live).toBe(true);
    expect(unconfirmed.cta).toEqual({
      kind: "activate_trial",
      label: "Activate Subscription",
      variant: "outline",
    });
  });

  it("03-B: a trial is urgent (red) at seven days or fewer, else 'Trial Active' in black", () => {
    expect(resolveModuleState(petty("B"), TODAY).status).toEqual({
      eyebrow: "Trial",
      text: "3 days remaining",
      tone: "accent",
    });
    expect(resolveModuleState(payment("B"), TODAY).status).toEqual({
      eyebrow: "Trial Active",
      text: "15 days remaining",
      tone: "plain",
    });
    const trialEnding = (days: number): ModuleCard => {
      const end = new Date(TODAY);
      end.setUTCDate(end.getUTCDate() + days);
      return { ...petty("B"), period_end: end.toISOString() };
    };
    expect(resolveModuleState(trialEnding(7), TODAY).status.tone).toBe("accent");
    expect(resolveModuleState(trialEnding(7), TODAY).status.eyebrow).toBe("Trial");
    expect(resolveModuleState(trialEnding(8), TODAY).status.tone).toBe("plain");
    expect(resolveModuleState(trialEnding(8), TODAY).status.eyebrow).toBe("Trial Active");
    // no end date at all: still a trial, drawn as urgent
    expect(resolveModuleState({ ...petty("B"), period_end: null }, TODAY).status).toEqual({
      eyebrow: "Trial",
      text: "Active",
      tone: "accent",
    });
  });

  it("03-C: active is the outlined Manage Subscription (a text link until 2026-12-11)", () => {
    const v = resolveModuleState(petty("C"), TODAY);
    expect(v.status).toEqual({ text: "Currently Active", tone: "teal" });
    expect(v.cta.variant).toBe("outline");
    expect(v.daysRemaining).toBeNull();
  });

  it("03-D: an expired trial can be activated", () => {
    const v = resolveModuleState(petty("D"), TODAY);
    expect(v.status).toEqual({ text: "Trial Expired", tone: "muted" });
    expect(v.live).toBe(false);
    expect(v.cta).toEqual({ kind: "activate", label: "Activate Subscription", variant: "outline" });
  });

  it("03-E: a pending cancellation counts down to the access end", () => {
    const v = resolveModuleState(petty("E"), TODAY);
    expect(v.status).toEqual({
      eyebrow: "Cancellation pending",
      text: "Ends in 15 days",
      tone: "accent",
    });
    expect(v.live).toBe(true);
    expect(v.cta).toEqual({ kind: "resume", label: "Resume Subscription", variant: "filled" });
  });

  it("03-F: suspended", () => {
    const v = resolveModuleState(petty("F"), TODAY);
    expect(v.status).toEqual({ text: "Subscription Suspended", tone: "muted" });
    expect(v.live).toBe(false);
    expect(v.cta).toEqual({
      kind: "reactivate",
      label: "Reactivate Subscription",
      variant: "filled",
    });
  });
});

describe("CTA looks", () => {
  it("Manage and Activate Subscription are outlined; every other CTA is solid", () => {
    // the user, 2026-12-11: "only manage subscription uses this, others are solid colour",
    // then "activate subscription should be outline like manage subscription"
    const all = (Object.keys(FIXTURES) as (keyof typeof FIXTURES)[]).flatMap((frame) =>
      FIXTURES[frame].cards.flatMap((c) => [
        resolveModuleState(c, TODAY, true),
        resolveModuleState(c, TODAY, false),
      ]),
    );
    const kinds = new Set(all.map((v) => v.cta.kind));
    expect([...kinds].sort()).toEqual(
      [
        "activate",
        "activate_trial",
        "manage",
        "reactivate",
        "reactivate_ended",
        "resume",
        "start_trial",
      ].sort(),
    );
    for (const v of all) {
      if (["manage", "activate", "activate_trial"].includes(v.cta.kind))
        expect(v.cta.variant).toBe("outline");
      else expect(v.cta.variant).toBe("filled");
    }
  });
});

describe("daysUntil", () => {
  it("counts Hong Kong calendar days, never negative, singular at one", () => {
    // 23:30 UTC on 21 Sep is 07:30 on 22 Sep in Hong Kong - today is the 22nd (2026-10-19; it
    // was UTC's 21st before)
    const today = new Date("2026-09-21T23:30:00.000Z");
    expect(daysUntil("2026-09-24", today)).toBe(2);
    expect(daysUntil("2026-09-23T01:00:00+08:00", today)).toBe(1);
    expect(daysUntil("2026-09-22", today)).toBe(0);
    expect(daysUntil("2026-09-21", today)).toBe(0);
    expect(daysUntil("2026-09-01", today)).toBe(0);
    expect(daysUntil(null, today)).toBeNull();
    expect(daysUntil("soon", today)).toBeNull();
    expect(daysLabel(1)).toBe("1 day remaining");
    expect(daysLabel(3)).toBe("3 days remaining");
  });
});

describe("an ended paid module (owner, 2026-12-12)", () => {
  // A past-due termination, or a paid cancellation that ran out: the API flags it `terminated`.
  const ended: ModuleCard = { ...petty("D"), terminated: true, arrears_owed: 13548 };

  it("is terminated - 'Subscription Suspended', not 'Trial Expired' - and offers Reactivate Subscription", () => {
    expect(moduleState(ended)).toBe("terminated");
    const v = resolveModuleState(ended, TODAY);
    expect(v.status).toEqual({ text: "Subscription Suspended", tone: "muted" });
    expect(v.live).toBe(false);
    expect(v.cta).toEqual({
      kind: "reactivate_ended",
      label: "Reactivate Subscription",
      variant: "filled",
    });
  });

  it("is never confused with a suspension: the failed payment is gone, so no banner", () => {
    expect(paymentFailed([resolveModuleState(ended, TODAY)])).toBe(false);
  });

  it("two ended modules share ONE Reactivate - one invoice for the company", () => {
    const both = [
      ended,
      { ...ended, code: "PAYMENT_REQUEST" as const, name: "Payment Request" },
    ].map((c) => resolveModuleState(c, TODAY));
    expect(sharedCta(both)?.kind).toBe("reactivate_ended");
  });
});

describe("sharedCta / paymentFailed", () => {
  const views = (frame: keyof typeof FIXTURES) =>
    FIXTURES[frame].cards.map((c) => resolveModuleState(c, TODAY));

  it("03-B and 03-C share one CTA; the others keep their own", () => {
    expect(sharedCta(views("B"))).toEqual({
      kind: "manage",
      label: "Manage Subscription",
      variant: "outline",
    });
    expect(sharedCta(views("C"))?.variant).toBe("outline");
    expect(sharedCta(views("A"))).toBeNull();
    expect(sharedCta(views("D"))).toBeNull();
    expect(sharedCta(views("E"))).toBeNull();
  });

  it("03-F: two suspended cards share ONE Reactivate - the failed payment is the company's", () => {
    expect(sharedCta(views("F"))).toEqual({
      kind: "reactivate",
      label: "Reactivate Subscription",
      variant: "filled",
    });
  });

  it("the banner shows only when a module is suspended", () => {
    expect(paymentFailed(views("F"))).toBe(true);
    expect(paymentFailed(views("E"))).toBe(false);
  });

  it("two cards awaiting activation share ONE button - the act is per company", () => {
    const unactivated = FIXTURES.B.cards.map((c) => resolveModuleState(c, TODAY, false));
    expect(unactivated.map((v) => v.cta.kind)).toEqual(["activate_trial", "activate_trial"]);
    expect(sharedCta(unactivated)).toEqual({
      kind: "activate_trial",
      label: "Activate Subscription",
      variant: "outline",
    });
  });

  it("per-MODULE CTAs are never shared, however alike", () => {
    // Start Free Trial on Petty Cash is a different act from Start Free Trial on Payment
    // Request, so two of them stay two buttons.
    const eligible = FIXTURES.A.cards.map((c) => ({
      ...resolveModuleState(c, TODAY),
      cta: { kind: "start_trial" as const, label: "Start Free Trial", variant: "filled" as const },
    }));
    expect(sharedCta(eligible)).toBeNull();
  });
});
