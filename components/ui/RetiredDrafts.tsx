"use client";

/**
 * Removes, once a page load, the browser drafts of forms that no longer keep any, so nothing a
 * person typed for them stays in this browser (every person's, signed in or not). Draws nothing.
 *
 * - `subscription.cancel`: the cancellation reason (Manage Subscriptions' Cancel / Remove dialog),
 *   kept as a draft from 2026-11-20 until the owner's decision of 2026-12-12 - the reason is typed
 *   fresh each time. Drafts expire after 7 days, but storage only lets go of them when read.
 */

import { useEffect } from "react";

import { clearDraftsForForm } from "@minty/shared/drafts";

export const RETIRED_DRAFT_FORMS = ["subscription.cancel"] as const;

export function RetiredDrafts() {
  useEffect(() => {
    for (const form of RETIRED_DRAFT_FORMS) void clearDraftsForForm(form);
  }, []);
  return null;
}
