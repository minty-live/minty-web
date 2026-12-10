// "Select Entity" in a browser, over a STUBBED Flask: `/api/me/entities` and `/api/me/profile`
// are answered by page.route from the same fixtures the unit tests use. What this proves is the
// page in the real app - the route and its gate, the whole-screen layout with its centred
// column of rows and where they lead, search, what Flask flashed on the way, the header bar and
// the sidebar - not Flask
// (Minty's tests/test_hub_entity_list.py covers that side). Located by role and text, inside
// `main` or the sidebar, never by class.
import { expect, test, type Page } from "@playwright/test";

import {
  SUBSCRIPTION_API_URL,
  bounceFlaskHandoff,
  credentials,
  ACCOUNTS_API_URL,
  handoff,
  requireApp,
  storedScope,
} from "../../../e2e/helpers";
import { ARCHIVED_ROW, INVITED, LIST, SUPERUSER } from "../__fixtures__/entities";
import type { EntityListAnswer } from "../api/entities";

const STUB_CREDS = {
  secret: "stub-flask-never-sees-this",
  userId: "u-e2e",
  entityId: "",
  entityName: "",
};

const creds = () => ({ ...(credentials() ?? STUB_CREDS), entityId: "", entityName: "" });
const VIEWER = {
  user: {
    id: "u-e2e",
    first_name: "Olive",
    last_name: "Vine",
    name: "Olive Vine",
    initials: "OV",
    email: "o@x.com",
  },
  entity: null,
};

async function stubFlask(page: Page, list: EntityListAnswer = LIST): Promise<string[]> {
  const asked: string[] = [];
  await page.route(`${ACCOUNTS_API_URL}/api/me/entities**`, (route) => {
    asked.push(new URL(route.request().url()).search);
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(list),
    });
  });
  await page.route(`${ACCOUNTS_API_URL}/api/me/profile**`, (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(VIEWER) }),
  );
  // The sidebar's My Profile carries the subscription feature's overview card, which reads the
  // billing API: answered here with a 404 (the card shows its failed-read state, which no test
  // here looks at), so a live billing API never sees the stub token - its 401 would send the
  // browser through Flask's re-handoff.
  await page.route(`${SUBSCRIPTION_API_URL}/api/me/subscriptions**`, (route) =>
    route.fulfill({
      status: 404,
      contentType: "application/json",
      body: JSON.stringify({ error: "not_found" }),
    }),
  );
  return asked;
}

test.describe("the entity list", () => {
  test.beforeEach(async () => {
    await requireApp();
  });

  test("the cards, each leading into its company, and search", async ({ page }) => {
    await stubFlask(page);
    await handoff(page, creds(), "/entities");

    const main = page.getByRole("main");
    await expect(page.getByRole("heading", { level: 1, name: "Select Entity" })).toBeVisible();
    // the companies' own links (a trial's countdown is a link of its own, owner 2026-12-08)
    const cards = main
      .getByRole("list", { name: "Your entities" })
      .getByRole("link", { name: /^(?!Trial)/ });
    await expect(cards).toHaveCount(LIST.entities.length);
    const five = main.getByRole("link", { name: /Scenario 5 - Free trial \+ Active/ });
    await expect(five).toHaveAttribute(
      "href",
      /\/entity\/e-scenario-5\/enter\?next=%2Fentity%2Fe-scenario-5%2Fmodules$/,
    );
    await expect(main.getByRole("link", { name: "Trial ending in 7 days" })).toBeVisible();
    await expect(main.getByText("Setup in progress")).toBeVisible();
    // "Create entity" sits above the search at its LEFT edge, "Sort by" at the right end of
    // the same row (owner, 2026-12-09; the floating "+" in the screen's corner before 12-08)
    const add = main.getByRole("link", { name: "Create entity" });
    await expect(add).toHaveAttribute("href", `${ACCOUNTS_API_URL}/entity/create`);
    await expect(add).toHaveText("Create entity");
    const addBox = (await add.boundingBox())!;
    const searchBox = (await main.getByRole("textbox", { name: "Search entity" }).boundingBox())!;
    expect(addBox.y + addBox.height).toBeLessThanOrEqual(searchBox.y);
    expect(Math.abs(addBox.x - searchBox.x)).toBeLessThanOrEqual(1);

    await main.getByRole("textbox", { name: "Search entity" }).fill("both active");
    await expect(cards).toHaveCount(1);
    await main.getByRole("textbox", { name: "Search entity" }).fill("no such company");
    await expect(main.getByText("No entities found.")).toBeVisible();
  });

  test("both module icons on every row, grey when off; the trial countdown leads to Manage subscriptions; phone first", async ({
    page,
  }) => {
    await stubFlask(page);
    await page.setViewportSize({ width: 360, height: 800 });
    await handoff(page, creds(), "/entities");
    const main = page.getByRole("main");
    const rowOf = (name: RegExp) =>
      main.getByRole("listitem").filter({ has: page.getByRole("link", { name }) });
    const five = rowOf(/Scenario 5 - Free trial \+ Active/);
    const ten = rowOf(/Scenario 10/);
    // owner, 2026-12-08: both icons always - grey when the module is not activated - and no Xero
    // mark or last-opened clock
    await expect(ten.getByRole("img", { name: "Petty Cash module" })).toBeVisible();
    await expect(
      ten.getByRole("img", { name: "Payment Request module (not activated)" }),
    ).toBeVisible();
    await expect(five.getByRole("img", { name: "Payment Request module" })).toBeVisible();
    await expect(main.getByRole("img", { name: /Xero|Last opened|Not opened yet/ })).toHaveCount(0);
    // a trial nobody here may manage: the countdown is text
    await expect(rowOf(/Scenario 6/).getByText("Trial ending tomorrow")).toBeVisible();
    await expect(rowOf(/Scenario 6/).getByRole("link", { name: /^Trial/ })).toHaveCount(0);

    // owner, 2026-11-16: one line while the name fits beside the badges; a name too long for that
    // goes lower left (whole, wrapped, never cut short), the badges top right, the arrow lower right
    const name = five.getByRole("link", { name: /Scenario 5/ });
    const badge = five.getByRole("img", { name: "Payment Request module" });
    const arrowOf = (card: typeof five) => card.locator("svg").last();
    for (const [width, stacked] of [
      [360, true],
      [768, true],
      [1440, false],
    ] as const) {
      await page.mouse.move(0, 0);
      await page.setViewportSize({ width, height: 800 });
      const nameBox = (await name.boundingBox())!;
      const badgeBox = (await badge.boundingBox())!;
      const cardBox = (await five.boundingBox())!;
      const arrowBox = (await arrowOf(five).boundingBox())!;
      expect(await name.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
      expect(nameBox.x - cardBox.x).toBeLessThan(24);
      expect(arrowBox.x).toBeGreaterThanOrEqual(nameBox.x + nameBox.width - 1);
      if (stacked) {
        expect(badgeBox.y + badgeBox.height).toBeLessThanOrEqual(nameBox.y + 1);
        expect(arrowBox.y).toBeGreaterThanOrEqual(badgeBox.y + badgeBox.height - 1);
      } else {
        const middle = badgeBox.y + badgeBox.height / 2;
        expect(middle).toBeGreaterThan(nameBox.y);
        expect(middle).toBeLessThan(nameBox.y + nameBox.height);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
    }
    // a short name stays on one line even on a phone
    await page.setViewportSize({ width: 360, height: 800 });
    const short = rowOf(/^Scenario/);
    const shortName = (await short.getByText("Scenario", { exact: true }).boundingBox())!;
    const icon = (await short.getByRole("img", { name: "Petty Cash module" }).boundingBox())!;
    expect(icon.y + icon.height / 2).toBeGreaterThan(shortName.y);
    expect(icon.y + icon.height / 2).toBeLessThan(shortName.y + shortName.height);

    // the rest of the card still opens the company; the countdown opens Manage subscriptions
    // with this company brought into view (owner, 2026-12-08)
    const countdown = five.getByRole("link", { name: "Trial ending in 7 days" });
    await expect(countdown).toHaveAttribute(
      "href",
      "/subscription/subscriptions?entity=e-scenario-5",
    );
    const hit = (await countdown.boundingBox())!;
    expect(hit.height).toBeGreaterThanOrEqual(28);
    await countdown.click();
    await expect(page).toHaveURL(/\/subscription\/subscriptions\?entity=e-scenario-5$/);
  });

  test("a company someone else is setting up is shown, never opened, at phone to desktop widths", async ({
    page,
  }) => {
    // Owner, 2026-12-08: only the person who started the setup finishes it.
    await stubFlask(page, INVITED);
    await page.setViewportSize({ width: 360, height: 800 });
    await handoff(page, creds(), "/entities");
    const main = page.getByRole("main");
    const companies = main.getByRole("list", { name: "Your entities" });
    for (const width of [360, 768, 1440]) {
      await page.setViewportSize({ width, height: 800 });
      await expect(companies.getByText("Setup in progress")).toBeVisible();
      await expect(
        companies.getByText(
          "You can open it once its setup is finished. For updates, contact Rebecca Park, rebecca@park.test.",
        ),
      ).toBeVisible();
      // the subscriber's email is a mailto link (the user, 2026-12-10)
      await expect(companies.getByRole("link", { name: "rebecca@park.test" })).toHaveAttribute(
        "href",
        "mailto:rebecca@park.test",
      );
      await expect(companies.getByRole("link", { name: /^Scenario/ })).toHaveCount(0);
      await expect(companies.getByRole("link", { name: /^(?!Trial)(?!.*@)/ })).toHaveCount(
        INVITED.entities.length - 1,
      );
    }
  });

  test("sorted by Last viewed at first; A - Z and Z - A on a pick, remembered, kept while searching, phone to desktop", async ({
    page,
  }) => {
    await stubFlask(page);
    await page.setViewportSize({ width: 360, height: 800 });
    await page.addInitScript(() => {
      if (!sessionStorage.getItem("sort-reset")) {
        localStorage.removeItem("minty-entity-sort");
        sessionStorage.setItem("sort-reset", "1");
      }
    });
    await handoff(page, creds(), "/entities");
    const main = page.getByRole("main");
    const cards = main
      .getByRole("list", { name: "Your entities" })
      .getByRole("link", { name: /^(?!Trial)/ });
    const sort = main.getByRole("combobox", { name: "Sort by" });
    const order = async () =>
      (await cards.allInnerTexts()).map((t) => t.match(/Scenario( \d+)?/)![0]);

    // Last viewed (the person's own visits; owner, 2026-12-08): a setup in progress is not pinned
    await expect(sort).toHaveValue("last_viewed");
    expect(await order()).toEqual([
      "Scenario 5",
      "Scenario",
      "Scenario 6",
      "Scenario 2",
      "Scenario 8",
      "Scenario 9",
      "Scenario 10",
    ]);
    // above the search at the column's right edge, on Create entity's row (owner, 2026-12-09)
    const sortBox = (await sort.boundingBox())!;
    const searchBox = (await main.getByRole("textbox", { name: "Search entity" }).boundingBox())!;
    const addBox = (await main.getByRole("link", { name: "Create entity" }).boundingBox())!;
    expect(sortBox.y + sortBox.height).toBeLessThanOrEqual(searchBox.y);
    expect(
      Math.abs(sortBox.x + sortBox.width - (searchBox.x + searchBox.width)),
    ).toBeLessThanOrEqual(1);
    expect(
      Math.abs(sortBox.y + sortBox.height / 2 - (addBox.y + addBox.height / 2)),
    ).toBeLessThanOrEqual(2);

    const az = [
      "Scenario 2",
      "Scenario 5",
      "Scenario 6",
      "Scenario 8",
      "Scenario 9",
      "Scenario 10",
      "Scenario",
    ];
    await sort.selectOption({ label: "A - Z" });
    for (const width of [360, 768, 1440]) {
      await page.setViewportSize({ width, height: 800 });
      await expect(cards).toHaveCount(LIST.entities.length);
      expect(await order()).toEqual(az);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
    }
    await sort.selectOption({ label: "Z - A" });
    expect(await order()).toEqual([...az].reverse());

    // remembered in this browser: the next visit opens on Z - A
    await page.reload();
    await expect(sort).toHaveValue("za");
    await main.getByRole("textbox", { name: "Search entity" }).fill("trial");
    await expect(cards).toHaveCount(3);
    expect(await order()).toEqual(["Scenario 6", "Scenario 5", "Scenario 2"]);
  });

  test("a superuser: All / Active / Archived, an archived row restored on asking, phone first", async ({
    page,
  }) => {
    const asked = await stubFlask(page, SUPERUSER);
    let restored = false;
    await page.route(`${ACCOUNTS_API_URL}/api/me/entities/e-archived/restore`, (route) => {
      restored = true;
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ message: "Gold Moon Company is back." }),
      });
    });
    await page.setViewportSize({ width: 360, height: 800 });
    await handoff(page, creds(), "/entities");
    const main = page.getByRole("main");
    const filter = main.getByRole("group", { name: "Show entities" });
    const restore = main.getByRole("button", { name: "Restore Gold Moon Company" });

    for (const width of [360, 768, 1440]) {
      await page.setViewportSize({ width, height: 800 });
      await expect(filter.getByRole("button", { name: "All" })).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      await expect(main.getByText("Archived", { exact: true }).first()).toBeVisible();
      for (const target of [restore, filter.getByRole("button", { name: "Archived" })]) {
        const box = (await target.boundingBox())!;
        expect(box.height).toBeGreaterThanOrEqual(44);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
    }
    // never a way into an archived company
    await expect(main.getByRole("link", { name: /Gold Moon/ })).toHaveCount(0);

    await filter.getByRole("button", { name: "Archived" }).click();
    await expect.poll(() => asked.at(-1)).toContain("archived=archived");

    await restore.click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("heading", { name: "Restore Gold Moon Company?" })).toBeVisible();
    await page.unroute(`${ACCOUNTS_API_URL}/api/me/entities**`);
    await page.route(`${ACCOUNTS_API_URL}/api/me/entities?**`, (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ...SUPERUSER,
          entities: [...LIST.entities, { ...ARCHIVED_ROW, archived_at: null }],
        }),
      }),
    );
    await dialog.getByRole("button", { name: "Restore" }).click();
    await expect(page.getByText("Gold Moon Company is back.")).toBeVisible();
    expect(restored).toBe(true);
  });

  test("a superuser archives a company in the list's manage mode, asked first, phone first", async ({
    page,
  }) => {
    const [first, ...rest] = LIST.entities;
    const mine: EntityListAnswer = { ...LIST, is_superuser: true };
    await stubFlask(page, mine);
    let archived = "";
    await page.route(`${ACCOUNTS_API_URL}/api/me/entities/*/archive`, (route) => {
      archived = new URL(route.request().url()).pathname;
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ message: `"${first.name}" is archived.` }),
      });
    });
    await page.setViewportSize({ width: 360, height: 800 });
    await handoff(page, creds(), "/entities");
    const main = page.getByRole("main");
    const archive = main.getByRole("button", { name: `Archive entity ${first.name}` });
    // browsing: no Archive on any row until manage mode is on
    await expect(main.getByRole("button", { name: /^Archive entity / })).toHaveCount(0);
    const tab = main.getByRole("button", { name: "Archive entities" });
    await tab.click();
    const done = tab; // the open tab is how manage mode closes (no "Done", owner 2026-11-20)
    await expect(done).toHaveAttribute("aria-pressed", "true");

    for (const width of [360, 768, 1440]) {
      await page.setViewportSize({ width, height: 800 });
      for (const target of [archive, done]) {
        const box = (await target.boundingBox())!;
        expect(box.height).toBeGreaterThanOrEqual(44);
      }
      // the name keeps the row: never squeezed out
      const name = (await main.getByText(first.name, { exact: true }).boundingBox())!;
      expect(name.width).toBeGreaterThan(40);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
    }
    // a superuser's manage mode offers it on every company
    await expect(main.getByRole("button", { name: /^Archive entity / })).toHaveCount(
      LIST.entities.length,
    );

    await page.setViewportSize({ width: 360, height: 800 });
    await archive.click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("heading", { name: `Archive ${first.name}?` })).toBeVisible();
    await page.unroute(`${ACCOUNTS_API_URL}/api/me/entities**`);
    await page.route(`${ACCOUNTS_API_URL}/api/me/entities?**`, (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ ...LIST, entities: rest }),
      }),
    );
    await dialog.getByRole("button", { name: "Archive entity" }).click();
    await expect(page.getByText(`"${first.name}" is archived.`)).toBeVisible();
    expect(archived).toBe(`/api/me/entities/${first.id}/archive`);
    await expect(main.getByText(first.name, { exact: true })).toHaveCount(0);
  });

  test("the whole screen: the bar across the top, the title in its middle, and Flask's column under it", async ({
    page,
  }) => {
    await stubFlask(page);
    await page.setViewportSize({ width: 1280, height: 560 }); // short enough for the rows to scroll
    await handoff(page, creds(), "/entities");

    const width = await page.evaluate(() => document.documentElement.clientWidth);
    const header = page.getByRole("banner");
    expect((await header.boundingBox())!.width).toBeGreaterThanOrEqual(width - 1);
    // the mark at the left, "Select Entity" in the middle of the bar
    const mark = (await header.locator('img[src="/minty-mark.png"]').boundingBox())!;
    const title = (await header
      .getByRole("heading", { level: 1, name: "Select Entity" })
      .boundingBox())!;
    expect(mark.x).toBeLessThan(40);
    expect(Math.abs(title.x + title.width / 2 - width / 2)).toBeLessThan(2);

    // Flask's column: 1024 px wide from 1200 (976 inside its 24 px padding), in the middle
    const main = page.getByRole("main");
    const column = (await main.boundingBox())!;
    expect(Math.round(column.width)).toBe(1024);
    expect(Math.abs(column.x - (width - (column.x + column.width)))).toBeLessThan(2);

    // Flask's spacing: the doors, 65 px, the search box, 24 px, the rows
    const doors = (await main.locator('img[src="/entities/select_company.webp"]').boundingBox())!;
    const search = main.getByRole("textbox", { name: "Search entity" });
    const box = (await search.boundingBox())!;
    const rows = main.getByRole("list", { name: "Your entities" }).getByRole("listitem");
    const [first, second] = await Promise.all(
      [0, 1].map(async (i) => (await rows.nth(i).boundingBox())!),
    );
    expect(Math.round(box.y - (doors.y + doors.height))).toBe(65);
    expect(Math.round(first.y - (box.y + box.height))).toBe(24);
    expect(Math.round(first.width)).toBe(976);
    expect(Math.round(second.x)).toBe(Math.round(first.x));
    expect(second.y).toBeGreaterThan(first.y + first.height);

    // under the header the screen scrolls as one - its scrollbar is the screen's right edge - and
    // the header and the search box stay while the rows go under
    const scroller = main.locator("xpath=..");
    const area = (await scroller.boundingBox())!;
    expect(Math.round(area.width)).toBe(width);
    await scroller.evaluate((el) => el.scrollTo({ top: el.scrollHeight }));
    await expect
      .poll(async () => Math.round((await search.boundingBox())!.y))
      .toBe(Math.round(area.y + 8));
    await expect(search).toBeInViewport();
    await expect(header).toBeInViewport();

    // a phone: the whole width inside Flask's 24 px, and its taller doors box (76 px to the search)
    await page.setViewportSize({ width: 390, height: 844 });
    await scroller.evaluate((el) => el.scrollTo({ top: 0 }));
    await expect
      .poll(async () => Math.round((await rows.nth(0).boundingBox())!.width))
      .toBe(390 - 48);
    const phoneDoors = (await main
      .locator('img[src="/entities/select_company.webp"]')
      .boundingBox())!;
    expect(Math.round((await search.boundingBox())!.y - (phoneDoors.y + phoneDoors.height))).toBe(
      76,
    );
  });

  // My Profile is switched off for now (the user, 2026-12-09; MY_PROFILE_ON in app/layout.tsx): back with it.
  test.skip("the header's initials open My Profile over the list; the menu has no Settings, the cat above Logout", async ({
    page,
  }) => {
    await stubFlask(page);
    await handoff(page, creds(), "/entities");

    // exact: nothing else on the page is named "Olive Vine, My Profile"
    const badge = page
      .getByRole("banner")
      .getByRole("button", { name: "Olive Vine, My Profile", exact: true });
    await expect(badge).toHaveAttribute("title", "Olive Vine");
    await badge.click();
    const profile = page.getByRole("region", { name: "My Profile" });
    await expect(profile.getByRole("heading", { level: 2, name: "Olive Vine" })).toBeVisible();
    await expect(page).toHaveURL(/\/entities$/); // over the list - nothing navigated
    await page.keyboard.press("Escape");
    await expect(profile).toBeHidden();

    await page.getByRole("button", { name: "Open navigation menu" }).click();
    const menu = page.getByRole("navigation", { name: "Main navigation" });
    await expect(menu.getByRole("button", { name: "Olive Vine, My Profile" })).toBeVisible();
    await expect(menu.getByRole("link", { name: "Select Entity" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await expect(menu.getByRole("link", { name: "Settings" })).toHaveCount(0);
    const cat = menu.locator('img[src*="sidepanel_cat"]');
    const logout = menu.getByRole("button", { name: "Logout" });
    const [catBox, logoutBox] = [await cat.boundingBox(), await logout.boundingBox()];
    expect(catBox && logoutBox && catBox.y + catBox.height <= logoutBox.y).toBeTruthy();

    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();
  });

  test("what Flask flashed on the way here is said once, and the hand-over leaves the URL", async ({
    page,
  }) => {
    const asked = await stubFlask(page, {
      ...LIST,
      notices: [
        {
          category: "error",
          message: "Hmm, it looks like you don't have permission to look there.",
        },
      ],
    });
    await handoff(page, creds(), "/entities?flash=signed-hand-over");

    await expect(
      page.getByText("Hmm, it looks like you don't have permission to look there."),
    ).toBeVisible();
    expect(asked[0]).toBe("?flash=signed-hand-over");
    await expect(page).toHaveURL(/\/entities$/);
  });

  // The user, 2026-11-24: a Xero connect refused for another currency says what to change in a
  // modal that stays until closed - at a phone's width first, then wider.
  for (const width of [360, 768, 1440]) {
    test(`a notice to act on is a modal, not a toast, at ${width}px`, async ({
      page,
    }, testInfo) => {
      const sentence =
        "Acme Ltd uses USD in Xero, but Olive & Vine uses HKD in Minty, so it wasn't connected. Connect a Xero organisation that uses HKD.";
      await page.setViewportSize({ width, height: width < 768 ? 740 : 900 });
      await stubFlask(page, { ...LIST, notices: [{ category: "dialog", message: sentence }] });
      await handoff(page, creds(), "/entities?flash=signed-hand-over");

      const dialog = page.getByRole("dialog", { name: "Xero wasn't connected" });
      await expect(dialog).toBeVisible();
      await expect(dialog.getByText(sentence)).toBeVisible();
      await expect(page.getByText(sentence)).toHaveCount(1); // no toast beside it
      // Minty's picture is drawn, not just its space.
      await expect
        .poll(() => dialog.locator("img").evaluate((img: HTMLImageElement) => img.naturalWidth))
        .toBeGreaterThan(0);
      // Nothing wider than the screen, and Close is a full tap target.
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        width,
      );
      const close = dialog.getByRole("button", { name: "Close" });
      const box = await close.boundingBox();
      expect(box && box.height >= 44 && box.x >= 0 && box.x + box.width <= width).toBeTruthy();
      await testInfo.attach(`notice-dialog-${width}`, {
        body: await page.screenshot(),
        contentType: "image/png",
      });

      // Still there after the toast's 4 s would have gone.
      await page.waitForTimeout(4500);
      await expect(dialog).toBeVisible();
      await close.click();
      await expect(dialog).toBeHidden();
    });
  }

  test("a token minted inside a company is traded for one that is not", async ({ page }) => {
    await stubFlask(page);
    const flaskAsked = await bounceFlaskHandoff(page, creds());
    await handoff(page, { ...creds(), entityId: "e1", entityName: "Olive Shop" }, "/entities");

    await expect(page.getByRole("list", { name: "Your entities" })).toBeVisible();
    expect(
      flaskAsked.some((q) => q.includes("next=%2Fentities") && !q.includes("entity_id=e1")),
    ).toBe(true);
    expect((await storedScope(page)).cookie).toBe("");
  });
});
