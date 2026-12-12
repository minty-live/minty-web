// The page as a person sees it, per Figma frame: what each card says, which buttons exist,
// where the chrome links. Located by role and text - the design pass may change every class.

import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@/components/ui/Toast";
import { setAuth } from "@/lib/auth";
import { env } from "@/lib/env";
import { pettyCashWebUrl } from "@/lib/mintyEntry";

import { ACCOUNTS } from "@/features/subscription/__fixtures__/billing";
import {
  FIXTURES,
  NON_MANAGER,
  NOT_ADMIN,
  TODAY,
  type FixtureFrame,
} from "@/features/subscription/__fixtures__/modulePage";
import type { ModulePage } from "@/features/subscription/api/moduleSettings";
import { UNASSIGNED, contactSubscriber } from "@/features/subscription/components/ManagedByNotice";
import { whole } from "@/features/subscription/__tests__/whole";
import { ModuleSettingsScreen } from "@/features/subscription/routes/ModuleSettingsScreen";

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

function serve(page: ModulePage) {
  fetchMock.mockResolvedValueOnce(
    new Response(JSON.stringify(page), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    }),
  );
}

async function show(page: ModulePage) {
  serve(page);
  render(
    <ToastProvider>
      <ModuleSettingsScreen entityId="e1" today={TODAY} />
    </ToastProvider>,
  );
  await waitFor(() => expect(screen.queryByRole("status")).not.toBeInTheDocument());
}

const card = (name: string) => within(screen.getByRole("article", { name }));
/** The tab's own content: the page less its chrome (the header and the settings rail). */
const pageContent = () =>
  within(document.querySelector<HTMLElement>("[data-settings-content]") as HTMLElement);
/** A card's list item: the card and what is drawn under it. */
const under = (name: string) => within(screen.getByRole("article", { name }).closest("li")!);

/** The lines of a modal title, as its hard breaks divide them. */
const titleLines = (heading: HTMLElement) =>
  heading.innerHTML
    .split(/<br\s*\/?>/)
    .map((line) => line.replace(/<[^>]*>/g, "").trim())
    .filter(Boolean);

describe("ModuleSettingsScreen", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
    setAuth("h.eyJ1c2VyX2lkIjoidTEifQ.s", "e1", "Olive & Vine Limited");
    window.history.replaceState({}, "", "/entity/e1/olive-shop/settings/modules");
    push.mockReset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("draws the settings chrome: the way back, the company, the viewer, the tabs", async () => {
    await show(FIXTURES.A);

    expect(screen.getByRole("heading", { level: 1, name: "Settings" })).toBeInTheDocument();
    // "Back" goes where the person came from; its href is the new-tab fallback
    expect(screen.getByRole("link", { name: "Back" })).toHaveAttribute(
      "href",
      pettyCashWebUrl("e1"),
    );
    // the page head names the company (Figma 353:999): the page model's name once it is here
    expect(screen.getByText(/^Olive & Vine/)).toBeInTheDocument();
    // the initials: just the person here, not a control - no sidebar around a lone screen, and
    // there is no /profile page (@minty/shared v0.60)
    expect(screen.getByRole("img", { name: "Olive Vine" })).toHaveTextContent("OV");
    // the side menu (Figma 02-D, inside a company): the person first (the way to My Profile where
    // a sheet can open it), then Select Entity, the sections the company has, and Settings (this
    // page) above Logout
    await userEvent.click(screen.getByRole("button", { name: "Open navigation menu" }));
    const drawer = within(screen.getByRole("navigation", { name: "Main navigation" }));
    // the person, as text: no sheet to open it in
    expect(drawer.queryByRole("link", { name: /My Profile/ })).toBeNull();
    expect(drawer.getByRole("link", { name: "Select Entity" })).toHaveAttribute(
      "href",
      "/entities",
    );
    expect(drawer.getByRole("group", { name: "Petty Cash" })).toBeInTheDocument();
    // billing off in A: still drawn, greyed, without Bills (@minty/shared v0.67)
    const payment = within(drawer.getByRole("group", { name: "Payment Request" }));
    expect(payment.queryByRole("link", { name: "Bills" })).toBeNull();
    expect(drawer.getByRole("link", { name: "Settings" })).toHaveAttribute("aria-current", "page");
    expect(drawer.getByRole("button", { name: "Logout" })).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");

    const tabs = within(screen.getByRole("navigation", { name: "Settings sections" }));
    // Users is this app's own tab since phase 2 (features/company-settings)
    expect(tabs.getByRole("link", { name: "Users" })).toHaveAttribute(
      "href",
      expect.stringMatching(/^\/entity\/e1\/[^/]+\/settings\/users$/),
    );
    expect(tabs.getByText("Module & Subscription")).toHaveAttribute("aria-current", "page");
  });

  it("Payment Settings hides when billing is off", async () => {
    await show(FIXTURES.A);
    const tabs = within(screen.getByRole("navigation", { name: "Settings sections" }));
    expect(tabs.getByRole("link", { name: "Petty Cash Settings" })).toBeInTheDocument();
    expect(tabs.queryByRole("link", { name: "Payment Settings" })).toBeNull();
  });

  it("before the page model answers, the pills and the drawer follow the token's claims", async () => {
    // Flask mints petty_cash_enabled / billing_enabled into the token; the API is a 501 stub
    const b64 = (v: string) => Buffer.from(v).toString("base64url");
    const token = `${b64(JSON.stringify({ alg: "HS256" }))}.${b64(
      JSON.stringify({ user_id: "u1", petty_cash_enabled: false, billing_enabled: true }),
    )}.sig`;
    setAuth(token, "e1", "Olive & Vine Limited");
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ error: "not_implemented" }), { status: 501 }),
    );
    render(
      <ToastProvider>
        <ModuleSettingsScreen entityId="e1" today={TODAY} />
      </ToastProvider>,
    );
    await waitFor(() => expect(screen.getByRole("alert")).toBeInTheDocument());

    const tabs = within(screen.getByRole("navigation", { name: "Settings sections" }));
    // the hub's own tab since 2026-11-10 (owner)
    expect(tabs.getByRole("link", { name: "Payment Settings" })).toHaveAttribute(
      "href",
      expect.stringMatching(/^\/entity\/e1\/[^/]+\/settings\/payment$/),
    );
    expect(tabs.queryByRole("link", { name: "Petty Cash Settings" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Open navigation menu" }));
    const drawer = within(screen.getByRole("navigation", { name: "Main navigation" }));
    expect(drawer.getByRole("group", { name: "Payment Request" })).toBeInTheDocument();
    // Petty Cash off: still drawn, greyed, without its pages (@minty/shared v0.67)
    const petty = within(drawer.getByRole("group", { name: "Petty Cash" }));
    expect(petty.queryByRole("link", { name: "Dashboard" })).toBeNull();
  });

  it("03-A: one in trial, one never started", async () => {
    await show(FIXTURES.A);

    expect(screen.getByRole("heading", { level: 3, name: "Modules" })).toBeInTheDocument();
    expect(card("Petty Cash").getByText("3 days remaining")).toBeInTheDocument();
    expect(card("Payment Request").getByText("30 days trial available")).toBeInTheDocument();
    // the onboarding card holds no control: each CTA is under its own card, in its list item
    expect(card("Petty Cash").queryByRole("button")).toBeNull();
    expect(
      under("Petty Cash").getByRole("button", { name: "Manage Subscription" }),
    ).toBeInTheDocument();
    expect(
      under("Payment Request").getByRole("button", { name: "Start Free Trial" }),
    ).toBeInTheDocument();
    // the cards' CTAs, not the settings rail's "Hide Module & Subscription topics"
    expect(pageContent().getAllByRole("button", { name: /Subscription|Trial/ })).toHaveLength(2);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("03-B and 03-C: both cards share one CTA, drawn outside the cards", async () => {
    await show(FIXTURES.B);
    expect(screen.getAllByRole("button", { name: "Manage Subscription" })).toHaveLength(1);
    expect(card("Petty Cash").queryByRole("button")).toBeNull();
    expect(card("Payment Request").queryByRole("button")).toBeNull();
    expect(card("Petty Cash").getByText("Trial")).toBeInTheDocument();
    expect(card("Payment Request").getByText("Trial Active")).toBeInTheDocument();
    expect(card("Payment Request").getByText("15 days remaining")).toBeInTheDocument();
  });

  it("03-C: active modules, one link", async () => {
    await show(FIXTURES.C);
    expect(screen.getAllByText("Currently Active")).toHaveLength(2);
    const buttons = screen.getAllByRole("button", { name: "Manage Subscription" });
    expect(buttons).toHaveLength(1);
    await userEvent.click(buttons[0]);
    expect(push).toHaveBeenCalledWith("/subscription/subscriptions?entity=e1");
  });

  it("03-D: an expired trial next to an active module", async () => {
    await show(FIXTURES.D);
    expect(card("Petty Cash").getByText("Trial Expired")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Activate Subscription" }));
    // Activating is one module's pending change: the list, this row, Petty Cash ticked.
    expect(push).toHaveBeenCalledWith("/subscription/subscriptions?entity=e1&tick=PETTY_CASH");
    expect(screen.getByRole("button", { name: "Manage Subscription" })).toBeInTheDocument();
  });

  it("03-E: a cancellation pending", async () => {
    await show(FIXTURES.E);
    expect(card("Petty Cash").getByText("Cancellation pending")).toBeInTheDocument();
    expect(card("Petty Cash").getByText("Ends in 15 days")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Resume Subscription" }));
    expect(push).toHaveBeenCalledWith("/subscription/subscriptions?entity=e1&tick=PETTY_CASH");
  });

  it("03-F: both suspended, the banner, and 'here' opens the company's billing account", async () => {
    await show(FIXTURES.F);
    expect(screen.getAllByText("Subscription Suspended")).toHaveLength(2);
    // One Reactivate for the company, not one per card (the user, 2026-12-11): it opens the
    // list's row with every suspended module ticked.
    const reactivate = screen.getAllByRole("button", { name: "Reactivate Subscription" });
    expect(reactivate).toHaveLength(1);
    await userEvent.click(reactivate[0]);
    expect(push).toHaveBeenCalledWith(
      "/subscription/subscriptions?entity=e1&tick=PETTY_CASH,PAYMENT_REQUEST",
    );
    const banner = screen.getByRole("alert");
    expect(banner).toHaveTextContent("Payment failed. Update your payment method here.");
    await userEvent.click(within(banner).getByRole("button", { name: "here" }));
    // the failed card is the billing account's, so 08-B by `?entity=` (2026-09-29)
    expect(push).toHaveBeenCalledWith("/subscription/billing?entity=e1");
  });

  it("Start Free Trial asks first (04-G), then posts and lands on the list's row", async () => {
    await show(FIXTURES.A);
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ modules: { PAYMENT_REQUEST: true } }), { status: 200 }),
    );

    await userEvent.click(screen.getByRole("button", { name: "Start Free Trial" }));

    const dialog = within(screen.getByRole("dialog"));
    // the design's copy, word for word
    expect(dialog.getByText(/You've activated free trial for Payment Request\./)).toBeVisible();
    expect(
      dialog.getByText(/You can activate the subscription anytime for uninterrupted access/),
    ).toBeVisible();
    // the lockup: "Start" and "Free Trial for" are always the first two lines, the module's
    // name the third - and the spaces around the breaks keep the spoken name readable
    expect(titleLines(dialog.getByRole("heading", { level: 2 }))).toEqual([
      "Start",
      "Free Trial for",
      "Payment Request",
    ]);
    expect(screen.getByRole("dialog")).toHaveAccessibleName("Start Free Trial for Payment Request");
    expect(fetchMock).toHaveBeenCalledTimes(1); // nothing posted yet

    serve(FIXTURES.B); // the after-model: the trial now shows on Payment Request
    await userEvent.click(dialog.getByRole("button", { name: "Confirm" }));

    // The news is told HERE, in the cards' place (the user, 2026-10-08) - the page is not left
    // for the list any more, so there is no "Back to Manage Subscriptions" at the end of a
    // journey that began on this page.
    const landed = await waitFor(() => {
      const el = document.querySelector("[data-result]");
      expect(el).not.toBeNull();
      return el as HTMLElement;
    });
    expect(within(landed).getByText("Congratulations!")).toBeVisible();
    expect(within(landed).getByText(/free trial has started/)).toBeVisible();
    expect(within(landed).getByRole("button", { name: "Back to Entity" })).toBeVisible();
    expect(push).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).toBeNull();
    const [url, init] = fetchMock.mock.calls[1];
    expect(String(url)).toBe(`${env.SUBSCRIPTION_API_URL}/api/entities/e1/modules/start-trial`);
    expect(JSON.parse(String(init?.body))).toEqual({ codes: ["PAYMENT_REQUEST"] });
  });

  // A trial establishes no SUBSCRIBER (the user, 2026-10-08). The button on a running trial
  // becomes Activate Subscription, and pressing it asks which billing account pays - here on
  // the page, since a company nobody pays for is in nobody's billing relationship yet.
  describe("Activate Subscription", () => {
    const unactivated: ModulePage = { ...FIXTURES.A, has_subscriber: false };

    it("replaces Manage Subscription on an unconfirmed trial, and leaves Start Free Trial", async () => {
      await show(unactivated);

      expect(
        under("Petty Cash").getByRole("button", { name: "Activate Subscription" }),
      ).toBeVisible();
      expect(screen.queryByRole("button", { name: "Manage Subscription" })).toBeNull();
      // Anyone may still start a free trial: it is free and commits nobody.
      expect(
        under("Payment Request").getByRole("button", { name: "Start Free Trial" }),
      ).toBeVisible();
      // The card itself is unchanged - only the button differs.
      expect(card("Petty Cash").getByText("3 days remaining")).toBeVisible();
    });

    it("both trials unconfirmed draw ONE button, not one per card", async () => {
      // The act is per COMPANY - confirming billing stamps every module row at once - so two
      // buttons would be the same button twice (the user, 2026-10-08).
      await show({ ...FIXTURES.B, has_subscriber: false });

      expect(screen.getAllByRole("button", { name: "Activate Subscription" })).toHaveLength(1);
      // Drawn once between the cards, as the shared Manage Subscription is, not under either.
      expect(
        under("Petty Cash").queryByRole("button", { name: "Activate Subscription" }),
      ).toBeNull();
    });

    /** The AFTER-model: the trial now converts, so `needs_card` is false and it reads confirmed. */
    const confirmed: ModulePage = {
      ...FIXTURES.A,
      has_subscriber: true,
      cards: FIXTURES.A.cards.map((c) =>
        c.code === "PETTY_CASH" ? { ...c, needs_card: false, needs_consent_only: false } : c,
      ),
    };

    /** Press Activate, pick the account, confirm, confirm the modal - and land. */
    async function activate(after: ModulePage) {
      fetchMock.mockResolvedValueOnce(
        new Response(JSON.stringify(ACCOUNTS), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      );
      await userEvent.click(screen.getByRole("button", { name: "Activate Subscription" }));
      const sheet = within(await screen.findByRole("dialog", { name: "Billing Accounts" }));
      fetchMock.mockResolvedValueOnce(
        new Response(JSON.stringify({ ok: true, charged: false }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      );
      serve(after);
      await userEvent.click(sheet.getByRole("button", { name: "Confirm" }));
      const modal = await screen.findByRole("dialog", { name: /^Activate/ });
      await userEvent.click(within(modal).getByRole("button", { name: /^Confirm/ }));
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    }

    it("asks which account pays, then confirms billing in one request", async () => {
      await show(unactivated);
      fetchMock.mockResolvedValueOnce(
        new Response(JSON.stringify(ACCOUNTS), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      );

      await userEvent.click(screen.getByRole("button", { name: "Activate Subscription" }));

      // Billing Accounts asks FIRST - no modal before it (the owner, 2026-11-11).
      const sheet = within(await screen.findByRole("dialog", { name: "Billing Accounts" }));
      expect(screen.getAllByRole("dialog")).toHaveLength(1);
      expect(sheet.getByText("Choose the account that pays for Olive & Vine Ltd.")).toBeVisible();
      expect(fetchMock).toHaveBeenCalledTimes(2); // read the accounts, posted nothing

      fetchMock.mockResolvedValueOnce(
        new Response(JSON.stringify({ ok: true, charged: false }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      );
      serve(confirmed); // the AFTER-model the result is diffed against
      await userEvent.click(sheet.getByRole("button", { name: "Confirm" }));

      // Confirmed: the section-06 modal, built from the modules confirmed, celebrates it - one
      // button, nothing to go back to - and the result waits for its Confirm.
      const modal = await screen.findByRole("dialog", { name: /^Activate/ });
      expect(screen.getAllByRole("dialog")).toEqual([modal]);
      expect(within(modal).queryByRole("button", { name: "Go back" })).toBeNull();
      expect(document.querySelector("[data-result]")).toBeNull();
      await userEvent.click(within(modal).getByRole("button", { name: /^Confirm/ }));

      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
      const [url, init] = fetchMock.mock.calls[2];
      expect(String(url)).toBe(
        `${env.SUBSCRIPTION_API_URL}/api/entities/e1/modules/activate-subscription`,
      );
      // The running trials this page lists, confirmed one module at a time (the owner,
      // 2026-12-11) - all running, so nothing is charged and nothing lapsed is bought back.
      expect(JSON.parse(String(init?.body))).toEqual({
        account: "acc-company-a",
        codes: ["PETTY_CASH"],
      });

      // It LANDS ON ITS RESULT, in the cards' place - not a toast (the user, 2026-10-08).
      const landed = await waitFor(() => {
        const el = document.querySelector("[data-result]");
        expect(el).not.toBeNull();
        return el as HTMLElement;
      });
      expect(landed).toHaveAttribute("data-result", "celebrate");
      expect(within(landed).getByText("Congratulations!")).toBeVisible();
      expect(within(landed).getByText(/is confirmed\./)).toBeVisible();
      expect(landed.querySelector("[data-money]")).not.toBeNull();
      expect(screen.queryByRole("heading", { level: 3, name: "Modules" })).toBeNull();
      expect(screen.queryByRole("article", { name: "Petty Cash" })).toBeNull();
      expect(screen.queryByRole("status")).toBeNull(); // no toast beside it
    });

    it("the result's button goes back to the company, and the chrome stays", async () => {
      await show(unactivated);
      await activate(confirmed);

      // The settings chrome is still there - the person is inside Settings, and the tabs are
      // their way out.
      expect(screen.getByRole("heading", { level: 1, name: "Settings" })).toBeVisible();
      expect(
        within(screen.getByRole("navigation", { name: "Settings sections" })).getByText(
          "Module & Subscription",
        ),
      ).toHaveAttribute("aria-current", "page");

      await userEvent.click(screen.getByRole("button", { name: "Back to Entity" }));
      // The COMPANY's own page, not the payer's portal: that is where this journey began.
      expect(push).toHaveBeenCalledWith("/entity/e1/olive-and-vine-ltd");
    });

    it("the single shared button activates - it must not navigate to the list", async () => {
      // Both trials unconfirmed draw ONE button; it was wired to `manage` and silently took
      // the person to Manage Subscriptions instead of activating.
      await show({ ...FIXTURES.B, has_subscriber: false });
      fetchMock.mockResolvedValueOnce(
        new Response(JSON.stringify(ACCOUNTS), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      );

      await userEvent.click(screen.getByRole("button", { name: "Activate Subscription" }));

      expect(await screen.findByRole("dialog", { name: "Billing Accounts" })).toBeVisible();
      expect(push).not.toHaveBeenCalled();
    });

    it("a 402 asks the sheet again in the API's own words", async () => {
      await show(unactivated);
      fetchMock.mockResolvedValueOnce(
        new Response(JSON.stringify(ACCOUNTS), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      );

      await userEvent.click(screen.getByRole("button", { name: "Activate Subscription" }));
      const sheet = within(await screen.findByRole("dialog", { name: "Billing Accounts" }));

      fetchMock.mockResolvedValueOnce(
        new Response(JSON.stringify({ error: "Choose a billing account for this entity." }), {
          status: 402,
          headers: { "Content-Type": "application/json" },
        }),
      );
      fetchMock.mockResolvedValueOnce(
        new Response(JSON.stringify(ACCOUNTS), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      );
      await userEvent.click(sheet.getByRole("button", { name: "Confirm" }));

      // Still asking, with the refusal on it - the company is as subscriber-less as it was.
      const again = within(await screen.findByRole("dialog", { name: "Billing Accounts" }));
      expect(await again.findByRole("alert")).toHaveTextContent(
        "Choose a billing account for this entity.",
      );
    });
  });

  it("Go back from the trial dialog posts nothing", async () => {
    await show(FIXTURES.A);

    await userEvent.click(screen.getByRole("button", { name: "Start Free Trial" }));
    await userEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", { name: "Go back" }),
    );

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(card("Payment Request").getByText("30 days trial available")).toBeInTheDocument();
  });

  it("someone who may not manage sees the cards, no buttons, and who does", async () => {
    await show(NON_MANAGER);
    const main = pageContent();
    expect(main.getByRole("article", { name: "Petty Cash" })).toBeInTheDocument();
    // the header's hamburger and the settings rail are not the page's
    expect(main.queryByRole("button")).toBeNull();
    const notice = screen.getByText(whole(contactSubscriber("Priya Chan", "priya@example.com")));
    // the user, 2026-12-09: the notice sits below the cards, not under the description
    const lastCard = main.getByRole("article", { name: "Payment Request" });
    expect(
      lastCard.compareDocumentPosition(notice) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(screen.getByRole("link", { name: "priya@example.com" })).toHaveAttribute(
      "href",
      "mailto:priya@example.com",
    );
  });

  it("a non-admin on a company with no payer is told only admins can change modules", async () => {
    await show(NOT_ADMIN);
    expect(pageContent().queryByRole("button")).toBeNull();
    expect(screen.getByText("Only admins can change modules.")).toBeInTheDocument();
  });

  // Owner, 2026-11-13: only the company's subscriber changes it; with none assigned, nobody may.
  it("a company with no subscriber assigned says so and offers no button", async () => {
    await show({ ...NOT_ADMIN, subscriber_set: false });
    expect(pageContent().queryByRole("button")).toBeNull();
    expect(screen.getByText(UNASSIGNED)).toBeInTheDocument();
  });

  it.each(["A", "B", "C", "D", "E", "F"] as FixtureFrame[])(
    "frame 03-%s renders both cards",
    async (frame) => {
      await show(FIXTURES[frame]);
      expect(screen.getByRole("article", { name: "Petty Cash" })).toBeInTheDocument();
      expect(screen.getByRole("article", { name: "Payment Request" })).toBeInTheDocument();
    },
  );
});
