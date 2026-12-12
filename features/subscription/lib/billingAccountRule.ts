/**
 * ONE SUBSCRIBER = ONE BILLING ACCOUNT (owner, 2026-12-12).
 *
 * The API, the schema and every screen here still hold several billing accounts per payer - kept
 * for later. While this is false:
 *
 * - every read of the accounts shows the payer's OLDEST only (`oneAccountOnly`, applied where
 *   `api/payerPortal` reads them) - a payer who opened several before the rule sees the first;
 * - nothing offers to open another ("New billing account" only where there is none yet), to pick
 *   one (08-A/08-B's card, Manage Subscriptions' sheet when the one account can pay), or to move
 *   a company between them ("Change billing account", the row's Change);
 * - an account that cannot pay offers "Add a card to <account>" instead.
 *
 * minty-subscription-api's `store.MULTI_BILLING_ACCOUNTS` holds the same rule on the server, and
 * minty-onboarding-web's `lib/billing.ts` its own. Turning all three to true brings the
 * multi-account screens back unchanged. Import-free, so the API client can read it.
 */
export const MULTI_BILLING_ACCOUNTS = false;

/** The accounts a screen may show: all of them, or (one account per payer) the oldest. */
export function oneAccountOnly<T extends { accounts: unknown[] }>(data: T): T {
  if (MULTI_BILLING_ACCOUNTS || data.accounts.length <= 1) return data;
  // The API lists them oldest first.
  return { ...data, accounts: data.accounts.slice(0, 1) };
}
