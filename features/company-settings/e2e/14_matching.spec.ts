// Match your accounts to Xero (`/entity/<shortid>/<name>/settings/integration/match`; the user's rules
// of 2026-11-24) over a STUBBED accounts-api, on a phone first: every account needs a Xero account
// (one another account has is named and may be picked too - owner, 2026-12-09), the ones still to match come first and stay put while
// picked, and Finish asks first, then connects. No contacts step (the user, 2026-12-11): the accounts
// page ends with Finish. Nothing wider than the screen at 360 / 768 / 1440.

import { expect, test, type Page, type Route } from "@playwright/test";

import { ACCOUNTS_API_URL, credentials, handoff, requireApp } from "../../../e2e/helpers";

const ID = "360812e1-9f94-46a3-aa31-347e21afde8e";
const NAME = "Olive & Vine";
const PAGE = "/entity/360812e1/olive-and-vine/settings/integration/match";
const STUB_CREDS = {
  secret: "stub-api-never-sees-this",
  userId: "u-e2e",
  entityId: ID,
  entityName: NAME,
};
const creds = () => ({ ...(credentials() ?? STUB_CREDS), entityId: ID, entityName: NAME });

type Sent = { method: string; path: string; body: unknown };
type Pick = { xero_account_id: string; auto: boolean; guess?: boolean } | null;

const OPTIONS = [
  { id: "x-pc", code: "090", name: "Petty Cash", kind: "bank" },
  { id: "x-rent", code: "469", name: "Rent", kind: "expense", shareable: true },
  { id: "x-wages", code: "477", name: "Wages and Salaries", kind: "expense" },
  { id: "x-lic", code: "485", name: "Subscriptions", kind: "expense" },
];
const ROWS = [
  {
    id: "a-pc",
    code: "1000",
    name: "Petty Cash",
    kind: "bank",
    group: "Bank",
    key: "cash_bank",
  },
  {
    id: "a-rent",
    code: "469",
    name: "Rent",
    kind: "expense",
    group: "Running the business",
    key: "running",
  },
  {
    id: "a-wages",
    code: "6001",
    name: "Salaries - Full Time",
    kind: "expense",
    group: "Running the business",
    key: "running",
  },
  {
    id: "a-lic",
    code: "6999",
    name: "Licences",
    kind: "expense",
    group: "Running the business",
    key: "running",
  },
];
async function arrive(
  page: Page,
  guesses: Record<string, Pick> = {},
  contactsMissing: string[] = [],
): Promise<Sent[]> {
  const sent: Sent[] = [];
  const picks: Record<string, Pick> = {
    "a-pc": { xero_account_id: "x-pc", auto: true },
    "a-rent": { xero_account_id: "x-rent", auto: true },
    "a-wages": null,
    "a-lic": null,
    ...guesses,
  };

  const read = () => {
    const rows = ROWS.map((r) => ({
      account_id: r.id,
      code: r.code,
      name: r.name,
      type: r.kind,
      kind: r.kind,
      group: r.group,
      used: r.id !== "a-lic",
      system: false,
      pick: picks[r.id],
      suggestion: r.id === "a-wages" && !picks[r.id] ? "x-wages" : null,
      conflict: null,
      key: r.key,
    }));
    const unmatched = rows.filter((r) => !r.pick);
    const groups = [
      ...(unmatched.length
        ? [{ key: "unmatched", title: "Not matched yet", rows: unmatched }]
        : []),
      ...[
        ["cash_bank", "Bank"],
        ["running", "Running the business"],
      ]
        .map(([key, title]) => ({ key, title, rows: rows.filter((r) => r.pick && r.key === key) }))
        .filter((g) => g.rows.length),
    ];
    const holder = Object.fromEntries(
      Object.entries(picks)
        .filter(([, p]) => p)
        .map(([id, p]) => [p!.xero_account_id, ROWS.find((r) => r.id === id)!.name]),
    );
    return {
      organisation: "Olive Ltd",
      reason: "first",
      groups,
      options: OPTIONS.map((o) => ({ ...o, held_by: holder[o.id] ?? null })),
      matched: rows.length - unmatched.length,
      guessed: rows.filter((r) => r.pick?.guess).length,
      total: rows.length,
      blocking: unmatched.length,
      pending: { accounts: true, reason: "first" },
      can_edit: true,
    };
  };

  await page.route(`${ACCOUNTS_API_URL}/api/me/company/**`, async (route: Route) => {
    const req = route.request();
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204 });
    const url = new URL(req.url());
    expect(url.searchParams.get("entity")).toBe(ID);
    const path = url.pathname.replace("/api/me/company", "");
    const body = req.postData() ? JSON.parse(req.postData() as string) : null;
    if (req.method() !== "GET") sent.push({ method: req.method(), path, body });
    if (path === "/xero/matching" && req.method() === "GET") return route.fulfill({ json: read() });
    if (path === "/xero/matching/refresh") return route.fulfill({ json: read() });
    if (path === "/xero/matching" && req.method() === "PATCH") {
      picks[body.account_id] = body.xero_account_id
        ? { xero_account_id: body.xero_account_id, auto: false }
        : null;
      return route.fulfill({ json: read() });
    }
    if (path === "/xero/matching/finish") {
      return route.fulfill({
        json: {
          ...read(),
          pending: { accounts: false },
          connected: true,
          pettycash_contacts_missing: contactsMissing,
        },
      });
    }
    return route.fulfill({ status: 404, json: { error: "Not stubbed" } });
  });
  await handoff(page, creds(), PAGE);
  return sent;
}

const overflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

for (const width of [360, 768, 1440]) {
  test(`matching: every account, then Finish - no contacts step, at ${width}px`, async ({
    page,
  }) => {
    await requireApp();
    await page.setViewportSize({ width, height: 900 });
    const sent = await arrive(page);

    // the ones still to match first; every row is required; one another account has is named, and
    // may be picked too (owner, 2026-12-09; a bank account excepted)
    const unmatched = page.getByRole("heading", { name: /^Not matched yet/ });
    await expect(unmatched).toBeVisible();
    const lic = page.getByRole("combobox", { name: /Xero account for 6999 Licences/ });
    await expect(lic).toHaveAttribute("aria-required", "true");
    await expect(
      lic.getByRole("option", { name: "469 · Rent - also matched to Rent" }),
    ).toBeEnabled();
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    await page.screenshot({
      path: `test-results/14_matching_accounts_${width}.png`,
      fullPage: true,
    });

    const finish = page.getByRole("button", { name: "Finish" });
    await expect(finish).toBeDisabled();
    await expect(page.getByText(/Step \d of 2/)).toHaveCount(0);
    await lic.selectOption("x-lic");
    await page
      .getByRole("combobox", { name: /Xero account for 6001 Salaries - Full Time/ })
      .selectOption("x-wages");
    // picked rows stay where the person is working
    await expect(unmatched).toHaveText("Not matched yet · 2 of 2 matched");
    await expect(page.getByRole("button", { name: /contacts/i })).toHaveCount(0);
    await page.screenshot({
      path: `test-results/14_matching_matched_${width}.png`,
      fullPage: true,
    });
    // Refresh from Xero: Xero read again, the page kept
    await page.getByRole("button", { name: "Refresh from Xero" }).click();
    await expect
      .poll(() => sent.filter((s) => s.path === "/xero/matching/refresh" && !s.body).length)
      .toBe(1);

    // Finish asks first (the user, 2026-12-11)
    await finish.click();
    const confirm = page.getByRole("dialog", { name: "Finish matching?" });
    await expect(confirm).toBeVisible();
    await expect(confirm).toContainText("Are you sure you want to update account code?");
    await expect(confirm).toContainText("Update in account code cannot be undone.");
    await page.screenshot({ path: `test-results/14_matching_confirm_${width}.png` });
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    await confirm.getByRole("button", { name: "Finish" }).click();
    await expect.poll(() => sent.some((s) => s.path === "/xero/matching/finish")).toBe(true);
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await page.waitForURL(/\/settings\/integration$/);
    await page.screenshot({ path: `test-results/14_matching_finished_${width}.png` });
    expect(sent.filter((s) => s.method === "PATCH").map((s) => s.body)).toEqual([
      { account_id: "a-lic", xero_account_id: "x-lic" },
      { account_id: "a-wages", xero_account_id: "x-wages" },
    ]);
    expect(sent.some((s) => s.path.startsWith("/xero/matching/contacts"))).toBe(false);
  });
}

for (const width of [360, 768, 1440]) {
  test(`matching: Minty's guesses start filled in, marked to check, at ${width}px`, async ({
    page,
  }) => {
    await requireApp();
    await page.setViewportSize({ width, height: 900 });
    const sent = await arrive(page, {
      "a-wages": { xero_account_id: "x-wages", auto: true, guess: true },
      "a-lic": { xero_account_id: "x-lic", auto: true, guess: true },
    });

    await expect(
      page.getByText("Minty filled in 2 accounts by name. Check them before you finish."),
    ).toBeVisible();
    await expect(page.getByText("Filled in by Minty. Check it's right.")).toHaveCount(2);
    await expect(page.getByRole("heading", { name: /^Not matched yet/ })).toHaveCount(0);
    const wages = page.getByRole("combobox", {
      name: /Xero account for 6001 Salaries - Full Time/,
    });
    await expect(wages).toHaveValue("__guess__");
    await expect(wages.locator("option:checked")).toHaveText("477 · Wages and Salaries");
    await expect(page.getByRole("button", { name: "Finish" })).toBeEnabled();
    await expect(page.getByRole("button", { name: /^Keep/ })).toHaveCount(0);
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    await page.screenshot({
      path: `test-results/14_matching_guesses_${width}.png`,
      fullPage: true,
    });
    expect(sent.filter((s) => s.method === "PATCH")).toEqual([]);

    // choosing the same account Minty filled in: the person's now - no note, a tick
    await wages.selectOption("x-wages");
    await expect(
      page.getByText("Minty filled in 1 account by name. Check it before you finish."),
    ).toBeVisible();
    await expect(page.getByText("Filled in by Minty. Check it's right.")).toHaveCount(1);
    await expect(page.getByRole("img", { name: "Matched" })).toHaveCount(3);
    expect(sent.filter((s) => s.method === "PATCH").map((s) => s.body)).toEqual([
      { account_id: "a-wages", xero_account_id: "x-wages" },
    ]);
    await page.screenshot({
      path: `test-results/14_matching_guess_chosen_${width}.png`,
      fullPage: true,
    });
  });
}

// The user, 2026-12-11: no contacts step, so a Finish that leaves daily closing's contacts empty
// says so in a pop-up that opens Petty Cash Settings.
for (const width of [360, 768, 1440]) {
  test(`matching: after Finish, the Petty Cash contacts still to set, at ${width}px`, async ({
    page,
  }) => {
    await requireApp();
    await page.setViewportSize({ width, height: 900 });
    await arrive(page, {}, ["director", "discrepancy"]);
    await page
      .getByRole("combobox", { name: /Xero account for 6999 Licences/ })
      .selectOption("x-lic");
    await page
      .getByRole("combobox", { name: /Xero account for 6001 Salaries - Full Time/ })
      .selectOption("x-wages");
    await page.getByRole("button", { name: "Finish" }).click();
    await page
      .getByRole("dialog", { name: "Finish matching?" })
      .getByRole("button", { name: "Finish" })
      .click();
    const popup = page.getByRole("dialog", { name: "Set your Petty Cash contacts" });
    await expect(popup).toBeVisible();
    await expect(popup).toContainText("Director contact");
    await expect(popup).toContainText("Discrepancy contact");
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    await page.screenshot({ path: `test-results/14_matching_contacts_missing_${width}.png` });
    await popup.getByRole("button", { name: "Go to Petty Cash Settings" }).click();
    await page.waitForURL(/\/settings\/petty-cash$/);
  });
}
