"use client";

/**
 * The header of the payer portal's pages: minty-payment-request-web's header (`components/ui/AppHeader`),
 * as every page here must read as one of its pages. Its left is the page's own way back
 * (`PortalBack`), lined up with the teal banner - no "‹ Entity List" and no title since
 * 2026-09-29 (the user); the banner names the page. No company name at its right either (the
 * user, 2026-12-08): these pages cover every company the person pays for, so the one in the
 * cookie would mislead. The side menu works out for itself whether a company is in the cookie
 * (its Petty Cash / Payment Request sections and Settings show only then).
 */

import { AppHeader } from "@/components/ui/AppHeader";

import { PortalBackSlot } from "@/features/subscription/components/PortalBack";

export function PortalChrome() {
  return <AppHeader lead={<PortalBackSlot />} />;
}
