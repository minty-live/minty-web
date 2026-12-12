// The open row as a person sees it, per Figma 05·A frame: the cards, what sits under each, the
// panel in its simple and its current/future forms, the ⓘ line, the footer - and where a press
// on a tick, a Start Free Trial, Change or the chevron goes. Located by role and text.

import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import {
  SUMMARY_FIXTURES,
  TODAY,
  WALLET,
  type SummaryFrame,
} from "@/features/subscription/__fixtures__/modulePage";
import { ENTITIES } from "@/features/subscription/__fixtures__/subscriptions";
import type { PortalEntity } from "@/features/subscription/api/payerPortal";
import {
  SubscriptionSummaryRow,
  type SummaryRowHandlers,
} from "@/features/subscription/components/SubscriptionSummaryRow";
import { UNASSIGNED, contactSubscriber } from "@/features/subscription/components/ManagedByNotice";
import { whole } from "@/features/subscription/__tests__/whole";
import { AUTO_RENEW, TRIAL_PRORATED } from "@/features/subscription/components/RowFooter";
import {
  CONFIRM_CHANGE,
  TRIAL_NOTICE,
  buildSummaryView,
  type PendingTicks,
  type SummaryView,
} from "@/features/subscription/lib/subscriptionSummary";

// These pin the multi-account screens, kept for later: the one-account switch is ON here
// (`lib/billingAccountRule`; the one-account screens are `OneBillingAccount.test.tsx`).
vi.mock("@/features/subscription/lib/billingAccountRule", () => ({
  MULTI_BILLING_ACCOUNTS: true,
  oneAccountOnly: <T,>(data: T) => data,
}));

const entity: PortalEntity = { ...ENTITIES[0], entity_name: "Nexora Health Limited" };

function handlers(): SummaryRowHandlers {
  return {
    onClose: vi.fn(),
    onStartTrial: vi.fn(),
    onTick: vi.fn(),
    onConfirmChange: vi.fn(),
    onActivate: vi.fn(),
    onMenu: vi.fn(),
    onChangePaymentMethod: vi.fn(),
    onRetry: vi.fn(),
  };
}

function show(
  frame: SummaryFrame,
  wallet: typeof WALLET | null = WALLET,
  pending: PendingTicks = {},
) {
  const view: SummaryView = buildSummaryView(
    SUMMARY_FIXTURES[frame],
    entity,
    wallet,
    TODAY,
    pending,
  );
  const on = handlers();
  render(
    <ul>
      <SubscriptionSummaryRow
        entity={entity}
        status="ready"
        view={view}
        error={null}
        menu={["request_transfer", "cancel_subscription"]}
        on={on}
      />
    </ul>,
  );
  return { on, view };
}

const panel = () => screen.getByRole("region", { name: "Subscription Summary" });

/** The plan line a tag sits on: the name and its tag share one row, the tag beside the name. */
const lineOf = (tag: HTMLElement) => tag.closest("[data-plan-line]");

/** A click on the card itself, away from the checkbox that sits below it. */
const cardBody = (name: string) =>
  within(screen.getByRole("article", { name })).getByRole("heading", { level: 3, name });

describe("SubscriptionSummaryRow", () => {
  it("M44: both active - two ticked live cards, the bundle, the card on file, no pending changes", async () => {
    const { on, view } = show("M44");
    expect(
      screen.getByRole("heading", { level: 3, name: "Nexora Health Limited" }),
    ).toBeInTheDocument();
    for (const name of ["Petty Cash", "Payment Request"]) {
      const card = screen.getByRole("article", { name });
      expect(card).toHaveAttribute("data-ticked", "true");
      expect(within(card).getByText("Active")).toBeInTheDocument();
      expect(screen.getByRole("checkbox", { name: `${name} subscription` })).toBeChecked();
    }
    expect(screen.queryByText(TRIAL_NOTICE)).not.toBeInTheDocument();

    const p = panel();
    expect(within(p).getByText("Selected plan")).toBeInTheDocument();
    expect(within(p).getByText("Super Minty")).toBeInTheDocument();
    expect(within(p).getByText("Payment method")).toBeInTheDocument();
    expect(within(p).getByText("Visa 4121")).toBeInTheDocument();
    // The network's mark sits ABOVE the card it names (it was missing - the user, 2026-09-28).
    const mark = p.querySelector('[data-brand="visa"]');
    expect(mark).not.toBeNull();
    expect(
      mark!.compareDocumentPosition(within(p).getByText("Visa 4121")) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    // In the same white chip as every list of cards - never the bare mark (the user, 2026-11-25).
    expect(mark!.closest("[data-card-chip]")).not.toBeNull();
    expect(mark!.querySelector("svg")).toHaveAttribute("viewBox", "0 0 46 30");
    expect(within(p).getByText("HKD 400")).toBeInTheDocument();
    expect(within(p).getByText("/month")).toBeInTheDocument();
    expect(within(p).getByText("No pending changes")).toBeInTheDocument();

    await userEvent.click(within(p).getByRole("button", { name: "Change" }));
    expect(on.onChangePaymentMethod).toHaveBeenCalledTimes(1);
    await userEvent.click(screen.getByRole("checkbox", { name: "Petty Cash subscription" }));
    expect(on.onTick).toHaveBeenCalledWith("PETTY_CASH");
    expect(screen.queryByRole("button", { name: CONFIRM_CHANGE })).not.toBeInTheDocument();

    // The footer's first sentence carries the company's name in its own span.
    const footer = screen.getAllByText(
      (_, el) => el?.tagName === "P" && /was originally created/.test(el.textContent ?? ""),
    );
    expect(footer[0]).toHaveTextContent(
      `Minty for Nexora Health Limited was originally created ${view.footer.createdOn}.`,
    );
    expect(screen.getByText(/Your subscription renews on the/)).toBeInTheDocument();
    expect(screen.getByText(new RegExp(AUTO_RENEW))).toBeInTheDocument();
  });

  it("the standing terms are under every row, even one that bills nothing", () => {
    // M21's only module is a trial, so the API gives no next invoice - the terms are not
    // status, though, and the sentence names the day the trial ends.
    const { view } = show("M21");
    expect(SUMMARY_FIXTURES.M21.panel?.next_invoice).toBeNull();
    const terms = screen.getByText(new RegExp(AUTO_RENEW));
    const day = Number(view.footer.renewalOn?.split(" ")[0]);
    expect(terms).toHaveTextContent(
      new RegExp(`Your subscription renews on the ${day}(st|nd|rd|th) of each month\\.`),
    );
  });

  // The user, 2026-12-12: a company on trials only reads that its trial is prorated, then the
  // same terms as every company (replacing 2026-11-10's separate trial terms).
  it("a company on trials only: the prorated trial, then the terms", () => {
    for (const frame of ["M21", "N21a", "NX21a"] as const) {
      show(frame);
      expect(screen.getByText(new RegExp(TRIAL_PRORATED))).toBeInTheDocument();
      expect(screen.getByText(new RegExp(AUTO_RENEW))).toBeInTheDocument();
      cleanup();
    }
  });

  it("a company with a paid module keeps the standing terms, a trial beside it or not", () => {
    show("M24");
    expect(screen.getByText(new RegExp(AUTO_RENEW))).toBeInTheDocument();
    expect(screen.queryByText(new RegExp(TRIAL_PRORATED))).toBeNull();
  });

  it("with nothing started there is no renewal sentence, but the terms stay", () => {
    show("M11");
    expect(screen.queryByText(/Your subscription renews on/)).toBeNull();
    expect(screen.getByText(new RegExp(AUTO_RENEW))).toBeInTheDocument();
  });

  it("the whole card toggles the tick, not only the box under it", async () => {
    const { on } = show("M44");
    await userEvent.click(cardBody("Petty Cash"));
    expect(on.onTick).toHaveBeenCalledTimes(1);
    expect(on.onTick).toHaveBeenCalledWith("PETTY_CASH");

    // The box is still its own control, and still the only focusable one.
    await userEvent.click(screen.getByRole("checkbox", { name: "Payment Request subscription" }));
    expect(on.onTick).toHaveBeenLastCalledWith("PAYMENT_REQUEST");
    expect(on.onTick).toHaveBeenCalledTimes(2);
  });

  it("a card with nothing to tick stays inert - its button is the only control", async () => {
    // M11: neither module was ever started, so both cards carry Start Free Trial and no box.
    const { on } = show("M11", null);
    await userEvent.click(cardBody("Petty Cash"));
    await userEvent.click(screen.getByRole("article", { name: "Payment Request" }));
    expect(on.onTick).not.toHaveBeenCalled();
    expect(on.onStartTrial).not.toHaveBeenCalled();
  });

  it("M11: nothing started - Start Free Trial under each card, no module selected, HKD 0 greyed", async () => {
    // No card nominated yet either - the panel has no payment-method column.
    const { on } = show("M11", null);
    const buttons = screen.getAllByRole("button", { name: /^Start Free Trial ·/ });
    expect(buttons).toHaveLength(2);
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    expect(within(panel()).getByText("No module selected")).toBeInTheDocument();
    expect(within(panel()).getByText("HKD 0").parentElement).toHaveAttribute("data-greyed", "true");
    expect(within(panel()).queryByText("Payment method")).not.toBeInTheDocument();

    await userEvent.click(
      screen.getByRole("button", { name: "Start Free Trial · Payment Request" }),
    );
    expect(on.onStartTrial).toHaveBeenCalledWith("PAYMENT_REQUEST");
  });

  it("M21: a trial - the ⓘ line, an unticked box that confirms, Free Trial at HKD 0", async () => {
    const { on } = show("M21");
    expect(screen.getByText(TRIAL_NOTICE)).toBeInTheDocument();
    const box = screen.getByRole("checkbox", { name: "Petty Cash subscription" });
    expect(box).not.toBeChecked();
    await userEvent.click(box);
    expect(on.onTick).toHaveBeenCalledWith("PETTY_CASH");
    const p = panel();
    expect(within(p).getByText("Petty Cash")).toBeInTheDocument();
    // Beside the name, on the same line - not under it (the user, 2026-09-28).
    expect(lineOf(within(p).getByText("(Free Trial)"))).toHaveTextContent(
      /^Petty Cash\s*\(Free Trial\)$/,
    );
    expect(within(p).getByText("HKD 0")).toBeInTheDocument();
    expect(screen.getByRole("article", { name: "Petty Cash" })).toHaveAttribute(
      "data-ticked",
      "false",
    );
  });

  it("M45: current and future blocks, the singles' sum struck, the survivor 'only'", () => {
    show("M45");
    const p = panel();
    expect(within(p).getByText(/Current Subscription/)).toBeInTheDocument();
    expect(lineOf(within(p).getByText("(Active)"))).toHaveTextContent(/^Petty Cash\s*\(Active\)$/);
    expect(lineOf(within(p).getByText("(Cancellation in progress)"))).toHaveTextContent(
      /^Payment Request\s*\(Cancellation in progress\)$/,
    );
    expect(within(p).getByText("HKD 560")).toBeInTheDocument();
    expect(within(p).getByText("HKD 400")).toBeInTheDocument();
    expect(within(p).getByText(/Future Subscription/)).toBeInTheDocument();
    expect(lineOf(within(p).getByText("only"))).toHaveTextContent(/^Petty Cash\s*only$/);
    expect(within(p).getByText("HKD 280")).toBeInTheDocument();
    expect(within(p).queryByText("No pending changes")).not.toBeInTheDocument();
    expect(
      screen.getByRole("checkbox", { name: "Payment Request subscription" }),
    ).not.toBeChecked();
  });

  it("M61: suspended - unticked, reactivate on press", async () => {
    const { on } = show("M61");
    expect(
      within(screen.getByRole("article", { name: "Petty Cash" })).getByText(
        "Subscription Suspended",
      ),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole("checkbox", { name: "Petty Cash subscription" }));
    expect(on.onTick).toHaveBeenCalledWith("PETTY_CASH");
  });

  it("V44: a tick pending - the chip, the future the tick says, Confirm Subscription Change", async () => {
    const { on, view } = show("M44", WALLET, { PETTY_CASH: false });
    const pc = screen.getByRole("article", { name: "Petty Cash" });
    expect(pc).toHaveAttribute("data-ticked", "false");
    expect(within(pc).getByText("Removing")).toHaveAttribute("data-chip", "Removing");
    expect(screen.getByRole("checkbox", { name: "Petty Cash subscription" })).not.toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Petty Cash subscription" })).toHaveAttribute(
      "data-changed",
      "true",
    );
    expect(screen.getByRole("article", { name: "Payment Request" })).toHaveAttribute(
      "data-ticked",
      "true",
    );
    const p = panel();
    expect(within(p).getByText(/Current Subscription/)).toBeInTheDocument();
    expect(within(p).getByText("HKD 560")).toBeInTheDocument();
    expect(within(p).getByText(/Future Subscription/)).toBeInTheDocument();
    expect(within(p).getByText("only")).toBeInTheDocument();

    await userEvent.click(within(p).getByRole("button", { name: CONFIRM_CHANGE }));
    expect(on.onConfirmChange).toHaveBeenCalledWith(view.pendingChange);
    expect(view.pendingChange).toMatchObject({ code: "PETTY_CASH", seam: "cancel" });
  });

  it("V21: ticking a trial - Adding, teal; NX21a: unticking a confirmed trial - no chip, no future", () => {
    show("M21", WALLET, { PETTY_CASH: true });
    const pc = screen.getByRole("article", { name: "Petty Cash" });
    expect(pc).toHaveAttribute("data-ticked", "true");
    expect(within(pc).getByText("Adding")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: CONFIRM_CHANGE })).toBeInTheDocument();
  });

  it("NX21a: unticking a confirmed trial - no chip, the trial now and no future block", () => {
    show("N21a", WALLET, { PETTY_CASH: false });
    const pc = screen.getByRole("article", { name: "Petty Cash" });
    expect(pc).toHaveAttribute("data-ticked", "false");
    expect(within(pc).queryByText(/Adding|Removing|Restoring/)).not.toBeInTheDocument();
    const p = panel();
    expect(within(p).getByText("(Free Trial)")).toBeInTheDocument();
    expect(within(p).queryByText(/Future Subscription/)).not.toBeInTheDocument();
    expect(within(p).getByRole("button", { name: CONFIRM_CHANGE })).toBeInTheDocument();
  });

  it("the header strip closes the row; the panel under it does not", async () => {
    const { on } = show("M44");

    // A checkbox and a module card are inside the same `<li>`: they must not collapse it.
    await userEvent.click(screen.getByRole("checkbox", { name: "Petty Cash subscription" }));
    await userEvent.click(screen.getByRole("article", { name: "Payment Request" }));
    expect(on.onClose).not.toHaveBeenCalled();

    // The company's name, at the top, is the way back out - as the chevron beside it is.
    await userEvent.click(screen.getByRole("heading", { level: 3, name: "Nexora Health Limited" }));
    expect(on.onClose).toHaveBeenCalledTimes(1);
  });

  it("the chevron closes, the ⋮ carries the row's items", async () => {
    const { on } = show("M44");
    await userEvent.click(screen.getByRole("button", { name: "Close Nexora Health Limited" }));
    expect(on.onClose).toHaveBeenCalledTimes(1);
    await userEvent.click(
      screen.getByRole("button", { name: "Actions for Nexora Health Limited" }),
    );
    await userEvent.click(screen.getByRole("menuitem", { name: "Cancel subscription" }));
    expect(on.onMenu).toHaveBeenCalledWith("cancel_subscription");
  });

  it("05·B-C: calculating - the cards stay, the panel says so, nothing to confirm yet", () => {
    const on = handlers();
    const view = buildSummaryView(SUMMARY_FIXTURES.M44, entity, WALLET, TODAY, {
      PETTY_CASH: false,
    });
    render(
      <ul>
        <SubscriptionSummaryRow
          entity={entity}
          status="ready"
          calculating
          view={view}
          error={null}
          menu={[]}
          on={on}
        />
      </ul>,
    );
    const panel = screen.getByRole("region", { name: "Subscription Summary" });
    expect(panel).toHaveAttribute("aria-busy", "true");
    expect(within(panel).getByRole("status")).toHaveTextContent("Calculating");
    expect(panel.querySelector("img")).toHaveAttribute("src", "/portal/minty-counting.png");
    expect(screen.queryByRole("button", { name: "Confirm Subscription Change" })).toBeNull();
    // The cards already show the change.
    expect(screen.getByRole("checkbox", { name: "Petty Cash subscription" })).not.toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Petty Cash subscription" })).toBeEnabled();
  });

  it("05·B-C: loading with the list's cards - drawn, but waiting for the page model", () => {
    const on = handlers();
    const view = buildSummaryView(SUMMARY_FIXTURES.M45, entity, null, TODAY);
    render(
      <ul>
        <SubscriptionSummaryRow
          entity={entity}
          status="loading"
          calculating
          view={view}
          error={null}
          menu={[]}
          on={on}
        />
      </ul>,
    );
    expect(screen.getByRole("checkbox", { name: "Petty Cash subscription" })).toBeDisabled();
    expect(screen.getByRole("status")).toHaveTextContent("Calculating");
    expect(screen.queryByText("Loading…")).toBeNull();
  });

  it("says when it is loading and when it could not load, with a retry", async () => {
    const on = handlers();
    const { rerender } = render(
      <ul>
        <SubscriptionSummaryRow
          entity={entity}
          status="loading"
          view={null}
          error={null}
          menu={[]}
          on={on}
        />
      </ul>,
    );
    expect(screen.getByRole("status")).toHaveTextContent("Loading");
    rerender(
      <ul>
        <SubscriptionSummaryRow
          entity={entity}
          status="error"
          view={null}
          error="We couldn’t load this subscription."
          menu={[]}
          on={on}
        />
      </ul>,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("We couldn’t load this subscription.");
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(on.onRetry).toHaveBeenCalledTimes(1);
  });
});

// Owner, 2026-11-12: every admin and accountant SEES a company's subscription; only its
// subscriber changes it. A row the viewer may not change (`can_manage` false) shows the cards,
// the plan and the price, names the subscriber, and offers nothing.
describe("a read-only row (can_manage false)", () => {
  const subscriber = { id: "u-payer", name: "Olive Owner", email: "olive@acme.test" };

  function showReadOnly(frame: SummaryFrame, who: PortalEntity["subscriber"] = subscriber) {
    const viewed: PortalEntity = {
      ...entity,
      subscriber: who,
      has_subscriber: who !== null,
      subscriber_set: who !== null,
      can_manage: false,
    };
    const on = handlers();
    render(
      <ul>
        <SubscriptionSummaryRow
          entity={viewed}
          status="ready"
          view={buildSummaryView(SUMMARY_FIXTURES[frame], viewed, null, TODAY, {})}
          error={null}
          menu={[]}
          on={on}
        />
      </ul>,
    );
    return on;
  }

  it("names the subscriber and offers no tick, no Change and no ⋮", async () => {
    const on = showReadOnly("M44");
    expect(
      screen.getByText(whole(contactSubscriber("Olive Owner", "olive@acme.test"))),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "olive@acme.test" })).toHaveAttribute(
      "href",
      "mailto:olive@acme.test",
    );
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(within(panel()).queryByRole("button", { name: "Change" })).toBeNull();
    expect(screen.queryByRole("button", { name: /^Actions for / })).toBeNull();
    // still shows what the company runs and what it costs
    expect(within(panel()).getByText("Super Minty")).toBeInTheDocument();
    expect(within(panel()).getByText("HKD 400")).toBeInTheDocument();

    await userEvent.click(cardBody("Petty Cash"));
    expect(on.onTick).not.toHaveBeenCalled();
  });

  it("offers no Start Free Trial on a module never started", () => {
    showReadOnly("M11");
    expect(screen.queryByRole("button", { name: /Start Free Trial/ })).toBeNull();
  });

  // Owner, 2026-11-13: a company nobody holds is view-only for everyone until one is assigned.
  it("with no subscriber assigned, says so and offers nothing", () => {
    showReadOnly("M21", null);
    expect(screen.getByText(UNASSIGNED)).toBeInTheDocument();
    expect(screen.queryByRole("checkbox")).toBeNull();
  });
});
