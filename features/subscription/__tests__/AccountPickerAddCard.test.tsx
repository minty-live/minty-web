// "Billing Accounts" when the company's OWN account is shut because its card expired (owner,
// 2026-12-03): the sheet offers a card for that account, in place. Saved, the card becomes the
// one the account charges (`POST /api/me/billing/accounts/default-card`) and the sheet hands the
// fresh accounts back so the change carries on there - for a past-due company the only way out,
// since its debt stays with its account and a new account is refused.
//
// Stripe's fields are an iframe jsdom cannot mount: the card form is mocked, as in
// BillingScreens.test.tsx, with a Save that answers as Stripe + Minty would.

import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { setAuth } from "@/lib/auth";

import { ACCOUNTS } from "@/features/subscription/__fixtures__/billing";
import type { BillingAccount } from "@/features/subscription/api/payerPortal";
import { AccountPickerDialog } from "@/features/subscription/components/BillingAccountDialogs";
import { nominationChoice } from "@/features/subscription/lib/billingAccounts";

// These pin the multi-account screens, kept for later: the one-account switch is ON here
// (`lib/billingAccountRule`; the one-account screens are `OneBillingAccount.test.tsx`).
vi.mock("@/features/subscription/lib/billingAccountRule", () => ({
  MULTI_BILLING_ACCOUNTS: true,
  oneAccountOnly: <T,>(data: T) => data,
}));

vi.mock("@/features/subscription/components/CardCaptureForm", () => ({
  CardCaptureForm: () => <div data-testid="card-form" />,
  CardCapturePanel: ({
    setup,
    account,
    onSaved,
    onCancel,
  }: {
    setup: { status: string };
    account?: { billingGroupId?: string | null } | null;
    onSaved: (confirmed: unknown, paymentMethodId: string | null) => void | Promise<void>;
    onCancel: () => void;
  }) =>
    setup.status === "ready" ? (
      <div data-testid="card-form" data-account={account?.billingGroupId ?? ""}>
        <button type="button" onClick={onCancel}>
          Cancel
        </button>
        <button type="button" onClick={() => void onSaved({ methods: [] }, "pm_fresh")}>
          Save card
        </button>
      </div>
    ) : (
      <p role="status">Opening the card form…</p>
    ),
}));

function reply(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

const COMPANY_A = ACCOUNTS.accounts[0];
const EXPIRED: BillingAccount = { ...COMPANY_A, card: { ...COMPANY_A.card!, expired: true } };
const DATA = { ...ACCOUNTS, accounts: [EXPIRED, ...ACCOUNTS.accounts.slice(1)] };
const NEXORA = "e-nexora-health-limited"; // on Company A

describe("Billing Accounts: a card for the company's own expired account", () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
    setAuth("h.eyJ1c2VyX2lkIjoidTEifQ.s", "", "");
  });
  afterEach(() => vi.unstubAllGlobals());

  function open(onCardAdded = vi.fn(), renewable: BillingAccount | null = EXPIRED) {
    const { targets, picked } = nominationChoice(DATA, NEXORA);
    render(
      <AccountPickerDialog
        data={DATA}
        currentId={picked}
        targets={targets}
        fixture="A"
        renewable={renewable}
        onCardAdded={onCardAdded}
        onConfirm={vi.fn()}
        onOpened={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    return { onCardAdded, sheet: screen.getByRole("dialog", { name: "Billing Accounts" }) };
  }

  it("is offered under the list, and opens the card form for THAT account in the same sheet", async () => {
    const user = userEvent.setup();
    const { sheet } = open();
    expect(within(sheet).getByRole("radio", { name: /Company A Limited/ })).toBeDisabled();

    await user.click(
      within(sheet).getByRole("button", { name: "Add a card to Company A Limited" }),
    );

    expect(sheet).toHaveAccessibleName("Add a card to Company A Limited");
    const form = await within(sheet).findByTestId("card-form");
    expect(form).toHaveAttribute("data-account", "acc-company-a");
    // Cancel goes back to the list.
    await user.click(within(sheet).getByRole("button", { name: "Cancel" }));
    expect(sheet).toHaveAccessibleName("Billing Accounts");
  });

  it("a saved card becomes the one the account charges, and the change carries on there", async () => {
    const user = userEvent.setup();
    const posts: { path: string; body: unknown }[] = [];
    fetchMock.mockImplementation(async (input, init) => {
      const path = new URL(String(input)).pathname;
      if (init?.method === "POST") posts.push({ path, body: JSON.parse(String(init.body)) });
      return reply(200, ACCOUNTS);
    });
    const { onCardAdded, sheet } = open();

    await user.click(
      within(sheet).getByRole("button", { name: "Add a card to Company A Limited" }),
    );
    await user.click(await within(sheet).findByRole("button", { name: "Save card" }));

    await waitFor(() => expect(onCardAdded).toHaveBeenCalledTimes(1));
    expect(posts).toEqual([
      {
        path: "/api/me/billing/accounts/default-card",
        body: { account: "acc-company-a", payment_method: "pm_fresh" },
      },
    ]);
    expect(onCardAdded).toHaveBeenCalledWith("acc-company-a", ACCOUNTS);
  });

  it("a card saved but not made the account's says so in the sheet, and nothing carries on", async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation(async () =>
      reply(409, { error: "That card has expired. Choose another card, or add a new one." }),
    );
    const { onCardAdded, sheet } = open();

    await user.click(
      within(sheet).getByRole("button", { name: "Add a card to Company A Limited" }),
    );
    await user.click(await within(sheet).findByRole("button", { name: "Save card" }));

    expect(await within(sheet).findByRole("alert")).toHaveTextContent(
      "That card has expired. Choose another card, or add a new one.",
    );
    expect(onCardAdded).not.toHaveBeenCalled();
  });

  it("is not offered when the company's own account can pay", () => {
    open(vi.fn(), null);
    expect(screen.queryByRole("button", { name: /^Add a card to/ })).toBeNull();
  });
});
