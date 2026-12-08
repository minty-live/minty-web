// "Select Company" in a browser, over a STUBBED Flask: `/api/me/entities` and `/api/me/profile`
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
    await expect(page.getByRole("heading", { level: 1, name: "Select Company" })).toBeVisible();
    const cards = main.getByRole("list", { name: "Your companies" }).getByRole("link");
    await expect(cards).toHaveCount(LIST.entities.length);
    const five = main.getByRole("link", { name: /Scenario 5 - Free trial \+ Active/ });
    await expect(five).toHaveAttribute(
      "href",
      /\/entity\/e-scenario-5\/enter\?next=%2Fentity%2Fe-scenario-5%2Fmodules$/,
    );
    await expect(five.getByRole("img", { name: "Free trial: Petty Cash" })).toBeVisible();
    await expect(main.getByText("Setup in progress")).toBeVisible();
    // the "+" is held to the screen's corner, outside `main` (back from the Minty cat's
    // pop-up, owner 2026-11-11)
    const add = page.getByRole("link", { name: "Create company" });
    await expect(add).toHaveAttribute("href", `${ACCOUNTS_API_URL}/entity/create`);
    const viewport = page.viewportSize()!;
    const addBox = (await add.boundingBox())!;
    expect(viewport.width - (addBox.x + addBox.width)).toBeLessThan(64);
    expect(viewport.height - (addBox.y + addBox.height)).toBeLessThan(64);

    await main.getByRole("textbox", { name: "Search company" }).fill("both active");
    await expect(cards).toHaveCount(1);
    await main.getByRole("textbox", { name: "Search company" }).fill("no such company");
    await expect(main.getByText("No companies found.")).toBeVisible();
  });

  test("a company connected to Xero wears the badge, its organisation on hover, phone first", async ({
    page,
  }) => {
    await stubFlask(page);
    await page.setViewportSize({ width: 360, height: 800 });
    await handoff(page, creds(), "/entities");
    const main = page.getByRole("main");
    const five = main.getByRole("link", { name: /Scenario 5 - Free trial \+ Active/ });
    const badge = five.getByRole("img", { name: "Xero: Digitalisation Ltd (HK)" });
    for (const width of [360, 768, 1440]) {
      // the pointer left over from the last width could sit on a card's edge, where its hover
      // lift moves the card off the pointer and back every frame
      await page.mouse.move(0, 0);
      await page.setViewportSize({ width, height: 800 });
      await expect(badge).toBeVisible();
      await badge.hover();
      const card = five.getByText("Digitalisation Ltd (HK)");
      await expect(card).toBeVisible();
      const box = (await card.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
      if (process.env.E2E_SHOTS) {
        await page.screenshot({ path: `${process.env.E2E_SHOTS}/xero-badge-${width}.png` });
      }
    }
    // owner, 2026-11-16: one line while the name fits beside the badges; a name too long for that
    // goes lower left (whole, wrapped, never cut short), the badges top right, the arrow lower right
    const name = five.getByText("Digitalisation - Scenario 5 - Free trial + Active");
    const arrowOf = (card: typeof five) => card.locator("svg[aria-hidden]").last();
    for (const [width, stacked] of [
      [360, true],
      [768, true],
      [1440, false],
    ] as const) {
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
    }
    // a short name stays on one line even on a phone
    await page.setViewportSize({ width: 360, height: 800 });
    const short = main.getByRole("link", { name: /^Scenario/ });
    const shortName = (await short.getByText("Scenario", { exact: true }).boundingBox())!;
    const clock = (await short.getByRole("img", { name: "Not opened yet" }).boundingBox())!;
    expect(clock.y + clock.height / 2).toBeGreaterThan(shortName.y);
    expect(clock.y + clock.height / 2).toBeLessThan(shortName.y + shortName.height);
    // not connected: no badge
    const ten = main.getByRole("link", { name: /Scenario 10/ });
    await expect(ten.getByRole("img", { name: /Xero/ })).toHaveCount(0);
  });

  test("a company someone else is setting up is shown, never opened, at phone to desktop widths", async ({
    page,
  }) => {
    // Owner, 2026-12-08: only the person who started the setup finishes it.
    await stubFlask(page, INVITED);
    await page.setViewportSize({ width: 360, height: 800 });
    await handoff(page, creds(), "/entities");
    const main = page.getByRole("main");
    const companies = main.getByRole("list", { name: "Your companies" });
    for (const width of [360, 768, 1440]) {
      await page.setViewportSize({ width, height: 800 });
      await expect(companies.getByText("Setup in progress")).toBeVisible();
      await expect(
        companies.getByText(
          "You can open it once its setup is finished. For updates, contact Rebecca Park.",
        ),
      ).toBeVisible();
      await expect(companies.getByRole("link", { name: /^Scenario/ })).toHaveCount(0);
      await expect(companies.getByRole("link")).toHaveCount(INVITED.entities.length - 1);
    }
  });

  test("setup in progress first, then A→Z, kept while searching, at phone to desktop widths", async ({
    page,
  }) => {
    await stubFlask(page);
    await page.setViewportSize({ width: 360, height: 800 });
    await handoff(page, creds(), "/entities");
    const main = page.getByRole("main");
    const cards = main.getByRole("list", { name: "Your companies" }).getByRole("link");
    const order = async () =>
      (await cards.allInnerTexts()).map((t) => t.match(/Scenario( \d+)?/)![0]);
    for (const width of [360, 768, 1440]) {
      await page.setViewportSize({ width, height: 800 });
      await expect(cards).toHaveCount(LIST.entities.length);
      expect(await order()).toEqual([
        "Scenario",
        "Scenario 2",
        "Scenario 5",
        "Scenario 6",
        "Scenario 8",
        "Scenario 9",
        "Scenario 10",
      ]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
    }
    await main.getByRole("textbox", { name: "Search company" }).fill("trial");
    await expect(cards).toHaveCount(3);
    expect(await order()).toEqual(["Scenario 2", "Scenario 5", "Scenario 6"]);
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
    const filter = main.getByRole("group", { name: "Show companies" });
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
    const archive = main.getByRole("button", { name: `Archive company ${first.name}` });
    // browsing: no Archive on any row until manage mode is on
    await expect(main.getByRole("button", { name: /^Archive company / })).toHaveCount(0);
    const tab = main.getByRole("button", { name: "Archive companies" });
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
    await expect(main.getByRole("button", { name: /^Archive company / })).toHaveCount(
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
    await dialog.getByRole("button", { name: "Archive company" }).click();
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
    // the mark at the left, "Select Company" in the middle of the bar
    const mark = (await header.locator('img[src="/minty-mark.png"]').boundingBox())!;
    const title = (await header
      .getByRole("heading", { level: 1, name: "Select Company" })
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
    const search = main.getByRole("textbox", { name: "Search company" });
    const box = (await search.boundingBox())!;
    const rows = main.getByRole("list", { name: "Your companies" }).getByRole("listitem");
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

  test("the header's initials open My Profile over the list; the menu has no Settings, the cat above Logout", async ({
    page,
  }) => {
    await stubFlask(page);
    await handoff(page, creds(), "/entities");

    // exact: every card's clock is named "... by Olive Vine" too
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
    await expect(menu.getByRole("link", { name: "Select Company" })).toHaveAttribute(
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
        "Acme Ltd uses USD in Xero, but Olive & Vine uses HKD in Minty, so it wasn't connected. Change the company's currency to USD in Settings, under General, or connect a Xero organisation that uses HKD.";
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

    await expect(page.getByRole("list", { name: "Your companies" })).toBeVisible();
    expect(
      flaskAsked.some((q) => q.includes("next=%2Fentities") && !q.includes("entity_id=e1")),
    ).toBe(true);
    expect((await storedScope(page)).cookie).toBe("");
  });
});
