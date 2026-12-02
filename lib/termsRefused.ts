/**
 * A call was refused because the Terms are owed (the T&C rework, 2026-12-02, fail closed): every
 * Minty API answers 403 `{code: "terms_acceptance_required"}` (`@minty/shared/termsOwed`) to a
 * person who owes them - a new version went live while the page sat open, or the token was handed
 * out before they agreed. `lib/apiClient.ts` reports it here; `lib/terms.ts` forgets its "nothing
 * owed" for the token, and the Terms gate (`components/ui/TermsGate.tsx`) asks again and opens the
 * panel. A seam of its own, so the client and `lib/terms.ts` (which calls through the client) do
 * not import each other.
 */

type Listener = () => void;

const listeners = new Set<Listener>();

/** Tell whoever listens that a call was refused for the Terms. */
export function termsRefused(): void {
  listeners.forEach((listener) => listener());
}

export function onTermsRefused(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
