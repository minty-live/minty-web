// Section 07's screens as a person sees them, per Figma frame: the picker (07-A) with the
// current payer tagged and the quote under the pick, Request transfer landing on Transfer
// requested (07-B), the request waiting (07-C) and its withdrawal told by 07-K's modal, the
// empty requests page (07-F), a request under review (07-D) with Change → the billing-account
// picker (07-E) → back, and the list's row landing on Subscription Transfer Completed (07-M).

import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@/components/ui/Toast";
import { setAuth } from "@/lib/auth";

import { SUMMARY_FIXTURES, TODAY, WALLET } from "@/features/subscription/__fixtures__/modulePage";
import { ENTITIES, subscriptionsPage } from "@/features/subscription/__fixtures__/subscriptions";
import {
  INCOMING_REQUEST,
  RECIPIENT_ACCOUNTS,
  RECIPIENT_NO_ACCOUNTS,
  SUBSCRIBER_OPTIONS,
  SUBSCRIBER_OPTIONS_PENDING,
} from "@/features/subscription/__fixtures__/transfers";
import { NEEDS_ACCOUNT, UNCONFIRMED_NOTE } from "@/features/subscription/lib/transfer";
import { ManageSubscriptionsScreen } from "@/features/subscription/routes/ManageSubscriptionsScreen";
import { SubscriptionRequestsScreen } from "@/features/subscription/routes/SubscriptionRequestsScreen";
import { TransferSubscriptionScreen } from "@/features/subscription/routes/TransferSubscriptionScreen";

// These pin the multi-account screens, kept for later: the one-account switch is ON here
// (`lib/billingAccountRule`; the one-account screens are `OneBillingAccount.test.tsx`).
vi.mock("@/features/subscription/lib/billingAccountRule", () => ({
  MULTI_BILLING_ACCOUNTS: true,
  oneAccountOnly: <T,>(data: T) => data,
}));

const push = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, replace: vi.fn(), back: vi.fn() }),
}));

const fetchMock = vi.fn<typeof fetch>();

function reply(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function serve(handlers: Record<string, unknown>) {
  fetchMock.mockImplementation(async (input, init) => {
    const url = new URL(String(input));
    const key = `${init?.method ?? "GET"} ${url.pathname}`;
    if (key in handlers) return reply(200, handlers[key]);
    if (/^\/api\/entities\/[^/]+\/modules$/.test(url.pathname))
      return reply(200, SUMMARY_FIXTURES.M24);
    if (init?.method === "POST") return reply(200, { ok: true, message: "Done." });
    return reply(404, { error: "not_found" });
  });
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  setAuth("h.eyJ1c2VyX2lkIjoidTEifQ.s", "", "");
  push.mockReset();
  // jsdom has no scrollIntoView; the open row brings itself into view.
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(() => vi.unstubAllGlobals());

describe("TransferSubscriptionScreen", () => {
  it("07-A: the picker - the current payer tagged and unpickable, the quote under the pick, Cancel to the row", async () => {
    serve({ "GET /api/me/subscriptions/subscriber-options": SUBSCRIBER_OPTIONS });
    render(<TransferSubscriptionScreen entityId="e-company-b" />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Transfer Subscription");
    await screen.findByRole("heading", { level: 2, name: "Company B Limited" });
    const picker = screen.getByRole("region", { name: "Select new subscriber" });
    expect(within(picker).getByText(/SELECT NEW SUBSCRIBER FOR THIS ENTITY/)).toBeInTheDocument();
    const harry = within(picker).getByRole("radio", { name: /Harry Kim/ });
    expect(harry).toBeDisabled();
    expect(within(picker).getByText("Current")).toBeInTheDocument();
    const request = within(picker).getByRole("button", { name: "Request transfer" });
    expect(request).toBeDisabled();
    await userEvent.click(within(picker).getByRole("radio", { name: /Jiwon Kim/ }));
    expect(request).toBeEnabled();
    expect(screen.getByText(/You are still responsible for/)).toHaveTextContent(
      /paid up until \d{1,2} \w+ \d{4}\./,
    );
    await userEvent.click(within(picker).getByRole("button", { name: "Cancel" }));
    expect(push).toHaveBeenCalledWith("/subscription/subscriptions?entity=e-company-b");
  });

  // The owner, 2026-12-12: the invite box SENDS THE REQUEST (one email; accepting brings them in
  // as an admin), so the line under it says so - and there is no second step to come back for.
  it("07-A: under Send request, a line says one email both invites and asks", async () => {
    serve({ "GET /api/me/subscriptions/subscriber-options": SUBSCRIBER_OPTIONS });
    render(<TransferSubscriptionScreen entityId="e-company-b" />);
    await screen.findByRole("heading", { level: 2, name: "Company B Limited" });

    const note = "They'll get one email to accept the transfer and join this entity as an admin.";
    expect(screen.getByText(note)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Send request" })).toHaveAccessibleDescription(note);
  });

  it("07-A2: Send request is a finger's size (44px)", async () => {
    serve({ "GET /api/me/subscriptions/subscriber-options": SUBSCRIBER_OPTIONS });
    render(<TransferSubscriptionScreen entityId="e-company-b" />);
    await screen.findByRole("heading", { level: 2, name: "Company B Limited" });
    expect(screen.getByRole("button", { name: "Send request" }).className).toMatch(
      /(^| )min-h-11( |$)/,
    );
  });

  it("07-A: a member below admin is listed and marked as becoming admin on accepting", async () => {
    serve({
      "GET /api/me/subscriptions/subscriber-options": {
        ...SUBSCRIBER_OPTIONS,
        candidates: SUBSCRIBER_OPTIONS.candidates.map((c) =>
          c.id === "u-rebecca" ? { ...c, role: "cashier", is_admin: false } : c,
        ),
      },
    });
    render(<TransferSubscriptionScreen entityId="e-company-b" />);
    const picker = await screen.findByRole("region", { name: "Select new subscriber" });
    expect(within(picker).getByText("Cashier · becomes admin on accepting")).toBeInTheDocument();
    expect(within(picker).getAllByText(/becomes admin/)).toHaveLength(1);
  });

  it("07-A → 07-B: an address in the invite box sends the request and lands on Transfer requested", async () => {
    serve({
      "GET /api/me/subscriptions/subscriber-options": SUBSCRIBER_OPTIONS,
      "POST /api/me/subscriptions/transfer/invite": {
        ok: true,
        message: "The handover request has been sent.",
      },
    });
    render(<TransferSubscriptionScreen entityId="e-company-b" />);
    const picker = await screen.findByRole("region", { name: "Select new subscriber" });
    await userEvent.type(
      within(picker).getByLabelText("Invite someone new"),
      "new@oliveandvine.com",
    );
    await userEvent.click(within(picker).getByRole("button", { name: "Send request" }));
    const done = await screen.findByRole("region", { name: "Transfer requested" });
    expect(within(done).getByText(/Request has been sent to/)).toHaveTextContent(
      "new@oliveandvine.com",
    );
  });

  it("07-B: Request transfer lands on Transfer requested, Back to the company's row", async () => {
    serve({ "GET /api/me/subscriptions/subscriber-options": SUBSCRIBER_OPTIONS });
    render(<TransferSubscriptionScreen entityId="e-company-b" />);
    const picker = await screen.findByRole("region", { name: "Select new subscriber" });
    await userEvent.click(within(picker).getByRole("radio", { name: /Rebecca Park/ }));
    await userEvent.click(within(picker).getByRole("button", { name: "Request transfer" }));
    const done = await screen.findByRole("region", { name: "Transfer requested" });
    expect(within(done).getByText(/Request has been sent to/)).toHaveTextContent(
      "rebecca.park@oliveandvine.com",
    );
    expect(within(done).getByText(/You are still responsible for/)).toBeInTheDocument();
    expect(done.querySelector("img")).toHaveAttribute("src", "/portal/lemon-approved.png");
    await userEvent.click(
      within(done).getByRole("button", { name: "Back to Manage Subscriptions" }),
    );
    expect(push).toHaveBeenCalledWith("/subscription/subscriptions?entity=e-company-b");
  });

  it("07-C / 07-K: a request waiting - who and since when, Withdraw tells in a modal, Done reads again", async () => {
    let options = SUBSCRIBER_OPTIONS_PENDING;
    fetchMock.mockImplementation(async (input, init) => {
      const url = new URL(String(input));
      if (init?.method === "POST") return reply(200, { ok: true, message: "Withdrawn." });
      if (url.pathname.endsWith("/subscriber-options")) return reply(200, options);
      return reply(404, { error: "not_found" });
    });
    render(<TransferSubscriptionScreen entityId="e-company-b" />);
    const pending = await screen.findByRole("region", { name: "Request pending" });
    expect(within(pending).getByText("A request is already waiting.")).toBeInTheDocument();
    expect(within(pending).getByText(/^Sent .* to Jiwon Kim\./)).toBeInTheDocument();
    expect(within(pending).getByText("Pending")).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Select new subscriber" })).toBeNull();

    options = SUBSCRIBER_OPTIONS;
    await userEvent.click(within(pending).getByRole("button", { name: "Withdraw request" }));
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveAccessibleName("Transfer request has been withdrawn");
    expect(within(dialog).getByText("Company B Limited")).toBeInTheDocument();
    expect(
      within(dialog).getByText("You can send a new request to anyone anytime."),
    ).toBeInTheDocument();
    expect(within(dialog).queryByRole("button", { name: "Go back" })).toBeNull();
    await userEvent.click(within(dialog).getByRole("button", { name: "Done" }));
    await screen.findByRole("region", { name: "Select new subscriber" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("without a company, says so", () => {
    render(<TransferSubscriptionScreen entityId={null} />);
    expect(screen.getByRole("alert")).toHaveTextContent("No entity was picked.");
  });
});

describe("SubscriptionRequestsScreen", () => {
  it("07-F: nothing waiting", async () => {
    serve({ "GET /api/me/subscriptions/transfers": { transfers: [] } });
    render(<SubscriptionRequestsScreen today={TODAY} />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Subscription requests");
    const empty = await screen.findByRole("region", { name: "No requests waiting" });
    expect(
      within(empty).getByText(/When someone asks you to take over billing/),
    ).toBeInTheDocument();
    expect(empty.querySelector("img")).toHaveAttribute("src", "/portal/minty-dont.png");
    await userEvent.click(
      within(empty).getByRole("button", { name: "Back to Manage Subscriptions" }),
    );
    expect(push).toHaveBeenCalledWith("/subscription/subscriptions");
  });

  it("07-D / 07-E: a request under review, the modules chosen, the billing account changed, then accepted", async () => {
    const posts: { path: string; body: unknown }[] = [];
    fetchMock.mockImplementation(async (input, init) => {
      const url = new URL(String(input));
      if (init?.method === "POST") {
        posts.push({ path: url.pathname, body: JSON.parse(String(init.body ?? "null")) });
        return reply(200, { ok: true, message: "Done." });
      }
      if (url.pathname === "/api/me/subscriptions/transfers")
        return reply(200, { transfers: [INCOMING_REQUEST] });
      if (url.pathname === "/api/me/billing/accounts") return reply(200, RECIPIENT_ACCOUNTS);
      if (/^\/api\/entities\/[^/]+\/modules$/.test(url.pathname))
        return reply(200, SUMMARY_FIXTURES.M24);
      return reply(404, { error: "not_found" });
    });
    render(<SubscriptionRequestsScreen today={TODAY} />);
    await waitFor(() =>
      expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
        "Transfer Subscription - Choose Modules",
      ),
    );
    const review = await screen.findByRole("region", { name: "Transfer request" });
    // EVERY module the company holds starts ticked: arriving here means being offered all
    // of it. The ticks are the CHOICE now, not a read-out of each module's own state -
    // which is why Petty Cash is ticked too although it is not the active one.
    await within(review).findByRole("checkbox", { name: "Take on Payment Request" });
    for (const name of ["Take on Payment Request", "Take on Petty Cash"]) {
      expect(within(review).getByRole("checkbox", { name })).toHaveAttribute(
        "aria-checked",
        "true",
      );
    }
    const panel = within(review).getByRole("region", { name: "Subscription Summary" });
    expect(within(panel).getByText("Payment Request")).toBeInTheDocument();
    expect(within(panel).getByText("HKD 280")).toBeInTheDocument();
    // The oldest account that can pay - Harbour Trading - named over its Visa, under a
    // "Billing account" column: the card is shown only as the account's.
    expect(within(panel).getByText("Billing account")).toBeInTheDocument();
    expect(within(panel).queryByText("Payment method")).toBeNull();
    expect(within(panel).getByText(/Harbour Trading/)).toBeInTheDocument();
    expect(within(panel).getByText("Visa 4121")).toBeInTheDocument();
    // Its network's mark in the same white chip as every list of cards (the user, 2026-11-25).
    expect(panel.querySelector('[data-card-chip] [data-brand="visa"]')).not.toBeNull();
    // NO MONEY LINE: accepting takes nothing, so the panel names no figure and no date.
    expect(within(panel).queryByText(/You’ll be charged/)).toBeNull();
    expect(screen.getByText(/charged to your selected billing account/)).toBeInTheDocument();

    await userEvent.click(within(panel).getByRole("button", { name: "Change" }));
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Transfer Subscription");
    // 07-E lists BILLING ACCOUNTS - the "Billing Accounts" sheet's rows - not loose cards.
    const accounts = screen.getByRole("region", { name: "Billing Accounts" });
    expect(within(accounts).queryByRole("region", { name: "Payment Methods" })).toBeNull();
    expect(within(accounts).getByRole("radio", { name: /Harbour Trading/ })).toBeChecked();
    // The account whose collection is failing is shown, and shut, with why.
    expect(within(accounts).getByRole("radio", { name: /Lapsed Holdings/ })).toBeDisabled();
    expect(within(accounts).getByText("Payment failed")).toBeInTheDocument();
    expect(within(accounts).getByRole("button", { name: "New billing account" })).toBeEnabled();
    await userEvent.click(within(accounts).getByRole("radio", { name: /Kowloon Supplies/ }));
    await userEvent.click(within(accounts).getByRole("button", { name: "Confirm" }));
    const back = await screen.findByRole("region", { name: "Transfer request" });
    expect(within(back).getByText("Mastercard 8842")).toBeInTheDocument();
    // Choosing posted nothing: no card was made anyone's default.
    expect(posts).toEqual([]);

    await userEvent.click(
      within(back).getByRole("button", { name: "Confirm Subscription Transfer" }),
    );
    await waitFor(() =>
      expect(push).toHaveBeenCalledWith(
        "/subscription/subscriptions?entity=e-new-company&transferred=1",
      ),
    );
    expect(posts).toEqual([
      {
        path: "/api/me/subscriptions/transfer/respond",
        body: { transfer: "t-1", accept: true, billing_group_id: "acc-kowloon" },
      },
    ]);
  });

  it("07-D with no billing account: Confirm waits, and New billing account opens the sheet over the offer", async () => {
    serve({
      "GET /api/me/subscriptions/transfers": { transfers: [INCOMING_REQUEST] },
      "GET /api/me/billing/accounts": RECIPIENT_NO_ACCOUNTS,
      "POST /api/me/billing/payment-methods/setup-intent": {
        client_secret: "",
        publishable_key: "",
        setup_intent: "seti_1",
      },
    });
    render(<SubscriptionRequestsScreen today={TODAY} />);
    const review = await screen.findByRole("region", { name: "Transfer request" });
    const panel = within(review).getByRole("region", { name: "Subscription Summary" });
    await within(panel).findByText(NEEDS_ACCOUNT);
    expect(
      within(review).getByRole("button", { name: "Confirm Subscription Transfer" }),
    ).toBeDisabled();

    await userEvent.click(within(panel).getByRole("button", { name: "Add a billing account" }));
    const accounts = screen.getByRole("region", { name: "Billing Accounts" });
    await userEvent.click(within(accounts).getByRole("button", { name: "New billing account" }));
    // The billing-account sheet, in place: the offer is still there under it.
    expect(await screen.findByRole("dialog", { name: "New billing account" })).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
    expect(screen.getByRole("region", { name: "Billing Accounts" })).toBeInTheDocument();
  });

  // Owner, 2026-11-13: nobody has confirmed the company's billing, so accepting only makes this
  // person its subscriber - no account, no module choice, nothing charged.
  it("07-D for a company whose billing nobody has confirmed: no account asked, Confirm ready", async () => {
    serve({
      "GET /api/me/subscriptions/transfers": {
        transfers: [{ ...INCOMING_REQUEST, billing_confirmed: false }],
      },
      "GET /api/me/billing/accounts": RECIPIENT_NO_ACCOUNTS,
    });
    render(<SubscriptionRequestsScreen today={TODAY} />);
    const review = await screen.findByRole("region", { name: "Transfer request" });
    await within(review).findByRole("article", { name: "Petty Cash" });
    expect(within(review).queryByText(NEEDS_ACCOUNT)).toBeNull();
    expect(within(review).queryByRole("button", { name: "Add a billing account" })).toBeNull();
    expect(within(review).queryByRole("checkbox")).toBeNull();
    expect(screen.getByText(UNCONFIRMED_NOTE)).toBeInTheDocument();
    expect(
      within(review).getByRole("button", { name: "Confirm Subscription Transfer" }),
    ).toBeEnabled();
  });
});

describe("07-M in the list", () => {
  it("arriving transferred lands the company's row on Subscription Transfer Completed", async () => {
    const mine = ENTITIES[3];
    fetchMock.mockImplementation(async (input) => {
      const url = new URL(String(input));
      if (url.pathname.endsWith("/transfers")) return reply(200, { transfers: [] });
      if (url.pathname === "/api/me/subscriptions") return reply(200, subscriptionsPage());
      if (/^\/api\/entities\/[^/]+\/modules$/.test(url.pathname))
        return reply(200, SUMMARY_FIXTURES.M44);
      if (url.pathname === "/api/me/billing/entity-payment-method") return reply(200, WALLET);
      return reply(404, { error: "not_found" });
    });
    render(
      <ToastProvider>
        <ManageSubscriptionsScreen today={TODAY} focusEntityId={mine.entity_id} transferred />
      </ToastProvider>,
    );
    const heading = await screen.findByRole(
      "heading",
      { level: 4, name: "Subscription Transfer Completed" },
      { timeout: 3000 },
    );
    const row = heading.closest("li")!;
    expect(row).toHaveAttribute("data-result", "transferred");
    expect(row).toHaveAttribute("data-entity", mine.entity_id);
    expect(
      within(row).getByText(/The subscription transfer has been completed successfully\./),
    ).toBeInTheDocument();
    expect(within(row).getByText(/You are now the owner of the/)).toHaveTextContent(
      `You are now the owner of the ${mine.entity_name} subscription and have full control of this Minty.`,
    );
    expect(within(row).getByText(/Your subscription renews on the/)).toBeInTheDocument();
    // The handover's row shares the result screens' button: it stays on the list too (owner,
    // 2026-11-16), the company's row open on its new state.
    await userEvent.click(
      within(row).getByRole("button", { name: "Back to Manage Subscriptions" }),
    );
    await waitFor(() => expect(document.querySelector("[data-result]")).toBeNull());
    expect(push).not.toHaveBeenCalledWith("/subscription");
  });
});
