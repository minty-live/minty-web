// ONE SUBSCRIBER = ONE BILLING ACCOUNT (owner, 2026-12-12) - the switch as it ships,
// `MULTI_BILLING_ACCOUNTS` off. The multi-account screens stay pinned by the other files, which
// turn it on. Here: a payer sees their oldest account only, is never offered another, never
// picks when there is one answer, and is offered a card for the one account when it cannot pay.
// AND ONE CARD (owner, 2026-12-12): 08-B shows the one card with "Change card", "Bill to" is the
// cardholder, a change of plan says what it is "Charged to", and 07-D speaks of the card.

import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { setAuth } from "@/lib/auth";

import { ACCOUNTS } from "@/features/subscription/__fixtures__/billing";
import { fetchBillingAccounts, type BillingAccount } from "@/features/subscription/api/payerPortal";
import { BillingAccountCard } from "@/features/subscription/components/BillingOverviewPanels";
import { AccountPickerDialog } from "@/features/subscription/components/BillingAccountDialogs";
import { TransferAccountPicker } from "@/features/subscription/components/SubscriptionRequestsPanels";
import {
  MULTI_BILLING_ACCOUNTS,
  NO_CARD_FOR_TRIAL,
  nominationChoice,
  renewableAccount,
} from "@/features/subscription/lib/billingAccounts";
import { oneAccountOnly } from "@/features/subscription/lib/billingAccountRule";
import { OneCardPanel } from "@/features/subscription/components/BillingPanels";
import { cardRows } from "@/features/subscription/lib/billing";
import { accountBilling, accountWallet } from "@/features/subscription/lib/billingAccounts";
import { BILLING } from "@/features/subscription/lib/paths";
import {
  ADD_BILLING_ACCOUNT,
  BILLING_ACCOUNT_LABEL,
  TRANSFER_CHARGE_NOTE,
} from "@/features/subscription/lib/transfer";

vi.mock("@/features/subscription/components/CardCaptureForm", () => ({
  CardCaptureForm: () => <div data-testid="card-form" />,
  CardCapturePanel: () => <div data-testid="card-form" />,
}));

const OLDEST = ACCOUNTS.accounts[0]; // Company A Limited
const ONE = { ...ACCOUNTS, accounts: [OLDEST] };
const NO_CARD: BillingAccount = { ...OLDEST, card: null };
const ONE_NO_CARD = { ...ACCOUNTS, accounts: [NO_CARD] };
const NONE = { ...ACCOUNTS, accounts: [] };
const NEXORA = "e-nexora-health-limited"; // on Company A

function reply(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("one billing account per payer", () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
    setAuth("h.eyJ1c2VyX2lkIjoidTEifQ.s", "", "");
  });
  afterEach(() => vi.unstubAllGlobals());

  it("ships off", () => {
    expect(MULTI_BILLING_ACCOUNTS).toBe(false);
  });

  it("every read of the accounts shows the oldest only", async () => {
    expect(ACCOUNTS.accounts.length).toBeGreaterThan(1);
    fetchMock.mockResolvedValue(reply(200, ACCOUNTS));

    const data = await fetchBillingAccounts();

    expect(data.accounts.map((a) => a.id)).toEqual([OLDEST.id]);
    expect(oneAccountOnly(NONE).accounts).toEqual([]);
  });

  it("the one account is offered a card when it has none to charge", () => {
    expect(renewableAccount(ONE_NO_CARD, NEXORA, { needCard: true })?.id).toBe(OLDEST.id);
    expect(renewableAccount(ONE, NEXORA, { needCard: true })).toBeNull();
    expect(NO_CARD_FOR_TRIAL).toBe(
      "That billing account has no card to charge yet. Add a card to it.",
    );
  });

  it("asked which account pays, with one that can: the card it is charged to, read only", async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    const { targets, picked } = nominationChoice(ONE, NEXORA);
    render(
      <AccountPickerDialog
        data={ONE}
        currentId={picked}
        targets={targets}
        onConfirm={onConfirm}
        onCardAdded={vi.fn()}
        onOpened={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    const sheet = screen.getByRole("dialog", { name: "Payment method" });
    expect(within(sheet).getByText("Charged to")).toBeInTheDocument();
    expect(sheet.querySelector("[data-charged-to]")).toHaveTextContent("Visa ending in 4121");
    // No account to choose, and none to open.
    expect(within(sheet).queryByRole("radio")).toBeNull();
    expect(within(sheet).queryByRole("button", { name: "New billing account" })).toBeNull();
    expect(within(sheet).getByRole("button", { name: "Change card" })).toBeInTheDocument();
    await user.click(within(sheet).getByRole("button", { name: "Confirm" }));
    expect(onConfirm).toHaveBeenCalledWith(OLDEST.id);
  });

  it("Change card there opens the card form for the one account", async () => {
    const user = userEvent.setup();
    const { targets, picked } = nominationChoice(ONE, NEXORA);
    render(
      <AccountPickerDialog
        data={ONE}
        currentId={picked}
        targets={targets}
        onConfirm={vi.fn()}
        onCardAdded={vi.fn()}
        onOpened={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Change card" }));
    expect(screen.getByRole("dialog", { name: "Change card" })).toBeInTheDocument();
  });

  it("a refusal of that confirm is said on the sheet, with no new account", () => {
    const { targets, picked } = nominationChoice(ONE, NEXORA);
    render(
      <AccountPickerDialog
        data={ONE}
        currentId={picked}
        targets={targets}
        error="That didn't go through."
        onConfirm={vi.fn()}
        onOpened={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    const sheet = screen.getByRole("dialog", { name: "Payment method" });
    expect(within(sheet).getByRole("alert")).toHaveTextContent("That didn't go through.");
    expect(within(sheet).queryByRole("button", { name: "New billing account" })).toBeNull();
  });

  it("the one account with no card: Confirm shut, and Add card offered", async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    const { targets, picked } = nominationChoice(ONE_NO_CARD, NEXORA, { needCard: true });
    render(
      <AccountPickerDialog
        data={ONE_NO_CARD}
        currentId={picked}
        targets={targets}
        renewable={renewableAccount(ONE_NO_CARD, NEXORA, { needCard: true })}
        onCardAdded={vi.fn()}
        onConfirm={onConfirm}
        onOpened={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    const sheet = screen.getByRole("dialog", { name: "Payment method" });
    expect(within(sheet).getByRole("button", { name: "Confirm" })).toBeDisabled();
    await user.click(within(sheet).getByRole("button", { name: "Add card" }));
    expect(screen.getByRole("dialog", { name: "Add card" })).toBeInTheDocument();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("a payer with no account still opens one", () => {
    render(
      <AccountPickerDialog
        data={NONE}
        currentId={null}
        targets={[]}
        onConfirm={vi.fn()}
        onOpened={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    expect(screen.getByRole("dialog", { name: "New billing account" })).toBeInTheDocument();
  });

  it("08-A's card: the name is text, and clicking the card opens nothing", async () => {
    const user = userEvent.setup();
    const onPick = vi.fn();
    const onMove = vi.fn();
    render(
      <BillingAccountCard
        next={{
          billTo: "Company A Limited",
          email: null,
          addressLines: [],
          date: "1 Jan 2027",
          amount: null,
          estimated: false,
          failed: false,
          failedNames: [],
        }}
        accountsFailed={false}
        notice={null}
        onPick={onPick}
        onMove={onMove}
        onOpen={vi.fn()}
        onRetry={vi.fn()}
      />,
    );

    const card = screen.getByRole("region", { name: "Billing account" });
    expect(within(card).queryByRole("button", { name: /Change billing account/ })).toBeNull();
    expect(within(card).queryByRole("button", { name: /Choose which billing account/ })).toBeNull();
    await user.click(within(card).getByText("Company A Limited"));
    expect(onPick).not.toHaveBeenCalled();
    expect(onMove).not.toHaveBeenCalled();
    // Nothing failed: the next billing date.
    expect(card).toHaveTextContent(/Next Billing Date\s*1 Jan 2027/);
    expect(card).not.toHaveTextContent("Due Immediately");
  });

  it("the handover's picker offers a new account only to a payer with none", () => {
    const props = {
      accountId: null,
      busy: false,
      actionError: null,
      onPick: vi.fn(),
      onAdd: vi.fn(),
      onConfirm: vi.fn(),
    };
    const { rerender } = render(
      <TransferAccountPicker {...props} targets={[{ account: OLDEST, block: null }]} />,
    );
    expect(screen.queryByRole("button", { name: "New billing account" })).toBeNull();

    rerender(<TransferAccountPicker {...props} targets={[]} />);
    expect(screen.getByRole("button", { name: "New billing account" })).toBeInTheDocument();
  });

  it("08-B: ONE card, no list, no badges, one button - Change card", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const rows = cardRows(accountWallet(OLDEST));
    render(
      <OneCardPanel
        row={rows.find((r) => r.card.id === OLDEST.default_id) ?? null}
        busy={false}
        actionError={null}
        onChange={onChange}
      />,
    );

    const panel = screen.getByRole("region", { name: "Payment method" });
    expect(panel).toHaveTextContent("Visa ending in 4121");
    expect(within(panel).queryByRole("listitem")).toBeNull();
    expect(panel).not.toHaveTextContent("Default");
    expect(panel).not.toHaveTextContent("Saved");
    expect(within(panel).queryByRole("button", { name: /Add payment method/ })).toBeNull();
    expect(within(panel).getAllByRole("button")).toHaveLength(1);
    await user.click(within(panel).getByRole("button", { name: "Change card" }));
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it("08-B with no card: Add card", () => {
    render(<OneCardPanel row={null} busy={false} actionError={null} onChange={vi.fn()} />);

    expect(screen.getByRole("button", { name: "Add card" })).toBeInTheDocument();
  });

  it("Bill to is the name on the card, never the account's label", () => {
    const account = { ...OLDEST, name: "Success", bill_to_name: "Jane Cardholder" };

    expect(accountBilling(ONE, account).billTo).toBe("Jane Cardholder");
    // An API from before the field: the account's name, as before.
    expect(accountBilling(ONE, { ...OLDEST, bill_to_name: undefined }).billTo).toBe(OLDEST.name);
  });

  it("Change card goes to the card screen, and back to the row it came from", () => {
    expect(BILLING.change()).toBe("/subscription/billing/add");
    expect(BILLING.change({ entity: "e-1" })).toBe("/subscription/billing/add?entity=e-1");
    expect(BILLING.changed("acc-1", "paid")).toBe(
      "/subscription/billing?account=acc-1&changed=paid",
    );
  });

  it("07-D speaks of the card, not of an account", () => {
    expect(BILLING_ACCOUNT_LABEL).toBe("Payment method");
    expect(ADD_BILLING_ACCOUNT).toBe("Add card");
    expect(TRANSFER_CHARGE_NOTE).toBe(
      "Subscription will be charged to your card from the date that transfer is completed.",
    );
  });
});
