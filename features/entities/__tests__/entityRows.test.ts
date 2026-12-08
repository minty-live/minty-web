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
  setupLockedHint,
  lastAccessedLabel,
  lastOpenedLabel,
  sortRows,
  trialLabel,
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
      "You can open it once its setup is finished. For updates, contact Rebecca Park.",
    );
    expect(setupLockedHint({ ...theirs, setup_contact: null })).toBe(
      "You can open it once its setup is finished.",
    );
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

  it("puts setup in progress first, then A→Z ignoring case, numbers in order, input untouched", () => {
    const before = LIST.entities.map((r) => r.id);
    const lower = { ...LIST.entities[6], id: "e-lower", name: "digitalisation - Scenario 3" };
    expect(sortRows([...LIST.entities, lower]).map((r) => r.id)).toEqual([
      "e-scenario", // onboarding, though "S" sorts after "D"
      "e-scenario-2",
      "e-lower",
      "e-scenario-5",
      "e-scenario-6",
      "e-scenario-8",
      "e-scenario-9",
      "e-scenario-10",
    ]);
    expect(LIST.entities.map((r) => r.id)).toEqual(before);
  });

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

  it("the trial badge says which modules it is about, and is absent without a trial", () => {
    const [, five, , ten, two] = LIST.entities;
    expect(trialLabel(five)).toBe("Free trial: Petty Cash");
    expect(trialLabel(two)).toBe("Free trial: Payment Request, Petty Cash");
    expect(trialLabel(ten)).toBeNull();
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
    const sorted = sortRows([early, ...LIST.entities, ARCHIVED_ROW]);
    expect(sorted.slice(-2).map((r) => r.id)).toEqual(["e-x", "e-archived"]);
    expect(isArchived(early)).toBe(true);
    expect(isSettingUp(early)).toBe(false);
    expect(isArchived(LIST.entities[0])).toBe(false);
    // an older API sends no archived_at at all: active
    const older = { ...ARCHIVED_ROW };
    delete older.archived_at;
    expect(isArchived(older)).toBe(false);
  });
});
