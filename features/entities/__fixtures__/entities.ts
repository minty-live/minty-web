/**
 * The select-company list per state - the rows of Figma 02-A's background (the design drew
 * today's Flask page), shared by Vitest, Playwright's `page.route` stubs and the dev-only
 * `?fixture=` switch (`hooks/useEntityList`).
 */

import type { EntityListAnswer, EntityRow } from "@/features/entities/api/entities";

const HOUR = 3_600_000;

/** An instant `hours` ago - so a fixture's "last opened" never drifts into the future. */
function hoursAgo(hours: number): string {
  return new Date(Date.now() - hours * HOUR).toISOString();
}

/** The viewer's calendar day `days` from today, as accounts-api sends `trial_ends_on`. */
function dayFromToday(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** The day `days` ago, for a company's creation. */
function daysAgo(days: number): string {
  return hoursAgo(days * 24);
}

/**
 * Each row's own `last_viewed_at` (the viewer's visits) and `created_at` are set so every sort
 * gives a different order: Last viewed 5, Scenario, 6, 2, 8, then the never-viewed 9 and 10 A - Z;
 * Created date Scenario, 9, 8, 10, 6, 5, 2.
 */
function row(overrides: Partial<EntityRow> & Pick<EntityRow, "id" | "name">): EntityRow {
  return {
    status: "connected",
    modules: ["PETTY_CASH"],
    trial_modules: [],
    trial_module_names: [],
    last_accessed_at: hoursAgo(2),
    last_accessed_by: "Olive Vine",
    created_at: daysAgo(30),
    last_viewed_at: null,
    ...overrides,
  };
}

const BOTH = ["PAYMENT_REQUEST", "PETTY_CASH"];

export const LIST: EntityListAnswer = {
  entities: [
    row({
      id: "e-scenario",
      name: "Scenario",
      status: "onboarding",
      last_accessed_at: null,
      last_accessed_by: null,
      created_at: daysAgo(1),
      last_viewed_at: hoursAgo(3),
    }),
    row({
      id: "e-scenario-5",
      name: "Digitalisation - Scenario 5 - Free trial + Active",
      modules: BOTH,
      trial_modules: ["PETTY_CASH"],
      trial_module_names: ["Petty Cash"],
      last_accessed_at: hoursAgo(1),
      xero_org_name: "Digitalisation Ltd (HK)",
      trial_ends_on: dayFromToday(7),
      can_manage_subscription: true,
      created_at: daysAgo(200),
      last_viewed_at: hoursAgo(1),
    }),
    row({
      id: "e-scenario-6",
      name: "Digitalisation - Scenario 6 - Expired + Free trial",
      trial_modules: ["PETTY_CASH"],
      trial_module_names: ["Petty Cash"],
      // a cashier's company: the countdown, but no way into Manage subscriptions
      trial_ends_on: dayFromToday(1),
      can_manage_subscription: false,
      created_at: daysAgo(100),
      last_viewed_at: hoursAgo(5),
    }),
    row({
      id: "e-scenario-10",
      name: "Digitalisation - Scenario 10 - Resume Module After A Renewal",
      status: "disconnected",
      created_at: daysAgo(50),
    }),
    row({
      id: "e-scenario-2",
      name: "Digitalisation - Scenario 2: 1 Trial + Not started",
      modules: BOTH,
      trial_modules: BOTH,
      trial_module_names: ["Payment Request", "Petty Cash"],
      last_accessed_by: null,
      trial_ends_on: dayFromToday(26),
      can_manage_subscription: true,
      created_at: daysAgo(300),
      last_viewed_at: hoursAgo(24),
    }),
    row({
      id: "e-scenario-9",
      name: "Digitalisation - Scenario 9 - Modules Cancelled On Different Dates",
      modules: BOTH,
      created_at: daysAgo(10),
    }),
    row({
      id: "e-scenario-8",
      name: "Digitalisation - Scenario 8 - Both Active",
      modules: BOTH,
      created_at: daysAgo(20),
      last_viewed_at: hoursAgo(48),
    }),
  ],
  notices: [],
};

export const EMPTY: EntityListAnswer = { entities: [], notices: [] };

/** A superuser's "All": every company, one of them archived (2026-11-10). */
export const ARCHIVED_ROW = row({
  id: "e-archived",
  name: "Gold Moon Company",
  status: "disconnected",
  archived_at: new Date(Date.now() - 24 * HOUR).toISOString(),
});
export const SUPERUSER: EntityListAnswer = {
  entities: [...LIST.entities, ARCHIVED_ROW],
  notices: [],
  is_superuser: true,
};

/**
 * The same list for someone the company invited while its setup is still in progress (owner,
 * 2026-12-08): the Scenario row is theirs to see, not to open.
 */
export const INVITED: EntityListAnswer = {
  ...LIST,
  entities: LIST.entities.map((e) =>
    e.status === "onboarding"
      ? { ...e, can_set_up: false, setup_contact: "Rebecca Park, rebecca@park.test" }
      : e,
  ),
};

export const FIXTURES = { LIST, EMPTY, SUPERUSER, INVITED } as const;
export type EntityFixture = keyof typeof FIXTURES;

export function isEntityFixture(name: string | null | undefined): name is EntityFixture {
  return name === "LIST" || name === "EMPTY" || name === "SUPERUSER";
}
