// The Manage Subscriptions list in a browser, over a STUBBED API (features/subscription/
// __fixtures__/subscriptions served by page.route): the list from the landing (which is
// /subscription/subscriptions - /subscription itself is the overview, section 08-A), the transfer
// card, a row's cells, the ⋮ menu, the Start Trial dialog posting with the company's id, search,
// the empty state, a row opened in place (Figma 05·A, served from __fixtures__/modulePage), a tick
// pending (05·B), the modal that asks (06), where its confirmation lands (05·C), and what asks
// when it fails or gets interrupted (06·B).
// Stand-in credentials when E2E_* are unset (nothing reaches the API); located inside `main`.
import { expect, test, type Page } from "@playwright/test";

import {
  SUBSCRIPTION_API_URL,
  bounceFlaskHandoff,
  credentials,
  handoff,
  requireApp,
} from "../../../e2e/helpers";
import { ACCOUNTS } from "../__fixtures__/billing";
import { RESULT_FIXTURES, SUMMARY_FIXTURES, WALLET } from "../__fixtures__/modulePage";
import { ENTITIES, INCOMING_TRANSFERS, subscriptionsPage } from "../__fixtures__/subscriptions";
import type { PayerSubscriptions } from "../api/payerPortal";
import { MULTI_BILLING_ACCOUNTS } from "../lib/billingAccountRule";

const STUB_CREDS = {
  secret: "stub-the-api-never-sees-this",
  userId: "u-e2e",
  entityId: "",
  entityName: "",
};
const creds = () => credentials() ?? STUB_CREDS;
const body = (page: Page) => page.getByRole("main");

async function stubApi(
  page: Page,
  list: PayerSubscriptions,
  transfers: unknown[] = [],
  moves: unknown[] = [],
) {
  const posts: { url: string; body: unknown; entity: string | null }[] = [];
  // A result's Back to Manage Subscriptions trades a company's token (real credentials name
  // one) for an unscoped one through Flask's handoff: answered as Flask would.
  await bounceFlaskHandoff(page, creds());
  await page.route(`${SUBSCRIPTION_API_URL}/api/me/subscriptions/transfers`, (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ transfers }),
    }),
  );
  await page.route(`${SUBSCRIPTION_API_URL}/api/me/subscriptions?*`, (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(list) }),
  );
  // The open row's two reads: every company opens as 05·A's M45 (one active, one cancelling).
  await page.route(`${SUBSCRIPTION_API_URL}/api/entities/*/modules`, (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(SUMMARY_FIXTURES.M45),
    }),
  );
  await page.route(`${SUBSCRIPTION_API_URL}/api/me/billing/entity-payment-method?*`, (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(WALLET) }),
  );
  // What the overview (08-A) reads besides the list, when a result sends the journey back to it:
  // unstubbed, it would reach the real API with the stand-in token and the 401 would hand the
  // browser back to Minty's sign-in.
  await page.route(`${SUBSCRIPTION_API_URL}/api/me/billing/accounts`, (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(ACCOUNTS) }),
  );
  // "Billing Accounts" after a billing change's Confirm: the company goes on the account picked
  // (recorded in `moves`, apart from the module actions).
  await page.route(`${SUBSCRIPTION_API_URL}/api/me/billing/accounts/move`, (route) => {
    moves.push(route.request().postDataJSON());
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ ...ACCOUNTS, moved: null }),
    });
  });
  await page.route(`${SUBSCRIPTION_API_URL}/api/entities/*/modules/**`, (route) => {
    const req = route.request();
    posts.push({
      url: req.url(),
      body: req.postDataJSON(),
      entity: req.headers()["x-entity-id"] ?? null,
    });
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ ok: true }),
    });
  });
  return posts;
}

test.describe("manage subscriptions", () => {
  test.beforeEach(async () => {
    await requireApp();
  });

  test("04-A: the landing lands on the list with its rows, the transfer card and the sections", async ({
    page,
  }) => {
    await stubApi(page, subscriptionsPage(), INCOMING_TRANSFERS);
    await handoff(page, creds(), "/subscription/subscriptions", { entity_id: "" });

    await expect(
      body(page).getByRole("heading", { level: 1, name: "Manage Subscriptions" }),
    ).toBeVisible();
    await expect(body(page).getByText("New Company Limited")).toBeVisible();
    await expect(
      body(page).getByRole("heading", {
        name: `Active Subscriptions (${ENTITIES.length - 1} entities)`,
      }),
    ).toBeVisible();
    await expect(
      body(page).getByRole("heading", { name: "Suspended Subscriptions (1 entity)" }),
    ).toBeVisible();
    await expect(body(page).getByRole("alert")).toContainText("Payment failed.");
    const kestrel = body(page).locator("li", { hasText: "Kestrel Foods Limited" });
    await expect(kestrel.getByText("3 days remaining")).toBeVisible();
    await expect(kestrel.getByRole("button", { name: /^Start Trial ·/ })).toBeVisible();
  });

  test("the ⋮ menu shows the items the row's states call for", async ({ page }) => {
    await stubApi(page, subscriptionsPage());
    await handoff(page, creds(), "/subscription/subscriptions", { entity_id: "" });

    await body(page).getByRole("button", { name: "Actions for Solera Group Limited" }).click();
    // cancelling: no Request transfer, but Revert cancellation; never Reactivate (the user, 2026-12-11)
    await expect(page.getByRole("menuitem")).toHaveText([
      "Cancel subscription",
      "Revert cancellation",
    ]);
    // 05·D: Cancel subscription is the tick of every active module - the row opens, the modal
    // asks for exactly that change (M45 for everyone: Petty Cash active, nothing else ticked).
    await page.getByRole("menuitem", { name: "Cancel subscription" }).click();
    const ask = page.getByRole("dialog", { name: "Cancel Subscription?" });
    await expect(ask).toBeVisible();
    await expect(ask).toContainText("Solera Group Limited");
    await ask.getByRole("button", { name: "Go back" }).click();
    const opened = body(page).locator("li[data-open]");
    await expect(opened).toHaveAttribute("data-entity", "e-solera-group-limited");
    await expect(
      opened.getByRole("checkbox", { name: "Petty Cash subscription" }),
    ).not.toBeChecked();
    await expect(opened.locator("[data-chip]")).toHaveText("Removing");
    // Request transfer is still a seam to the change-subscriber page (a row with nothing cancelling).
    await body(page).getByRole("button", { name: "Actions for Nexora Health Limited" }).click();
    await page.getByRole("menuitem", { name: "Request transfer" }).click();
    await page.waitForURL(
      (u) =>
        u.pathname === "/subscription/subscriptions/subscriber" &&
        u.searchParams.get("entity") === "e-nexora-health-limited",
    );
  });

  test("04-G: Start Trial asks, then posts with the company's id and the list reloads", async ({
    page,
  }) => {
    const posts = await stubApi(page, subscriptionsPage());
    await handoff(page, creds(), "/subscription/subscriptions", { entity_id: "" });

    await body(page)
      .getByRole("button", { name: "Start Trial · Petty Cash · Harbour & Vine Limited" })
      .click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText("Harbour & Vine Limited");
    await dialog.getByRole("button", { name: "Confirm" }).click();
    await expect(dialog).toBeHidden();

    expect(posts).toEqual([
      {
        url: `${SUBSCRIPTION_API_URL}/api/entities/e-harbour-vine-limited/modules/start-trial`,
        body: { codes: ["PETTY_CASH"] },
        entity: "e-harbour-vine-limited",
      },
    ]);
  });

  test("search narrows the list and says so when nothing matches", async ({ page }) => {
    await stubApi(page, subscriptionsPage());
    await handoff(page, creds(), "/subscription/subscriptions", { entity_id: "" });

    await body(page).getByRole("searchbox").fill("kestrel");
    await expect(
      body(page).getByRole("heading", { name: "Active Subscriptions (1 entity)" }),
    ).toBeVisible();
    await body(page).getByRole("searchbox").fill("acme holdings");
    await expect(body(page).getByText("Nothing matched that.")).toBeVisible();
  });

  test("04-B: nothing paid for", async ({ page }) => {
    await stubApi(page, subscriptionsPage([]));
    await handoff(page, creds(), "/subscription/subscriptions", { entity_id: "" });
    await expect(body(page).getByText("You're not paying for anything yet.")).toBeVisible();
    await expect(body(page).getByRole("link", { name: "Go to entity list" })).toBeVisible();
  });

  // A trial establishes no SUBSCRIBER (the user, 2026-10-08), and the list carries the companies
  // nobody pays for to their admins - so one is reachable here rather than invisible. Activating
  // is asked INSIDE the open row, in Confirm Subscription Change's place.
  const unactivatedList = () => {
    const [first, ...rest] = ENTITIES;
    const unactivated = { ...first, subscriber: null, has_subscriber: false };
    return { unactivated, list: subscriptionsPage([unactivated, ...rest]) };
  };

  test("a company with no subscriber activates from the open row, not the closed one", async ({
    page,
  }) => {
    const { unactivated, list } = unactivatedList();
    const posts = await stubApi(page, list);
    await handoff(page, creds(), "/subscription/subscriptions", { entity_id: "" });

    const row = body(page).locator(`li[data-entity='${unactivated.entity_id}']`);
    // The CLOSED row offers nothing.
    await expect(row.getByRole("button", { name: /Activate Subscription/ })).toHaveCount(0);

    await row.getByRole("button", { name: `Open ${unactivated.entity_name}` }).click();
    const panel = body(page).getByRole("region", { name: "Subscription Summary" });
    await expect(panel).toBeVisible();
    // Nothing ticked: the panel offers NO act at all (the user, 2026-10-08 - the button must
    // not sit under "No pending changes").
    await expect(panel.getByRole("button", { name: "Activate Subscription" })).toHaveCount(0);
    await expect(panel.getByRole("button", { name: "Confirm Subscription Change" })).toHaveCount(0);

    // Ticked (M45's cancelling Payment Request, restored - the same tick the 06 test uses), it
    // is Activate Subscription that appears in Confirm Subscription Change's slot: a company
    // with no subscriber has to get one before anything can be confirmed.
    await row.getByRole("checkbox", { name: "Payment Request subscription" }).click();
    const activate = panel.getByRole("button", { name: "Activate Subscription" });
    await expect(activate).toBeVisible({ timeout: 15_000 });
    await expect(panel.getByRole("button", { name: "Confirm Subscription Change" })).toHaveCount(0);
    await activate.click();

    if (MULTI_BILLING_ACCOUNTS) {
      // The same Billing Accounts sheet Manage Subscriptions asks a change with - FIRST, with no
      // modal before it (the owner, 2026-11-11).
      const sheet = page.getByRole("dialog", { name: "Billing Accounts" });
      await expect(sheet).toBeVisible();
      await expect(page.getByRole("dialog")).toHaveCount(1);
      expect(posts).toEqual([]);
      await sheet.getByRole("button", { name: "Confirm" }).click();
    }
    // One account per payer (owner, 2026-12-12): the payer's one account can pay, so there is
    // nothing to choose - no sheet, and it is the account activated on.

    // TWO posts, in order: the activation, then the tick it was asked about (the user,
    // 2026-10-08). M45's Payment Request is cancelling, so restoring it is `renew`.
    await expect.poll(() => posts.length).toBe(2);
    expect(posts[0].url).toContain(
      `/api/entities/${unactivated.entity_id}/modules/activate-subscription`,
    );
    // No `codes` on the activation: naming them is its own way to buy a lapsed module back,
    // and the apply pass already owns that path. One charging path, charged once.
    expect(posts[0].body).toEqual({ account: "acc-company-a" });
    expect(posts[1].url).toContain(`/api/entities/${unactivated.entity_id}/modules/renew`);
    if (!MULTI_BILLING_ACCOUNTS) {
      await expect(page.getByRole("dialog", { name: "Billing Accounts" })).toHaveCount(0);
    }

    // Done: the SAME section-06 modal a change celebrates in, word for word - one button.
    const unlock = page.getByRole("dialog", { name: "You have unlocked Super Minty" });
    await expect(unlock).toContainText(unactivated.entity_name);
    await expect(unlock.getByRole("button", { name: "Go back" })).toHaveCount(0);
    await unlock.getByRole("button", { name: "Confirm" }).click();

    // And it lands on its result, as every other confirm on this screen does. The stub serves
    // one model for every read, so before === after - assert the frame, not the sentence.
    const landed = body(page).locator("[data-result]");
    await expect(landed).toBeVisible();
    await expect(
      landed.getByRole("button", { name: "Back to Manage Subscriptions" }),
    ).toBeVisible();
  });

  // 360 / 768 / 1440 - the three widths the Responsive UI rules name.
  for (const width of [360, 768, 1440]) {
    test(`at ${width}px Activate Subscription is a real tap target and nothing overflows`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 780 });
      const { unactivated, list } = unactivatedList();
      await stubApi(page, list);
      await handoff(page, creds(), "/subscription/subscriptions", { entity_id: "" });

      const row = body(page).locator(`li[data-entity='${unactivated.entity_id}']`);
      await row.getByRole("button", { name: `Open ${unactivated.entity_name}` }).click();
      // The button is gated on a pending selection, so tick one first.
      await row.getByRole("checkbox", { name: "Payment Request subscription" }).click();
      const activate = body(page)
        .getByRole("region", { name: "Subscription Summary" })
        .getByRole("button", { name: "Activate Subscription" });
      await expect(activate).toBeVisible({ timeout: 15_000 });
      expect((await activate.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      // The page itself never scrolls sideways (the Responsive UI rules).
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
      ).toBe(true);

      // And the sheet it opens is full-width rather than a desktop dialog squeezed onto a phone.
      // (One account per payer: there is no sheet - the one account is used.)
      await activate.click();
      if (MULTI_BILLING_ACCOUNTS) {
        const sheet = page.getByRole("dialog", { name: "Billing Accounts" });
        await expect(sheet).toBeVisible();
        expect((await sheet.boundingBox())!.width).toBeLessThanOrEqual(width);
      } else {
        await expect(
          page.getByRole("dialog", { name: "You have unlocked Super Minty" }),
        ).toBeVisible();
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
        ).toBe(true);
      }
    });
  }

  // R1 + R2 (owner, 2026-11-10), at a phone first: during a free trial the tick means "continue
  // on a paid plan when the trial ends". Unticking only stops that - nothing says cancel - and
  // the tick is reversible as often as the admin likes: untick, tick, untick each saves.
  // Owner, 2026-11-12: every admin and accountant SEES a company's subscription; only its
  // subscriber changes it. The API lists such a company with `can_manage: false`.
  for (const width of [360, 768, 1440]) {
    test(`at ${width}px a company someone else pays for is read-only, the subscriber named, nothing overflowing`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 780 });
      const [first, ...rest] = ENTITIES;
      const viewed = {
        ...first,
        subscriber: { id: "u-payer", name: "Olive Owner", email: "olive@acme.test" },
        has_subscriber: true,
        can_manage: false,
      };
      const posts = await stubApi(page, subscriptionsPage([viewed, ...rest]));
      const cards: string[] = [];
      page.on("request", (req) => {
        if (req.url().includes("/api/me/billing/entity-payment-method")) cards.push(req.url());
      });
      await handoff(page, creds(), "/subscription/subscriptions", { entity_id: "" });

      const row = body(page).locator(`li[data-entity='${viewed.entity_id}']`);
      await expect(row).toBeVisible();
      await expect(row.getByRole("button", { name: /^(Start Trial|Subscribe) ·/ })).toHaveCount(0);
      await expect(
        row.getByRole("button", { name: `Actions for ${viewed.entity_name}` }),
      ).toHaveCount(0);

      await row.getByRole("button", { name: `Open ${viewed.entity_name}` }).click();
      const open = body(page).locator(`li[data-entity='${viewed.entity_id}'][data-open]`);
      await expect(
        open.getByText(/Please contact the subscriber, Olive Owner \(olive@acme\.test\)/),
      ).toBeVisible({
        timeout: 15_000,
      });
      await expect(open.getByRole("region", { name: "Subscription Summary" })).toBeVisible();
      await expect(open.getByRole("checkbox")).toHaveCount(0);
      await expect(open.getByRole("button", { name: "Change" })).toHaveCount(0);
      await expect(open.getByRole("button", { name: /Start Free Trial/ })).toHaveCount(0);
      // The page itself never scrolls sideways (the Responsive UI rules).
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
      ).toBe(true);
      if (process.env.E2E_SHOTS) {
        await open.screenshot({ path: `${process.env.E2E_SHOTS}/read-only-${width}.png` });
      }
      expect(posts).toEqual([]);
      expect(cards).toEqual([]);
    });
  }

  // Owner, 2026-11-13: a company nobody holds yet is view-only for every admin and accountant
  // until its subscriber is assigned.
  for (const width of [360, 768, 1440]) {
    test(`at ${width}px a company with no subscriber says so and offers nothing`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 780 });
      const [first, ...rest] = ENTITIES;
      const unassigned = {
        ...first,
        subscriber: null,
        has_subscriber: false,
        subscriber_set: false,
        can_manage: false,
      };
      const posts = await stubApi(page, subscriptionsPage([unassigned, ...rest]));
      await handoff(page, creds(), "/subscription/subscriptions", { entity_id: "" });

      const row = body(page).locator(`li[data-entity='${unassigned.entity_id}']`);
      await expect(row).toBeVisible();
      await expect(row.getByRole("button", { name: /^(Start Trial|Subscribe) ·/ })).toHaveCount(0);
      await row.getByRole("button", { name: `Open ${unassigned.entity_name}` }).click();
      const open = body(page).locator(`li[data-entity='${unassigned.entity_id}'][data-open]`);
      await expect(
        open.getByText("This entity's subscriber hasn't been set yet", { exact: false }),
      ).toBeVisible({ timeout: 15_000 });
      await expect(open.getByRole("checkbox")).toHaveCount(0);
      await expect(
        open.getByRole("button", { name: /Activate Subscription|Start Free Trial/ }),
      ).toHaveCount(0);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
      ).toBe(true);
      if (process.env.E2E_SHOTS) {
        await open.screenshot({ path: `${process.env.E2E_SHOTS}/unassigned-${width}.png` });
      }
      expect(posts).toEqual([]);
    });
  }

  test("at 360px a trial's tick: untick, tick, untick - each saves, nothing says cancel", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 780 });
    await stubApi(page, subscriptionsPage());
    // The API's answers, in turn: `cancel` leaves the trial not continuing (NX21a), `renew`
    // puts it back (N21a). Registered after stubApi's, so these answer first.
    let state = SUMMARY_FIXTURES.N21a;
    const actions: string[] = [];
    await page.route(`${SUBSCRIPTION_API_URL}/api/entities/*/modules`, (route) =>
      route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(state) }),
    );
    await page.route(`${SUBSCRIPTION_API_URL}/api/entities/*/modules/**`, (route) => {
      const action = new URL(route.request().url()).pathname.split("/").pop()!;
      actions.push(action);
      if (action === "cancel") state = SUMMARY_FIXTURES.NX21a;
      if (action === "renew") state = SUMMARY_FIXTURES.N21a;
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ ok: true }),
      });
    });
    const address = "/subscription/subscriptions?entity=e-kestrel-foods-limited";
    await handoff(page, creds(), address, { entity_id: "" });
    const row = body(page).locator("li[data-entity='e-kestrel-foods-limited']");
    const tick = row.getByRole("checkbox", { name: "Petty Cash subscription" });
    const confirm = row.getByRole("button", { name: "Confirm Subscription Change" });

    // Untick: the question names the trial's end, never a cancellation; the result row too.
    await expect(tick).toBeChecked();
    await tick.click();
    await confirm.click();
    const stop = page.getByRole("dialog", { name: "Stop Petty Cash after the trial?" });
    await expect(stop).toBeVisible();
    await expect(stop).not.toContainText(/cancel|remov/i);
    await stop.getByRole("button", { name: "Confirm Change" }).click();
    await expect.poll(() => actions).toEqual(["cancel"]);
    const landed = body(page).locator("[data-result]");
    await expect(landed).toHaveAttribute("data-result", "updated");
    await expect(landed).toContainText("Petty Cash's trial ends on");
    await expect(landed).not.toContainText(/cancel/i);

    // Saved: still a trial, unticked, and ticking it again resumes it (`renew`).
    await page.goto(address);
    await expect(tick).not.toBeChecked();
    await expect(row).toContainText("Trial");
    await expect(row).not.toContainText(/cancel/i);
    await tick.click();
    await confirm.click();
    // It bills: which account pays first, then "Continue Petty Cash" once it is done.
    await page
      .getByRole("dialog", { name: "Billing Accounts" })
      .getByRole("button", { name: "Confirm" })
      .click();
    await expect.poll(() => actions).toEqual(["cancel", "renew"]);
    const resume = page.getByRole("dialog", { name: "Continue Petty Cash" });
    await expect(resume).not.toContainText(/cancel/i);
    await resume.getByRole("button", { name: "Confirm" }).click();

    // And unticked once more: no dead end.
    await page.goto(address);
    await expect(tick).toBeChecked();
    await tick.click();
    await confirm.click();
    await page
      .getByRole("dialog", { name: "Stop Petty Cash after the trial?" })
      .getByRole("button", { name: "Confirm Change" })
      .click();
    await expect.poll(() => actions).toEqual(["cancel", "renew", "cancel"]);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
    ).toBe(true);
  });

  test("the module page's Manage Subscription lands on the company's row, opened", async ({
    page,
  }) => {
    await stubApi(page, subscriptionsPage());
    await handoff(page, creds(), "/subscription/subscriptions?entity=e-solera-group-limited", {
      entity_id: "",
    });
    const row = body(page).locator("li[data-entity='e-solera-group-limited']");
    await expect(row).toBeInViewport();
    await expect(row.getByRole("region", { name: "Subscription Summary" })).toBeVisible();
  });

  test("the whole row opens a company; its own controls do not", async ({ page }) => {
    await stubApi(page, subscriptionsPage());
    await handoff(page, creds(), "/subscription/subscriptions", { entity_id: "" });

    // The card, not the chevron (nor the name, which is a link).
    await body(page)
      .locator("li[data-entity='e-kestrel-foods-limited']")
      .click({ position: { x: 6, y: 6 } });
    const opened = body(page).locator("li[data-open]");
    await expect(opened).toHaveAttribute("data-entity", "e-kestrel-foods-limited");

    // The ⋮ INSIDE the open row: its menu opens and the row stays open (it renders inline, so
    // the click passes through the strip on its way up).
    await opened.getByRole("button", { name: "Actions for Kestrel Foods Limited" }).click();
    await expect(page.getByRole("menuitem").first()).toBeVisible();
    await expect(body(page).locator("li[data-open]")).toHaveCount(1);
    await page.keyboard.press("Escape");

    // The strip closes it, as the chevron does - beside the name, which is a link.
    const strip = opened
      .getByRole("heading", { level: 3, name: "Kestrel Foods Limited" })
      .locator("..");
    const { width } = (await strip.boundingBox())!;
    await strip.click({ position: { x: width - 140, y: 4 } });
    await expect(body(page).locator("li[data-open]")).toHaveCount(0);
  });

  for (const width of [360, 768, 1440]) {
    test(`at ${width}px a company's name opens its module settings, closed or open`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 780 });
      await stubApi(page, subscriptionsPage());
      await handoff(page, creds(), "/subscription/subscriptions", { entity_id: "" });
      const name = "Kestrel Foods Limited";
      // The exact address is pinned by the unit test (modulesPath); Playwright cannot load
      // @minty/shared's .ts, so here it is the company's Module tab by shape.
      const href = /^\/entity\/[^/]+\/kestrel[^/]*\/settings\/modules$/i;
      const row = body(page).locator("li[data-entity='e-kestrel-foods-limited']");

      const closed = row.getByRole("link", { name });
      await expect(closed).toHaveAttribute("href", href);
      expect((await closed.boundingBox())!.height).toBeGreaterThanOrEqual(44);

      await row.getByRole("button", { name: `Open ${name}` }).click();
      const open = row.getByRole("heading", { level: 3, name }).getByRole("link", { name });
      await expect(open).toHaveAttribute("href", href);
      expect((await open.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
      ).toBe(true);

      await open.click();
      await expect(page).toHaveURL((url) => href.test(url.pathname));
    });
  }

  test("a module card's Activate / Resume lands on the row with that module ticked", async ({
    page,
  }) => {
    const posts = await stubApi(page, subscriptionsPage());
    // Every company opens as M45 here: Payment Request is winding down, so ticking it resumes.
    await handoff(
      page,
      creds(),
      "/subscription/subscriptions?entity=e-solera-group-limited&tick=PAYMENT_REQUEST",
      { entity_id: "" },
    );

    const row = body(page).locator("li[data-entity='e-solera-group-limited']");
    await expect(row.getByRole("region", { name: "Subscription Summary" })).toBeVisible();
    // The tick waits for the row's own read, then shows as any other pending change would.
    await expect(row.getByRole("checkbox", { name: "Payment Request subscription" })).toBeChecked();
    await expect(row.locator("[data-chip]")).toHaveText("Restoring");
    await expect(row.getByRole("button", { name: "Confirm Subscription Change" })).toBeVisible();
    // Arriving asks nothing and posts nothing - the person confirms.
    await expect(page.getByRole("dialog")).toHaveCount(0);
    expect(posts).toEqual([]);
  });

  test("05·A: the chevron opens a row in place - cards, ticks, the summary, the seams", async ({
    page,
  }) => {
    await stubApi(page, subscriptionsPage());
    await handoff(page, creds(), "/subscription/subscriptions", { entity_id: "" });

    await body(page).getByRole("button", { name: "Open Kestrel Foods Limited" }).click();
    const row = body(page).locator("li[data-open]");
    await expect(row).toHaveAttribute("data-entity", "e-kestrel-foods-limited");
    const panel = row.getByRole("region", { name: "Subscription Summary" });
    await expect(panel).toBeVisible();
    // M45: Petty Cash active and ticked, Payment Request cancelling and unticked.
    await expect(row.getByRole("checkbox", { name: "Petty Cash subscription" })).toBeChecked();
    await expect(
      row.getByRole("checkbox", { name: "Payment Request subscription" }),
    ).not.toBeChecked();
    await expect(panel.getByText("(Cancellation in progress)")).toBeVisible();
    await expect(panel.getByText("HKD 400")).toBeVisible();
    await expect(panel.getByText("Future Subscription")).toBeVisible();
    await expect(panel.getByText("HKD 280")).toBeVisible();
    await expect(row.getByText(/was originally created/)).toBeVisible();
    // One open at a time: opening another closes this one.
    await body(page).getByRole("button", { name: "Open Mino Market Limited" }).click();
    await expect(body(page).locator("li[data-open]")).toHaveAttribute(
      "data-entity",
      "e-mino-market-limited",
    );
    await expect(body(page).locator("li[data-open]")).toHaveCount(1);
    // 05·B: a tick is a pending change, shown on the card and confirmed from the panel. Ticking
    // the cancelling Payment Request = Restoring; the confirm button is the seam to its flow.
    const opened = body(page).locator("li[data-open]");
    const restore = opened.getByRole("checkbox", { name: "Payment Request subscription" });
    // The whole card is that box's click target, not only the box.
    await opened.getByRole("article", { name: "Payment Request" }).click();
    await expect(restore).toBeChecked();
    await expect(opened.locator("[data-chip]")).toHaveText("Restoring");
    await opened.getByRole("article", { name: "Payment Request" }).click();
    await expect(restore).not.toBeChecked();

    await restore.click();
    await expect(restore).toBeChecked();
    await expect(restore).toHaveAttribute("data-changed", "true");
    // 05·B-C: the panel calculates for a beat before the change shows.
    await expect(opened.getByRole("status")).toHaveText("Calculating....");
    await expect(opened.locator("[data-chip]")).toHaveText("Restoring");
    // A second press undoes it.
    await restore.click();
    await expect(restore).not.toBeChecked();
    await expect(opened.locator("[data-chip]")).toHaveCount(0);
    await expect(opened.getByRole("button", { name: "Confirm Subscription Change" })).toHaveCount(
      0,
    );
    await restore.click();
    await expect(opened.getByRole("button", { name: "Confirm Subscription Change" })).toBeVisible();

    // 06·B: leaving with the tick pending asks first - Go Back stays, Discard changes goes.
    await opened.getByRole("button", { name: "Close Mino Market Limited" }).click();
    const leave = page.getByRole("dialog", { name: "Leave without saving?" });
    await expect(leave).toBeVisible();
    await leave.getByRole("button", { name: "Go Back" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(opened.locator("[data-chip]")).toHaveText("Restoring");
    await opened.getByRole("button", { name: "Close Mino Market Limited" }).click();
    await page
      .getByRole("dialog", { name: "Leave without saving?" })
      .getByRole("button", { name: "Discard changes" })
      .click();
    await expect(body(page).locator("li[data-open]")).toHaveCount(0);
  });

  // 2026-11-20: a trial reloads the list, which used to drop pending ticks without a word.
  for (const width of [360, 1440]) {
    test(`at ${width}px Start Trial with a tick pending asks "Leave without saving?" first`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      const posts = await stubApi(page, subscriptionsPage());
      await handoff(page, creds(), "/subscription/subscriptions", { entity_id: "" });

      await body(page).getByRole("button", { name: "Open Mino Market Limited" }).click();
      const opened = body(page).locator("li[data-open]");
      const restore = opened.getByRole("checkbox", { name: "Payment Request subscription" });
      await restore.click();
      await expect(restore).toHaveAttribute("data-changed", "true");

      const trial = body(page).getByRole("button", {
        name: "Start Trial · Petty Cash · Harbour & Vine Limited",
      });
      await trial.click();
      const leave = page.getByRole("dialog", { name: "Leave without saving?" });
      await expect(leave).toBeVisible();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      ).toBe(true);
      if (process.env.E2E_SHOTS)
        await page.screenshot({ path: `${process.env.E2E_SHOTS}/mw-trial-leave-${width}.png` });
      await leave.getByRole("button", { name: "Go Back" }).click();
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await expect(restore).toHaveAttribute("data-changed", "true");

      await trial.click();
      await page
        .getByRole("dialog", { name: "Leave without saving?" })
        .getByRole("button", { name: "Discard changes" })
        .click();
      const ask = page.getByRole("dialog", { name: "Start Free Trial for Petty Cash" });
      await expect(ask).toContainText("Harbour & Vine Limited");
      expect(posts).toEqual([]);
    });
  }

  test("06·B: the bank declining a charge asks to try again, the ticks staying pending", async ({
    page,
  }) => {
    const posts = await stubApi(page, subscriptionsPage());
    await handoff(page, creds(), "/subscription/subscriptions", { entity_id: "" });
    // M45 for everyone: Payment Request winds down; restoring it is a renew the bank refuses.
    await page.route(`${SUBSCRIPTION_API_URL}/api/entities/*/modules/renew`, (route) =>
      route.fulfill({
        status: 402,
        contentType: "application/json",
        body: JSON.stringify({
          error:
            "We couldn't take the payment to restore this module. Please check your payment method and try again.",
        }),
      }),
    );
    await body(page).getByRole("button", { name: "Open Kestrel Foods Limited" }).click();
    const opened = body(page).locator("li[data-open]");
    await opened.getByRole("checkbox", { name: "Payment Request subscription" }).click();
    await opened.getByRole("button", { name: "Confirm Subscription Change" }).click();
    // It bills, so it asks which account pays first - Company A, preselected, charges Visa 4121.
    // (One account per payer: Company A is the payer's one account, used without asking.)
    if (MULTI_BILLING_ACCOUNTS) {
      await page
        .getByRole("dialog", { name: "Billing Accounts" })
        .getByRole("button", { name: "Confirm" })
        .click();
    }
    const failed = page.getByRole("dialog", { name: "Payment could not be processed" });
    await expect(failed).toBeVisible();
    await expect(failed).toContainText("Visa 4121");
    await expect(failed).not.toContainText("We'll automatically retry");
    await expect(failed).toContainText("If you've resolved the issue, feel free to try again.");
    // Not paid: no result lands.
    await expect(body(page).locator("li[data-result]")).toHaveCount(0);
    await expect(page.getByRole("dialog", { name: "You have unlocked Super Minty" })).toHaveCount(
      0,
    );
    await failed.getByRole("button", { name: "Done" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(opened.locator("[data-chip]")).toHaveText("Restoring");
    expect(posts.filter((p) => p.url.endsWith("/renew"))).toHaveLength(0);
  });

  test("06 + 05·C: a change that bills asks which account pays, celebrates in its modal, then lands on its result - in the row, or on the cancellation page", async ({
    page,
  }) => {
    const moves: unknown[] = [];
    const posts = await stubApi(page, subscriptionsPage(), [], moves);
    await handoff(page, creds(), "/subscription/subscriptions", { entity_id: "" });
    const serveModules = (model: unknown) =>
      page.route(`${SUBSCRIPTION_API_URL}/api/entities/*/modules`, (route) =>
        route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify(model),
        }),
      );

    // Restore the cancelling Payment Request (M45): once posted, the company reads as M44.
    await body(page).getByRole("button", { name: "Open Kestrel Foods Limited" }).click();
    const opened = body(page).locator("li[data-open]");
    await opened.getByRole("checkbox", { name: "Payment Request subscription" }).click();
    await serveModules(RESULT_FIXTURES.RW45.after);
    await opened.getByRole("button", { name: "Confirm Subscription Change" }).click();
    // It bills: "Billing Accounts" asks FIRST, no modal before it (the owner, 2026-11-11). The
    // company is on no account, so the first that can take it is picked; the one whose
    // collection is failing is shut.
    const accounts = page.getByRole("dialog", { name: "Billing Accounts" });
    await expect(accounts).toContainText("Choose the account that pays for Kestrel Foods Limited.");
    await expect(page.getByRole("dialog")).toHaveCount(1);
    await expect(accounts.getByRole("radio", { name: /Company A Limited/ })).toBeChecked();
    await expect(accounts.getByRole("radio", { name: /Vine Consulting Limited/ })).toBeEnabled();
    const legacy = accounts.locator('input[value="acc-legacy"]');
    await expect(legacy).toBeDisabled();
    expect(posts).toEqual([]);
    await accounts.getByRole("radio", { name: /Vine Consulting Limited/ }).check();
    // The payment is held until released: meanwhile the sheet stays up and says it is working.
    let pay!: () => void;
    const paid = new Promise<void>((resolve) => (pay = resolve));
    await page.route(`${SUBSCRIPTION_API_URL}/api/entities/*/modules/renew`, async (route) => {
      await paid;
      await route.fallback();
    });
    await accounts.getByRole("button", { name: "Confirm" }).click();
    await expect(accounts.getByRole("button", { name: "Confirming…" })).toBeDisabled();
    await expect(page.getByRole("dialog")).toHaveCount(1);
    pay();
    // Paid: the sheet gives way to "You have unlocked Super Minty" - one button - and its
    // Confirm lands the row on its result, in view.
    const unlock = page.getByRole("dialog", { name: "You have unlocked Super Minty" });
    await expect(unlock).toContainText("You’ve activated both modules.");
    await expect(unlock).toContainText("Kestrel Foods Limited");
    await expect(page.getByRole("dialog")).toHaveCount(1);
    await expect(body(page).locator("li[data-result]")).toHaveCount(0);
    await unlock.getByRole("button", { name: "Confirm" }).click();
    const result = body(page).locator("li[data-result]");
    await expect(result).toBeInViewport();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    expect(moves).toEqual([{ entity: "e-kestrel-foods-limited", account: "acc-vine" }]);
    await expect(result).toHaveAttribute("data-result", "celebrate");
    await expect(result).toHaveAttribute("data-entity", "e-kestrel-foods-limited");
    await expect(result).toContainText("Congratulations!");
    await expect(result).toContainText(
      "Payment Request is restored and billing carries on as before.",
    );
    await expect(result).toContainText("HKD 400 a month.");
    expect(posts.map((p) => [p.url.split("/modules/")[1], p.body, p.entity])).toEqual([
      ["renew", { code: "PAYMENT_REQUEST" }, "e-kestrel-foods-limited"],
    ]);
    // Back stays on the list (owner, 2026-11-16, over 05·C's 08-A): the result gives way to
    // the company's own row, open, on its new state.
    await result.getByRole("button", { name: "Back to Manage Subscriptions" }).click();
    await expect(body(page).locator("li[data-result]")).toHaveCount(0);
    await expect(page).toHaveURL((u) => u.pathname === "/subscription/subscriptions");
    await expect(body(page).locator("li[data-open]")).toHaveAttribute(
      "data-entity",
      "e-kestrel-foods-limited",
    );

    // Remove Petty Cash while Payment Request winds down (M45): the module cancellation page.
    await serveModules(SUMMARY_FIXTURES.M45);
    await body(page).getByRole("button", { name: "Open Mino Market Limited" }).click();
    const mino = body(page).locator("li[data-open]");
    await expect(mino.getByRole("checkbox", { name: "Petty Cash subscription" })).toBeChecked();
    await mino.getByRole("checkbox", { name: "Petty Cash subscription" }).click();
    await serveModules(RESULT_FIXTURES.RV45.after);
    await mino.getByRole("button", { name: "Confirm Subscription Change" }).click();
    // Nothing is ticked after (Payment Request winds down): Cancel Subscription?, in red; Go
    // back keeps the tick, then confirm for real.
    const ask = page.getByRole("dialog", { name: "Cancel Subscription?" });
    await expect(ask).toContainText("No modules are selected.");
    await ask.getByRole("button", { name: "Go back" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(mino.getByRole("checkbox", { name: "Petty Cash subscription" })).not.toBeChecked();
    await mino.getByRole("button", { name: "Confirm Subscription Change" }).click();
    const confirmAsk = page.getByRole("dialog", { name: "Cancel Subscription?" });
    // The reason is required (owner, 2026-11-13).
    await confirmAsk.getByRole("textbox").fill("Switching to another tool.");
    await confirmAsk.getByRole("button", { name: "Confirm Cancellation" }).click();
    await expect(body(page).getByRole("heading", { level: 1 })).toHaveText(
      "Module Cancellation Scheduled",
    );
    const cancelled = body(page).getByRole("region", { name: "Module Cancellation Scheduled" });
    await expect(cancelled.getByRole("heading", { level: 2 })).toHaveText(
      "Petty Cash Cancellation Confirmed",
    );
    await expect(cancelled).toContainText("Mino Market Limited");
    await expect(cancelled).toContainText(
      "We've received your cancellation request for Petty Cash.",
    );
    await expect(cancelled).toContainText(
      "Changed your mind? You can reactivate Petty Cash anytime!",
    );
    expect(posts.at(-1)).toMatchObject({
      body: { code: "PETTY_CASH" },
      entity: "e-mino-market-limited",
    });
    expect(posts.at(-1)!.url).toMatch(/\/modules\/cancel$/);
    // The page layout's button is the same one: back on the list, Mino Market's row open.
    await cancelled.getByRole("button", { name: "Back to Manage Subscriptions" }).click();
    await expect(body(page).getByRole("heading", { level: 1 })).toHaveText("Manage Subscriptions");
    await expect(page).toHaveURL((u) => u.pathname === "/subscription/subscriptions");
    await expect(body(page).locator("li[data-result]")).toHaveCount(0);
    await expect(body(page).locator("li[data-open]")).toHaveAttribute(
      "data-entity",
      "e-mino-market-limited",
    );
  });

  // A paid cancellation asks why, in the person's own words - required (owner, 2026-11-13):
  // the box sits in the modal at every width, a blank Confirm is refused under it, and
  // Confirm sends the words with the cancel.
  for (const width of [360, 768, 1440]) {
    test(`at ${width}px Cancel Subscription? asks why and sends the reason`, async ({
      page,
    }, testInfo) => {
      await page.setViewportSize({ width, height: 900 });
      const posts = await stubApi(page, subscriptionsPage());
      const address = "/subscription/subscriptions?entity=e-mino-market-limited";
      await handoff(page, creds(), address, { entity_id: "" });
      const mino = body(page).locator("li[data-entity='e-mino-market-limited']");
      const tick = mino.getByRole("checkbox", { name: "Petty Cash subscription" });
      await expect(tick).toBeChecked();
      await tick.click();
      await mino.getByRole("button", { name: "Confirm Subscription Change" }).click();
      const ask = page.getByRole("dialog", { name: "Cancel Subscription?" });
      const why = ask.getByRole("textbox", { name: "Tell us why you're leaving (required)" });
      await expect(why).toBeVisible();
      await ask.getByRole("button", { name: "Confirm Cancellation" }).click();
      await expect(ask).toContainText(
        "The reason is still empty. Tell us why you're leaving to continue.",
      );
      await expect(why).toBeFocused();
      await page.screenshot({ path: testInfo.outputPath(`cancel-reason-refused-${width}.png`) });
      expect(posts).toEqual([]);
      await why.fill("We only needed it for the year-end audit.");
      const box = await ask.boundingBox();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(width);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        width,
      );
      await page.screenshot({ path: testInfo.outputPath(`cancel-reason-${width}.png`) });
      await ask.getByRole("button", { name: "Confirm Cancellation" }).click();
      await expect.poll(() => posts.length).toBe(1);
      expect(posts[0]).toMatchObject({
        body: { code: "PETTY_CASH", reason: "We only needed it for the year-end audit." },
        entity: "e-mino-market-limited",
      });
    });
  }
});
