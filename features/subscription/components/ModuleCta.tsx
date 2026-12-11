/**
 * A card's call to action in two looks: filled (teal, white text) and outline (teal border and
 * text) - the outline is Manage Subscription's alone (the user, 2026-12-11; an active
 * subscription's was a text link with a chevron until then). Labels come from the ModuleView;
 * what pressing it does is the hook's business.
 *
 * One button shape since frames 03-A, B and D were redesigned (2026-09-22): 248x66, radius
 * 24, a 1px outline for the outline look. Where it sits - inside the card, under it, or once
 * under the pair - is the grid's business.
 */

import type { ModuleCta as ModuleCtaModel } from "@/features/subscription/lib/moduleState";

const LOOK: Record<ModuleCtaModel["variant"], string> = {
  filled:
    "h-[66px] w-[248px] rounded-[24px] bg-brand-primary text-lg font-bold text-action-on-primary hover:opacity-90",
  outline:
    "h-[66px] w-[248px] rounded-[24px] border border-action-secondary-border bg-surface-card text-lg font-bold text-action-secondary-text hover:bg-[var(--card-live)]",
};

export function ModuleCta({
  cta,
  onClick,
  busy = false,
}: {
  cta: ModuleCtaModel;
  onClick: () => void;
  busy?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={busy}
      aria-busy={busy || undefined}
      className={`${LOOK[cta.variant]} disabled:cursor-wait disabled:opacity-60`}
    >
      {cta.label}
    </button>
  );
}
