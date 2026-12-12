// Handing a subscription over (Figma section 07) in a browser, over a STUBBED API: the payer
// picks the new subscriber and sends the request (07-A → 07-B), withdraws one already waiting
// (07-C → 07-K → 07-A); the recipient sees nothing waiting (07-F), reviews a request, changes
// the billing account it is charged to (07-D → 07-E → 07-D) and accepts it, landing on the list's row
// "Subscription Transfer Completed" (07-M). Stand-in credentials when E2E_* are unset (nothing
// reaches the API); located inside `main`.
import { expect, test, type Page } from "@playwright/test";

import {
  SUBSCRIPTION_API_URL,
  bounceFlaskHandoff,
  credentials,
  handoff,
  requireApp,
} from "../../../e2e/helpers";
import { SUMMARY_FIXTURES, WALLET } from "../__fixtures__/modulePage";
import { ENTITIES, subscriptionsPage } from "../__fixtures__/subscriptions";
import {
  INCOMING_REQUEST,
  RECIPIENT_ACCOUNTS,
  SUBSCRIBER_OPTIONS,
  SUBSCRIBER_OPTIONS_PENDING,
} from "../__fixtures__/transfers";
import { MULTI_BILLING_ACCOUNTS } from "../lib/billingAccountRule";

const STUB_CREDS = {
  secret: "stub-the-api-never-sees-this",
  userId: "u-e2e",
  entityId: "",
  entityName: "",
};
const creds = () => credentials() ?? STUB_CREDS;
const body = (page: Page) => page.getByRole("main");

const json = (data: unknown, status = 200) => ({
  status,
  contentType: "application/json",
  body: JSON.stringify(data),
});

test.describe("transfers", () => {
  test.beforeEach(async () => {
    await requireApp();
  });

  // 2026-12-12 (the owner): the invite box sends the request; the line under it says one email.
  for (const width of [360, 1440]) {
    test(`at ${width}px the line under Send request says one email invites and asks`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.route(
        `${SUBSCRIPTION_API_URL}/api/me/subscriptions/subscriber-options?*`,
        (route) => route.fulfill(json(SUBSCRIBER_OPTIONS)),
      );
      await handoff(page, creds(), "/subscription/subscriptions/subscriber?entity=e-company-b", {
        entity_id: "",
      });

      const note = body(page).getByText(
        "They'll get one email to accept the transfer and join this entity as an admin.",
      );
      await expect(note).toBeVisible();
      const box = (await note.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      ).toBe(true);
      if (process.env.E2E_SHOTS) {
        await note.scrollIntoViewIfNeeded();
        await page.screenshot({ path: `${process.env.E2E_SHOTS}/mw-invite-note-${width}.png` });
      }
    });
  }

  test("07-A → 07-B: the payer picks the new subscriber and sends the request", async ({
    page,
  }) => {
    const posts: { url: string; body: unknown }[] = [];
    await page.route(`${SUBSCRIPTION_API_URL}/api/me/subscriptions/subscriber-options?*`, (route) =>
      route.fulfill(json(SUBSCRIBER_OPTIONS)),
    );
    await page.route(`${SUBSCRIPTION_API_URL}/api/me/subscriptions/transfer`, (route) => {
      posts.push({ url: route.request().url(), body: route.request().postDataJSON() });
      return route.fulfill(json({ ok: true, message: "The handover request has been sent." }));
    });
    await handoff(page, creds(), "/subscription/subscriptions/subscriber?entity=e-company-b", {
      entity_id: "",
    });

    await expect(body(page).getByRole("heading", { level: 1 })).toHaveText("Transfer Subscription");
    const picker = body(page).getByRole("region", { name: "Select new subscriber" });
    await expect(picker.getByRole("radio", { name: /Harry Kim/ })).toBeDisabled();
    await expect(picker.getByText("Current")).toBeVisible();
    const request = picker.getByRole("button", { name: "Request transfer" });
    await expect(request).toBeDisabled();
    await picker.getByRole("radio", { name: /Jiwon Kim/ }).click();
    await expect(body(page).getByText(/You are still responsible for/)).toContainText(
      "paid up until",
    );
    await request.click();
    expect(posts).toEqual([
      {
        url: `${SUBSCRIPTION_API_URL}/api/me/subscriptions/transfer`,
        body: { entity: "e-company-b", to_user: "u-jiwon" },
      },
    ]);
    const done = body(page).getByRole("region", { name: "Transfer requested" });
    await expect(done).toContainText("Request has been sent to jiwon.kim@oliveandvine.com.");
    await done.getByRole("button", { name: "Back to Manage Subscriptions" }).click();
    await page.waitForURL(
      (u) =>
        u.pathname === "/subscription/subscriptions" &&
        u.searchParams.get("entity") === "e-company-b",
    );
  });

  test("07-C → 07-K: a request already waiting is withdrawn, then the picker is back", async ({
    page,
  }) => {
    let options = SUBSCRIBER_OPTIONS_PENDING;
    await page.route(`${SUBSCRIPTION_API_URL}/api/me/subscriptions/subscriber-options?*`, (route) =>
      route.fulfill(json(options)),
    );
    const posts: unknown[] = [];
    await page.route(`${SUBSCRIPTION_API_URL}/api/me/subscriptions/transfer/cancel`, (route) => {
      posts.push(route.request().postDataJSON());
      options = SUBSCRIBER_OPTIONS;
      return route.fulfill(json({ ok: true, message: "The handover request has been withdrawn." }));
    });
    await handoff(page, creds(), "/subscription/subscriptions/subscriber?entity=e-company-b", {
      entity_id: "",
    });
    const pending = body(page).getByRole("region", { name: "Request pending" });
    await expect(pending).toContainText("A request is already waiting.");
    await expect(pending).toContainText("to Jiwon Kim.");
    await expect(pending).toContainText("Pending");
    await pending.getByRole("button", { name: "Withdraw request" }).click();
    expect(posts).toEqual([{ transfer: "t-9" }]);
    const told = page.getByRole("dialog", { name: "Transfer request has been withdrawn" });
    await expect(told).toContainText("You can send a new request to anyone anytime.");
    await told.getByRole("button", { name: "Done" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(body(page).getByRole("region", { name: "Select new subscriber" })).toBeVisible();
  });

  test("07-F: nothing waiting for the recipient", async ({ page }) => {
    await page.route(`${SUBSCRIPTION_API_URL}/api/me/subscriptions/transfers`, (route) =>
      route.fulfill(json({ transfers: [] })),
    );
    await handoff(page, creds(), "/subscription/subscriptions/incoming", { entity_id: "" });
    await expect(body(page).getByRole("heading", { level: 1 })).toHaveText("Subscription requests");
    const empty = body(page).getByRole("region", { name: "No requests waiting" });
    await expect(empty).toContainText("When someone asks you to take over billing");
    await empty.getByRole("button", { name: "Back to Manage Subscriptions" }).click();
    await page.waitForURL((u) => u.pathname === "/subscription/subscriptions");
  });

  for (const width of [360, 768]) {
    test(`07-D at ${width}px: the modules and the summary stack, nothing wider than the screen`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.route(`${SUBSCRIPTION_API_URL}/api/me/subscriptions/transfers`, (route) =>
        route.fulfill(json({ transfers: [INCOMING_REQUEST] })),
      );
      await page.route(`${SUBSCRIPTION_API_URL}/api/me/billing/accounts*`, (route) =>
        route.fulfill(json(RECIPIENT_ACCOUNTS)),
      );
      await page.route(`${SUBSCRIPTION_API_URL}/api/entities/*/modules`, (route) =>
        route.fulfill(json(SUMMARY_FIXTURES.M24)),
      );
      await handoff(page, creds(), "/subscription/subscriptions/incoming", { entity_id: "" });
      const review = body(page).getByRole("region", { name: "Transfer request" });
      const summary = review.getByRole("region", { name: "Subscription Summary" });
      await expect(summary).toContainText("Visa 4121");

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
      const box = (await summary.boundingBox())!;
      expect(box.x + box.width).toBeLessThanOrEqual(width);
    });
  }

  test("07-D → 07-E → 07-M: the recipient reviews, changes the billing account, accepts, and lands on the row", async ({
    page,
  }) => {
    test.skip(!MULTI_BILLING_ACCOUNTS, "several billing accounts per payer - off since 2026-12-12");
    const posts: { url: string; body: unknown }[] = [];
    let transfers = [INCOMING_REQUEST];
    await page.route(`${SUBSCRIPTION_API_URL}/api/me/subscriptions/transfers`, (route) =>
      route.fulfill(json({ transfers })),
    );
    await page.route(`${SUBSCRIPTION_API_URL}/api/me/billing/accounts*`, (route) =>
      route.fulfill(json(RECIPIENT_ACCOUNTS)),
    );
    // Nothing on 07-E may touch a loose card: no default promoted, no card saved to no account.
    await page.route(`${SUBSCRIPTION_API_URL}/api/me/billing/payment-methods/**`, (route) => {
      posts.push({ url: route.request().url(), body: route.request().postDataJSON() });
      return route.fulfill(json({ error: "not on this screen" }, 500));
    });
    await page.route(`${SUBSCRIPTION_API_URL}/api/entities/*/modules`, (route) =>
      route.fulfill(json(SUMMARY_FIXTURES.M24)),
    );
    await page.route(`${SUBSCRIPTION_API_URL}/api/me/subscriptions/transfer/respond`, (route) => {
      posts.push({ url: route.request().url(), body: route.request().postDataJSON() });
      transfers = [];
      return route.fulfill(json({ ok: true, message: "You're now the subscriber." }));
    });
    // After accepting: the list holds the company (the fixture's, renamed to the request's).
    const mine = { ...ENTITIES[3], entity_id: "e-new-company", entity_name: "New Company Limited" };
    await page.route(`${SUBSCRIPTION_API_URL}/api/me/subscriptions?*`, (route) =>
      route.fulfill(json(subscriptionsPage([mine, ...ENTITIES.slice(0, 2)]))),
    );
    await page.route(`${SUBSCRIPTION_API_URL}/api/me/billing/entity-payment-method?*`, (route) =>
      route.fulfill(json(WALLET)),
    );

    await handoff(page, creds(), "/subscription/subscriptions/incoming", { entity_id: "" });
    await expect(body(page).getByRole("heading", { level: 1 })).toHaveText(
      "Transfer Subscription - Choose Modules",
    );
    const review = body(page).getByRole("region", { name: "Transfer request" });
    // 07-D "Choose Modules": every module the company holds starts taken on, and unticking
    // one cancels it for the company as part of accepting.
    const takePc = review.getByRole("checkbox", { name: "Take on Petty Cash" });
    await expect(takePc).toHaveAttribute("aria-checked", "true");
    await expect(review.getByRole("checkbox", { name: "Take on Payment Request" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    await takePc.click();
    await expect(takePc).toHaveAttribute("aria-checked", "false");
    const panel = review.getByRole("region", { name: "Subscription Summary" });
    await expect(panel).toContainText("Visa 4121");
    // THE PANEL FOLLOWS THE TICKS: unticking Petty Cash above re-priced the plan to what
    // the recipient is actually taking on, and the line under it says what happens to the
    // module they declined instead of the frozen "No pending changes".
    await expect(panel).not.toContainText("No pending changes");
    await expect(panel).toContainText("Petty Cash ends");
    // Accepting takes no money, so no figure and no date are promised here.
    await expect(panel).not.toContainText("You’ll be charged");

    await panel.getByRole("button", { name: "Change" }).click();
    // 07-E: the person's BILLING ACCOUNTS, as Manage Subscriptions' "Billing Accounts" lists
    // them - the oldest that can pay preselected, the one in dunning shut.
    const picker = body(page).getByRole("region", { name: "Billing Accounts" });
    await expect(picker.getByRole("radio", { name: /Harbour Trading/ })).toBeChecked();
    await expect(picker.getByRole("radio", { name: /Lapsed Holdings/ })).toBeDisabled();
    await expect(picker.getByRole("button", { name: "New billing account" })).toBeVisible();
    // The radio is drawn; the account's row is what a person presses.
    await picker.getByText("Kowloon Supplies Limited").click();
    await expect(picker.getByRole("radio", { name: /Kowloon Supplies/ })).toBeChecked();
    await picker.getByRole("button", { name: "Confirm" }).click();
    await expect(panel).toContainText("Mastercard 8842");

    await panel.getByRole("button", { name: "Confirm Subscription Transfer" }).click();
    await page.waitForURL(
      (u) =>
        u.pathname === "/subscription/subscriptions" &&
        u.searchParams.get("entity") === "e-new-company" &&
        u.searchParams.get("transferred") === "1",
    );
    expect(posts.map((p) => p.body)).toEqual([
      // Petty Cash was unticked above, so only what is kept is sent - and the account chosen,
      // whose charged card the company is billed to.
      {
        transfer: "t-1",
        accept: true,
        codes: ["PAYMENT_REQUEST"],
        billing_group_id: "acc-kowloon",
      },
    ]);
    const landed = body(page).locator("li[data-result='transferred']");
    await expect(landed).toContainText("Subscription Transfer Completed");
    await expect(landed).toContainText(
      "You are now the owner of the New Company Limited subscription and have full control of this Minty.",
    );
    // Back stays on the list (owner, 2026-11-16): the company's row, open, on its new state. A
    // company's token (real credentials name one) is traded for an unscoped one on the way.
    await bounceFlaskHandoff(page, creds());
    await landed.getByRole("button", { name: "Back to Manage Subscriptions" }).click();
    await expect(body(page).locator("li[data-result]")).toHaveCount(0);
    await expect(page).toHaveURL((u) => u.pathname === "/subscription/subscriptions");
    await expect(body(page).getByRole("heading", { level: 1 })).toHaveText("Manage Subscriptions");
    await expect(body(page).locator("li[data-open]")).toHaveCount(1);
  });
});
