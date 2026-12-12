// The API's rows -> what the list shows: every module state's cell, the two sections, the three
// menu shapes (section 04·M's rule), the design's orders and the search.

import { describe, expect, it } from "vitest";

import { ENTITIES } from "@/features/subscription/__fixtures__/subscriptions";
import { TODAY } from "@/features/subscription/__fixtures__/modulePage";
import type { PortalEntity } from "@/features/subscription/api/payerPortal";
import {
  matches,
  menuFor,
  moduleCell,
  nextSort,
  rowSection,
  sortEntities,
  toRow,
} from "@/features/subscription/lib/portalRows";

const byName = (name: string): PortalEntity => {
  const e = ENTITIES.find((x) => x.entity_name === name);
  if (!e) throw new Error(name);
  return e;
};

describe("moduleCell", () => {
  it("says what the design's cells say", () => {
    const kestrel = byName("Kestrel Foods Limited");
    expect(moduleCell(kestrel.modules[0], TODAY)).toMatchObject({
      kind: "start_trial",
      text: "Start Trial",
    });
    expect(moduleCell(kestrel.modules[1], TODAY)).toMatchObject({
      kind: "trial",
      eyebrow: "Trial",
      text: "3 days remaining",
      daysRemaining: 3,
    });
    expect(moduleCell(byName("Mino Market Limited").modules[1], TODAY)).toMatchObject({
      kind: "subscribe",
      eyebrow: "Trial Expired",
      text: "Activate",
    });
    expect(moduleCell(byName("Lantern Bay Limited").modules[1], TODAY)).toMatchObject({
      kind: "active",
      text: "Active",
    });
    // The fixture cancels 30 days from TODAY, and TODAY is the real day: name the date the way
    // the cell does ("21 Oct") from the fixture's own padded date ("21 Oct 2026").
    const orchid = byName("Orchid Lane Limited").modules[1];
    expect(moduleCell(orchid, TODAY)).toMatchObject({
      kind: "cancels",
      text: `Cancels ${orchid.date?.slice(0, 6).trim()}`,
    });
    expect(moduleCell(byName("Willow Court Limited").modules[1], TODAY)).toMatchObject({
      kind: "suspended",
      text: "Suspended",
    });
  });
});

// A module that was paid for and has ended (the user, 2026-12-12): Suspended over an Activate
// button, which reactivates. Its entity stays in the main list: the Suspended section is only for
// an entity with every module past due.
const endedModule = (code: "PETTY_CASH" | "PAYMENT_REQUEST" = "PETTY_CASH") => ({
  ...byName("Willow Court Limited").modules[1],
  code,
  status: "ended" as const,
  status_label: "suspended",
  date_label: "Suspended",
});

describe("an ended paid module", () => {
  it("reads Suspended over Activate", () => {
    expect(moduleCell(endedModule(), TODAY)).toMatchObject({
      kind: "reactivate",
      eyebrow: "Suspended",
      text: "Activate",
    });
  });

  it("a viewer who may not manage sees the word, no button", () => {
    const willow = byName("Willow Court Limited");
    const row = toRow(
      { ...willow, can_manage: false, modules: [endedModule(), willow.modules[1]] },
      TODAY,
    );
    expect(row.cells[0]).toMatchObject({
      kind: "inactive",
      eyebrow: "Suspended",
      text: "Not active",
    });
  });

  it("only an entity with every module past due sits in the Suspended section", () => {
    const willow = byName("Willow Court Limited");
    const pastDue = willow.modules[1];
    expect(rowSection([pastDue, { ...pastDue, code: "PETTY_CASH" as const }])).toBe("suspended");
    expect(rowSection([endedModule(), willow.modules[1]])).toBe("active");
    expect(rowSection([endedModule(), endedModule("PAYMENT_REQUEST")])).toBe("active");
    expect(rowSection([endedModule(), willow.modules[0]])).toBe("active");
  });
});

describe("rowSection", () => {
  it("puts only a company with every module suspended below the list", () => {
    expect(rowSection(byName("Halcyon Labs Limited").modules)).toBe("suspended");
    expect(rowSection(byName("Willow Court Limited").modules)).toBe("active"); // one still on offer
    expect(rowSection(byName("Marlow Studio Limited").modules)).toBe("active"); // one still live
    expect(rowSection(byName("Nexora Health Limited").modules)).toBe("active");
  });
});

describe("menuFor - the three shapes of the ⋮", () => {
  it("both active: transfer + cancel (04·M-44)", () => {
    expect(menuFor(byName("Nexora Health Limited").modules)).toEqual([
      "request_transfer",
      "cancel_subscription",
    ]);
  });
  // During a cancellation (the user, 2026-12-11): no transfer, and Revert cancellation.
  it("active + cancelling: cancel + revert cancellation, no transfer (04·M-45)", () => {
    expect(menuFor(byName("Solera Group Limited").modules)).toEqual([
      "cancel_subscription",
      "revert_cancellation",
    ]);
  });
  it("cancelling beside anything else: revert cancellation, no transfer", () => {
    expect(menuFor(byName("Tidal Works Limited").modules)).toEqual(["revert_cancellation"]);
    expect(menuFor(byName("Northgate Limited").modules)).toEqual(["revert_cancellation"]);
    expect(menuFor(byName("Redwood Post Limited").modules)).toEqual(["revert_cancellation"]);
  });
  // No Reactivate in any shape (the user, 2026-12-11): the row's own buttons start, subscribe
  // and pay; the ⋮ only transfers, cancels and reverts a cancellation.
  it("nothing active: transfer only, never Reactivate (04·M-66)", () => {
    expect(menuFor(byName("Halcyon Labs Limited").modules)).toEqual(["request_transfer"]);
    expect(menuFor(byName("Harbour & Vine Limited").modules)).toEqual(["request_transfer"]);
  });
  it("no row in the fixtures offers Reactivate", () => {
    for (const e of ENTITIES) {
      expect(menuFor(e.modules) as string[], e.entity_name).not.toContain("reactivate");
    }
  });
});

describe("sortEntities", () => {
  it("newest company first by default, the API's order when there is no created_at", () => {
    const names = sortEntities(ENTITIES, null).map((e) => e.entity_name);
    expect(names[0]).toBe("Harbour & Vine Limited");
    expect(names[names.length - 1]).toBe("Halcyon Labs Limited");
    const undated = ENTITIES.slice(0, 3).map((e) => ({ ...e, created_at: null }));
    expect(
      sortEntities([undated[2], undated[0], undated[1]], null).map((e) => e.entity_name),
    ).toEqual([undated[2].entity_name, undated[0].entity_name, undated[1].entity_name]);
  });

  it("Entity name A→Z and Z→A", () => {
    const az = sortEntities(ENTITIES, { column: "entity", direction: "asc" }).map(
      (e) => e.entity_name,
    );
    expect(az[0]).toBe("Aetheria Capital Limited");
    expect(az[az.length - 1]).toBe("Willow Court Limited");
    const za = sortEntities(ENTITIES, { column: "entity", direction: "desc" }).map(
      (e) => e.entity_name,
    );
    expect(za[0]).toBe("Willow Court Limited");
  });

  it("a module column: whichever date comes soonest first, companies without one last", () => {
    const soonest = sortEntities(ENTITIES, { column: "PAYMENT_REQUEST", direction: "asc" });
    const first = soonest[0].modules[1];
    expect(first.status).toBe("trial_expired"); // the past dates come before the coming ones
    const withDate = soonest.filter((e) => e.modules[1].date_iso);
    const without = soonest.filter((e) => !e.modules[1].date_iso);
    expect(soonest.slice(withDate.length).every((e) => !e.modules[1].date_iso)).toBe(true);
    expect(without.length).toBeGreaterThan(0);
    for (let i = 1; i < withDate.length; i++) {
      expect(Date.parse(withDate[i - 1].modules[1].date_iso!)).toBeLessThanOrEqual(
        Date.parse(withDate[i].modules[1].date_iso!),
      );
    }
  });

  it("the arrow cycles ascending, descending, off", () => {
    expect(nextSort(null, "entity")).toEqual({ column: "entity", direction: "asc" });
    expect(nextSort({ column: "entity", direction: "asc" }, "entity")).toEqual({
      column: "entity",
      direction: "desc",
    });
    expect(nextSort({ column: "entity", direction: "desc" }, "entity")).toBeNull();
    expect(nextSort({ column: "entity", direction: "desc" }, "PETTY_CASH")).toEqual({
      column: "PETTY_CASH",
      direction: "asc",
    });
  });
});

describe("matches", () => {
  it("searches the company, the country, the subscriber and 'module status'", () => {
    const kestrel = byName("Kestrel Foods Limited");
    expect(matches(kestrel, "kestrel")).toBe(true);
    expect(matches(kestrel, "hong kong")).toBe(true);
    expect(matches(kestrel, "olive@example.com")).toBe(true);
    expect(matches(kestrel, "payment request free trial")).toBe(true);
    expect(matches(kestrel, "acme holdings")).toBe(false);
    expect(matches(kestrel, "   ")).toBe(true);
  });
});

describe("toRow", () => {
  it("assembles cells, section and menu", () => {
    const row = toRow(byName("Solera Group Limited"), TODAY);
    expect(row.cells.map((c) => c.kind)).toEqual(["active", "cancels"]);
    expect(row.section).toBe("active");
    expect(row.menu).toEqual(["cancel_subscription", "revert_cancellation"]);
  });
});

// Owner, 2026-11-12: a company the viewer only views (an admin or accountant of it; someone else
// pays) is listed with no button and no ⋮ - the subscriber alone changes it.
describe("a read-only row (can_manage false)", () => {
  it("has no ⋮ and no Start Trial or Activate, only words", () => {
    const kestrel = { ...byName("Kestrel Foods Limited"), can_manage: false };
    const row = toRow(kestrel, TODAY);
    expect(row.menu).toEqual([]);
    expect(row.cells.map((c) => c.kind)).toEqual(["inactive", "trial"]);
    expect(row.cells[0]).toMatchObject({ text: "Not subscribed" });

    const mino = toRow({ ...byName("Mino Market Limited"), can_manage: false }, TODAY);
    expect(mino.cells[1]).toMatchObject({
      kind: "inactive",
      eyebrow: "Trial Expired",
      text: "Not active",
    });
  });

  it("an older answer without the flag is the viewer's own, as before", () => {
    expect(toRow(byName("Kestrel Foods Limited"), TODAY).menu.length).toBeGreaterThan(0);
  });
});
