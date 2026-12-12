// ONE SUBSCRIBER = ONE BILLING ACCOUNT (owner, 2026-12-12) - the switch as it ships,
// `MULTI_BILLING_ACCOUNTS` off. The multi-account screens stay pinned by the other files, which
// turn it on. Here: a payer sees their oldest account only, is never offered another, never
// picks when there is one answer, and is offered a card for the one account when it cannot pay.

import { render, screen, waitFor, within } from "@testing-library/react";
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

  it("asked which account pays, with one that can: confirmed for the payer, never drawn", async () => {
    const onConfirm = vi.fn();
    const { targets, picked } = nominationChoice(ONE, NEXORA);
    render(
      <AccountPickerDialog
        data={ONE}
        currentId={picked}
        targets={targets}
        onConfirm={onConfirm}
        onOpened={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    await waitFor(() => expect(onConfirm).toHaveBeenCalledTimes(1));
    expect(onConfirm).toHaveBeenCalledWith(OLDEST.id);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("a refusal of that confirm draws the sheet, with the refusal and no new account", async () => {
    const { targets, picked } = nominationChoice(ONE, NEXORA);
    const props = {
      data: ONE,
      currentId: picked,
      targets,
      onConfirm: vi.fn(),
      onOpened: vi.fn(),
      onClose: vi.fn(),
    };
    const { rerender } = render(<AccountPickerDialog {...props} />);
    expect(screen.queryByRole("dialog")).toBeNull();

    rerender(<AccountPickerDialog {...props} error="That didn't go through." />);

    const sheet = screen.getByRole("dialog", { name: "Billing Accounts" });
    expect(within(sheet).getByRole("alert")).toHaveTextContent("That didn't go through.");
    expect(within(sheet).queryByRole("button", { name: "New billing account" })).toBeNull();
    expect(props.onConfirm).toHaveBeenCalledTimes(1);
  });

  it("the one account with no card: drawn, its row shut, and a card offered for it", async () => {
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

    const sheet = screen.getByRole("dialog", { name: "Billing Accounts" });
    expect(within(sheet).getByRole("radio", { name: /Company A Limited/ })).toBeDisabled();
    expect(within(sheet).queryByRole("button", { name: "New billing account" })).toBeNull();
    await user.click(
      within(sheet).getByRole("button", { name: "Add a card to Company A Limited" }),
    );
    expect(sheet).toHaveAccessibleName("Add a card to Company A Limited");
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
});
