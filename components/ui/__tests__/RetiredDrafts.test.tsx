// A form that no longer keeps drafts: what it left in this browser goes on the next page load -
// the cancellation reason since 2026-12-12 (the owner) - and every other form's draft stays.

import { render, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { draftKey, writeDraft, type DraftScope } from "@minty/shared/drafts";

import { RetiredDrafts } from "@/components/ui/RetiredDrafts";

function keep(scope: DraftScope, form: string, record: string): string {
  const key = draftKey(scope, form, record);
  writeDraft(key, {
    v: 1,
    form,
    record,
    shape: 1,
    userId: scope.userId,
    entityId: scope.entityId,
    savedAt: Date.now(),
    basedOn: null,
    value: { reason: "Too expensive" },
    files: [],
    missing: [],
  });
  return key;
}

describe("RetiredDrafts", () => {
  it("removes every person's cancellation-reason draft and keeps the rest", async () => {
    const ann = { userId: "u-ann", entityId: "e-1" };
    const bob = { userId: "u-bob", entityId: "e-2" };
    const gone = [keep(ann, "subscription.cancel", "e-1"), keep(bob, "subscription.cancel", "e-2")];
    const kept = [keep(ann, "settings.details", "e-1"), keep(bob, "settings.payment-codes", "e-2")];
    render(<RetiredDrafts />);
    await waitFor(() => {
      for (const key of gone) expect(localStorage.getItem(key)).toBeNull();
    });
    for (const key of kept) expect(localStorage.getItem(key)).not.toBeNull();
  });
});
