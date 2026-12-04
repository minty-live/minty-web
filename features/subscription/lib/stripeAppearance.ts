/**
 * How Stripe's Elements iframes are themed - the ONLY legitimate way to style them: the card and
 * address fields live in a cross-origin iframe no stylesheet of ours reaches.
 *
 * Built from the live roles (`@minty/shared/stripeAppearance`), not a hex copy, so the fields
 * follow Dark with the rest of the page (owner, 2026-12-04: Dark follows the device from launch).
 * The card sheet's look is the package's `sheetAppearance` (onboarding's 01-D, one definition for
 * both apps); these are minty-web's own two. Hand any of them to `useStripeAppearance`.
 */
import type { AppearanceFor } from "@minty/shared/stripeAppearance";

/**
 * 08-C's billing details - the same numbers as BillingDetailsForm's `INPUT` and `LABEL`.
 * 13.5px + a 15px line + 13.5px + two 1.5px edges = the 46px of `INPUT` (measured live: Stripe's
 * default padding drew 43px beside ours).
 */
export const detailsAppearance: AppearanceFor = (c, theme) => ({
  theme,
  labels: "above",
  variables: {
    fontFamily: "Inter, system-ui, -apple-system, sans-serif",
    fontSizeBase: "15px",
    colorBackground: c.surface,
    colorText: c.textPrimary,
    colorTextPlaceholder: c.textMuted,
    colorPrimary: c.actionPrimary,
    colorDanger: c.dangerInk,
    borderRadius: "10px",
    spacingUnit: "4px",
    // The form's own `gap-[18px]` between fields, so Stripe's rows keep our rhythm.
    gridRowSpacing: "18px",
  },
  rules: {
    ".Input": {
      border: `1.5px solid ${c.borderInput}`,
      boxShadow: "none",
      padding: "13.5px 14px",
    },
    ".Input:focus": { border: `1.5px solid ${c.borderFocus}`, boxShadow: "none", outline: "none" },
    ".Label": {
      fontSize: "13px",
      fontWeight: "600",
      color: c.textSecondary,
      marginBottom: "7px",
    },
  },
});

/**
 * The billing page's card form keeps Stripe's own look in Light (it never had a theme of ours);
 * in Dark it takes Stripe's "night" on the card's own surface, so it is not a light box.
 */
export const pageAppearance: AppearanceFor = (c, theme) =>
  theme === "night" ? { theme, variables: { colorBackground: c.surface } } : { theme };
