// The select-company list's rules: the order, search as Flask searched, the clock in the viewer's own
// zone, the trial badge naming its modules, and where a card leads.

import { afterEach, describe, expect, it } from "vitest";

import { clearAuth, setAuth } from "@/lib/auth";
import { env } from "@/lib/env";
import { HUB_PATHS } from "@/lib/hubPaths";

import { ARCHIVED_ROW, INVITED, LIST } from "@/features/entities/__fixtures__/entities";
import {
  createEntityHref,
  enterHref,
  filterRows,
  isArchived,
  isLockedSetup,
  isSettingUp,
  lastAccessedLabel,
  lastOpenedLabel,
  setupContact,
  setupLockedHint,
  DEFAULT_SORT,
  isSortOrder,
  SORT_ORDERS,
  sortRows,
  manageSubscriptionHref,
  trialCountdown,
  trialDaysLeft,
  type SortOrder,
} from "@/features/entities/lib/entityRows";
import { ENTITIES_BASE_PATH } from "@/features/entities/lib/paths";

describe("entityRows", () => {
  afterEach(() => clearAuth());

  it("mounts where the shell says it does", () => {
    expect(ENTITIES_BASE_PATH).toBe(HUB_PATHS.entities);
  });

  it("a setup is locked to everyone but the person who started it (owner, 2026-12-08)", () => {
    const [mine, ...rest] = LIST.entities;
    const [theirs] = INVITED.entities;
    expect(mine.status).toBe("onboarding");
    // an older API sends no can_set_up: the row opens, as before
    expect(isLockedSetup(mine)).toBe(false);
    expect(isLockedSetup({ ...mine, can_set_up: true })).toBe(false);
    expect(isLockedSetup(theirs)).toBe(true);
    // whom to contact: the subscriber when the API names one, else the first sentence alone
    expect(setupLockedHint(theirs)).toBe(
      "You can open it once its setup is finished. For updates, contact Rebecca Park, rebecca@park.test.",
    );
    expect(setupLockedHint({ ...theirs, setup_contact: null })).toBe(
      "You can open it once its setup is finished.",
    );
    // the contact split for the mailto link (the user, 2026-12-10): the address after the last
    // ", " is linked only when it is an email; a username that is not stays plain text
    expect(setupContact(theirs)).toEqual({ name: "Rebecca Park", email: "rebecca@park.test" });
    expect(setupContact({ ...theirs, setup_contact: "rebecca@park.test" })).toEqual({
      name: null,
      email: "rebecca@park.test",
    });
    expect(setupContact({ ...theirs, setup_contact: "Park, Rebecca, rebecca@park.test" })).toEqual({
      name: "Park, Rebecca",
      email: "rebecca@park.test",
    });
    expect(setupContact({ ...theirs, setup_contact: "Rebecca Park, rpark" })).toEqual({
      name: "Rebecca Park, rpark",
      email: null,
    });
    expect(setupContact({ ...theirs, setup_contact: "  " })).toBeNull();
    expect(setupContact({ ...theirs, setup_contact: null })).toBeNull();
    // a company past onboarding is never locked, whatever the flag says
    expect(isLockedSetup({ ...rest[0], can_set_up: false })).toBe(false);
    expect(isLockedSetup({ ...ARCHIVED_ROW, status: "onboarding", can_set_up: false })).toBe(false);
  });

  it("searches case-insensitively, anywhere in the name, and ignores surrounding spaces", () => {
    const names = (q: string) => filterRows(LIST.entities, q).map((r) => r.name);
    expect(names("")).toHaveLength(LIST.entities.length);
    expect(names("  SCENARIO 8 ")).toEqual(["Digitalisation - Scenario 8 - Both Active"]);
    expect(names("trial")).toEqual([
      "Digitalisation - Scenario 5 - Free trial + Active",
      "Digitalisation - Scenario 6 - Expired + Free trial",
      "Digitalisation - Scenario 2: 1 Trial + Not started",
    ]);
    expect(names("nothing like it")).toEqual([]);
  });

  // The four sorts (owner, 2026-12-08); a setup in progress is no longer pinned first.
  const ids = (order: SortOrder, rows = LIST.entities) => sortRows(rows, order).map((r) => r.id);

  it("offers Last viewed, Created date, A - Z and Z - A, Last viewed first", () => {
    expect(SORT_ORDERS.map(([, label]) => label)).toEqual([
      "Last viewed",
      "Created date",
      "A - Z",
      "Z - A",
    ]);
    expect(DEFAULT_SORT).toBe("last_viewed");
    expect(isSortOrder("za")).toBe(true);
    expect(isSortOrder("newest")).toBe(false);
    expect(isSortOrder(null)).toBe(false);
  });

  it("Last viewed: the viewer's own latest visit first, never-viewed last A - Z", () => {
    expect(ids("last_viewed")).toEqual([
      "e-scenario-5",
      "e-scenario", // a setup in progress sorts with the rest
      "e-scenario-6",
      "e-scenario-2",
      "e-scenario-8",
      "e-scenario-9", // never viewed: by name, "9" before "10"
      "e-scenario-10",
    ]);
    // an older API sends no last_viewed_at: never viewed, so by name
    const older = LIST.entities.map((r) => {
      const copy = { ...r };
      delete copy.last_viewed_at;
      return copy;
    });
    expect(ids("last_viewed", older)).toEqual(ids("az"));
  });

  it("Created date: the newest company first", () => {
    expect(ids("created")).toEqual([
      "e-scenario",
      "e-scenario-9",
      "e-scenario-8",
      "e-scenario-10",
      "e-scenario-6",
      "e-scenario-5",
      "e-scenario-2",
    ]);
  });

  it("A - Z and Z - A ignore case, keep numbers in order, and leave the input untouched", () => {
    const before = LIST.entities.map((r) => r.id);
    const lower = { ...LIST.entities[6], id: "e-lower", name: "digitalisation - Scenario 3" };
    const az = [
      "e-scenario-2",
      "e-lower",
      "e-scenario-5",
      "e-scenario-6",
      "e-scenario-8",
      "e-scenario-9",
      "e-scenario-10",
      "e-scenario", // a setup in progress is not pinned first: "S" after "D"
    ];
    expect(ids("az", [...LIST.entities, lower])).toEqual(az);
    expect(ids("za", [...LIST.entities, lower])).toEqual([...az].reverse());
    expect(LIST.entities.map((r) => r.id)).toEqual(before);
  });

  // The trial countdown (owner, 2026-12-08): the whole trial, in calendar days from the viewer's
  // today to the trial's end (accounts-api's `trial_ends_on`, the company's calendar).
  it("counts a trial's days left: in N days, tomorrow, today - nothing without a trial or a date", () => {
    const [, five] = LIST.entities;
    const today = new Date(2026, 11, 8, 23, 30); // late in the day still counts as the 8th
    const on = (end: string) => ({ ...five, trial_ends_on: end });
    expect(trialDaysLeft(on("2026-12-15"), today)).toBe(7);
    expect(trialCountdown(on("2026-12-15"), today)).toBe("Trial ending in 7 days");
    expect(trialCountdown(on("2027-01-03"), today)).toBe("Trial ending in 26 days");
    expect(trialCountdown(on("2026-12-09"), today)).toBe("Trial ending tomorrow");
    expect(trialCountdown(on("2026-12-08"), today)).toBe("Trial ends today");
    // past its end (the hourly pass not run yet), no date, a bad date, no trial: nothing
    expect(trialCountdown(on("2026-12-07"), today)).toBeNull();
    expect(trialCountdown({ ...five, trial_ends_on: null }, today)).toBeNull();
    expect(trialCountdown(on("soon"), today)).toBeNull();
    expect(trialCountdown({ ...on("2026-12-15"), trial_modules: [] }, today)).toBeNull();
  });

  it("the countdown leads to Manage subscriptions with the company brought into view", () => {
    expect(manageSubscriptionHref(LIST.entities[1])).toBe(
      "/subscription/subscriptions?entity=e-scenario-5",
    );
  });

  it("a card leads into its company through Minty's re-entry; + leads to a new one", () => {
    setAuth("h.eyJ1c2VyX2lkIjoidTEifQ.s", "", "");
    expect(enterHref(LIST.entities[1])).toBe(
      `${env.ACCOUNTS_API_URL}/entity/e-scenario-5/enter` +
        `?next=${encodeURIComponent("/entity/e-scenario-5/modules")}`,
    );
    expect(createEntityHref()).toBe(`${env.ACCOUNTS_API_URL}/entity/create`);
  });

  it("an archived company sorts last and is never setting up, whatever its status says", () => {
    const early = {
      ...ARCHIVED_ROW,
      id: "e-x",
      name: "A first by name",
      status: "onboarding" as const,
    };
    for (const order of SORT_ORDERS.map(([value]) => value)) {
      const sorted = sortRows([early, ...LIST.entities, ARCHIVED_ROW], order);
      expect(
        sorted
          .slice(-2)
          .map((r) => r.id)
          .sort(),
      ).toEqual(["e-archived", "e-x"]);
    }
    expect(isArchived(early)).toBe(true);
    expect(isSettingUp(early)).toBe(false);
    expect(isArchived(LIST.entities[0])).toBe(false);
    // an older API sends no archived_at at all: active
    const older = { ...ARCHIVED_ROW };
    delete older.archived_at;
    expect(isArchived(older)).toBe(false);
  });
});

describe("the development-only clock (the user, 2026-12-11)", () => {
  it("reads the last opening in the viewer's zone, as Flask's page did", () => {
    // built from local fields, so the expectation holds in whatever zone the suite runs
    expect(lastAccessedLabel(new Date(2026, 5, 9, 17, 42).toISOString())).toBe("9 Jun 5:42 PM");
    expect(lastAccessedLabel(new Date(2026, 0, 3, 0, 5).toISOString())).toBe("3 Jan 12:05 AM");
    expect(lastAccessedLabel(new Date(2026, 11, 31, 12, 0).toISOString())).toBe("31 Dec 12:00 PM");
    expect(lastAccessedLabel(null)).toBeNull();
    expect(lastAccessedLabel("not a date")).toBeNull();
    expect(lastOpenedLabel("9 Jun 5:42 PM", "Olive Vine")).toBe(
      "Last opened 9 Jun 5:42 PM by Olive Vine",
    );
    expect(lastOpenedLabel("9 Jun 5:42 PM", null)).toBe("Last opened 9 Jun 5:42 PM");
  });
});
