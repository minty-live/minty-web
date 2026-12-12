/**
 * The two cards side by side, laid out as onboarding's module step lays its cards out (300px
 * cards 42px apart, what goes under a card 34px below it). Each card's CTA sits under it - or,
 * when both cards share the same company-wide CTA (frames 03-B, 03-C, 03-F), one CTA centred
 * under the pair. No CTAs at all for a viewer who may not manage the subscription.
 */

import type { ModuleCode } from "@/features/subscription/api/moduleSettings";
import type {
  ModuleCta as ModuleCtaModel,
  ModuleView,
} from "@/features/subscription/lib/moduleState";

import { ModuleCard } from "@/features/subscription/components/ModuleCard";
import { ModuleCta } from "@/features/subscription/components/ModuleCta";

export type ModuleCtaHandlers = {
  startTrial: (code: ModuleCode) => void;
  manage: () => void;
  activate: (code: ModuleCode) => void;
  /**
   * Confirming a started trial: the Billing Accounts picker, here on the page. Per COMPANY,
   * so it takes no code - confirming billing stamps every module row of the entity.
   */
  activateTrial: () => void;
  resume: (code: ModuleCode) => void;
  reactivate: (codes: ModuleCode[]) => void;
};

/** `codes`: the card's own, or every card's for the shared CTA (only Reactivate uses them all). */
function press(cta: ModuleCtaModel, codes: ModuleCode[], on: ModuleCtaHandlers): () => void {
  const code = codes[0];
  switch (cta.kind) {
    case "start_trial":
      return () => on.startTrial(code);
    case "manage":
      return on.manage;
    case "activate":
      return () => on.activate(code);
    case "activate_trial":
      return on.activateTrial;
    case "resume":
      return () => on.resume(code);
    case "reactivate":
    case "reactivate_ended":
      // Both tick the modules on the list's row; what the tick does is the row's (`tickOf`).
      return () => on.reactivate(codes);
  }
}

export function ModuleCardGrid({
  views,
  shared,
  canManage,
  busyCode,
  on,
}: {
  views: ModuleView[];
  shared: ModuleCtaModel | null;
  canManage: boolean;
  busyCode: ModuleCode | null;
  on: ModuleCtaHandlers;
}) {
  return (
    <div className="flex flex-col items-center gap-[34px]">
      <ul className="flex flex-wrap justify-center gap-[42px]">
        {views.map((view) => (
          <li key={view.code} className="flex w-[300px] flex-col items-center gap-[34px]">
            <ModuleCard view={view} />
            {canManage && !shared && (
              <ModuleCta
                cta={view.cta}
                busy={busyCode === view.code}
                onClick={press(view.cta, [view.code], on)}
              />
            )}
          </li>
        ))}
      </ul>
      {/* Dispatched through `press` like any other CTA, not hard-wired to `on.manage`: the
          shared slot carries `activate_trial` and `reactivate` too, each one company-wide act.
          Every card's code goes along - Reactivate ticks them all; the others ignore them. */}
      {canManage && shared && views.length > 0 && (
        <ModuleCta
          cta={shared}
          onClick={press(
            shared,
            views.map((v) => v.code),
            on,
          )}
        />
      )}
    </div>
  );
}
