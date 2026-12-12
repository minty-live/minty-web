"use client";

/**
 * The payer portal's Manage Subscriptions page, composed (Figma section 04): the banner, the
 * transfer requests, the payment-failed line when a renewal failed, the search, and the list -
 * or its empty / no-match / loading / could-not-load state. A change asks in its modal (Figma
 * section 06) first; one that bills then asks which account pays ("Billing Accounts", 08-A's
 * sheet) before it is applied. A change that just
 * landed shows its result (05·C): in the list,
 * as that company's row, or - a cancellation - as the whole page, the banner retitled.
 * `ManageSubscriptions` reads the URL and hands the parameters here; the tests render this
 * directly with fixtures.
 */

import { LeaveDialog } from "@/components/ui/LeaveDialog";
import { useDraftScope } from "@/lib/draftScope";
import { HUB_PATHS } from "@/lib/hubPaths";

import { AccountPickerDialog } from "@/features/subscription/components/BillingAccountDialogs";
import { ChangeDialog } from "@/features/subscription/components/ChangeDialog";
import { PaymentFailedDialog } from "@/features/subscription/components/InterruptedDialogs";
import { ChangeResultPage } from "@/features/subscription/components/ChangeResultView";
import {
  ListEmpty,
  ListError,
  ListNoMatch,
  ListSkeleton,
} from "@/features/subscription/components/ListStates";
import { PaymentFailedBanner } from "@/features/subscription/components/PaymentFailedBanner";
import { PortalHero } from "@/features/subscription/components/PortalHero";
import { SearchField } from "@/features/subscription/components/SearchField";
import { StartTrialDialog } from "@/features/subscription/components/StartTrialDialog";
import { SubscriptionsTable } from "@/features/subscription/components/SubscriptionsTable";
import { TransferRequestCard } from "@/features/subscription/components/TransferRequestCard";
import {
  useSubscriptionsList,
  type UseSubscriptionsListArgs,
} from "@/features/subscription/hooks/useSubscriptionsList";
import type { MenuItem } from "@/features/subscription/lib/portalRows";

export function ManageSubscriptionsScreen(args: UseSubscriptionsListArgs) {
  const m = useSubscriptionsList(args);
  const nothingShown = m.active.length === 0 && m.suspended.length === 0;
  // the cancellation reason's browser draft is per person and per company
  const cancelDraftScope = useDraftScope(m.changePrompt?.entity.entity_id);

  const onMenu = (entity: Parameters<typeof m.toggleRow>[0], item: MenuItem) => {
    if (item === "request_transfer") m.requestTransfer(entity);
    else if (item === "cancel_subscription") m.cancelSubscription(entity);
    else m.reactivate(entity); // revert_cancellation: ticks every module not active
  };

  if (m.result && m.result.result.layout === "page") {
    const { entity, result } = m.result;
    const row = [...m.active, ...m.suspended].find((r) => r.entity.entity_id === entity.entity_id);
    return (
      <div className="flex flex-col gap-8 pb-16">
        <PortalHero title={result.hero ?? "Manage Subscriptions"} />
        <ChangeResultPage
          entity={entity}
          result={result}
          menu={row?.menu ?? []}
          onMenu={(item) => onMenu(entity, item)}
          onBack={m.dismissResult}
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-8 pb-16">
      <PortalHero title="Manage Subscriptions" onBack={m.back} />

      {m.transfers.length > 0 && (
        <section aria-label="Transfer requests" className="flex flex-col gap-4">
          <h2 className="px-3 text-[25px] font-bold text-ink">Transfer Request Received</h2>
          {m.transfers.map((t) => (
            <TransferRequestCard key={t.id} transfer={t} onReview={m.reviewTransfer} />
          ))}
        </section>
      )}

      {m.paymentFailed && <PaymentFailedBanner onUpdatePaymentMethod={m.updatePaymentMethod} />}

      {m.status !== "error" && m.hasEntities && (
        // Sticks under the sticky header (the user, 2026-09-29). The white band (py-3, taken back
        // by -my-3 so the gap is unchanged) hides the rows scrolling past its rounded corners; z
        // above a row's ⋮ menu (z-30), below the header (z-40).
        <div className="sticky top-[var(--app-header-h)] z-[35] -my-3 bg-surface-page py-3">
          <SearchField value={m.searchInput} onChange={m.setSearchInput} />
        </div>
      )}

      {m.status === "loading" && <ListSkeleton />}
      {m.status === "error" && <ListError message={m.error ?? ""} onRetry={m.reload} />}
      {m.status === "ready" && !m.hasEntities && <ListEmpty entityListHref={HUB_PATHS.entities} />}
      {m.status === "ready" && m.hasEntities && nothingShown && <ListNoMatch />}
      {m.status === "ready" && !nothingShown && (
        <SubscriptionsTable
          active={m.active}
          suspended={m.suspended}
          sort={m.sort}
          onToggleSort={m.toggleSort}
          focusEntityId={m.focusEntityId}
          open={
            m.openEntityId && m.summary.status !== "idle"
              ? {
                  entityId: m.openEntityId,
                  status: m.summary.status,
                  calculating: m.summary.calculating,
                  view: m.summary.view,
                  error: m.summary.error,
                }
              : null
          }
          result={
            m.result ? { entityId: m.result.entity.entity_id, result: m.result.result } : null
          }
          on={{
            onToggle: m.toggleRow,
            onStartTrial: m.askStartTrial,
            onSubscribe: m.subscribe,
            onReactivate: m.reactivateEnded,
            onActivate: m.activateChange,
            onMenu,
            onTick: (_entity, code) => m.summary.toggleTick(code),
            onConfirmChange: m.confirmChange,
            onChangePaymentMethod: m.changePaymentMethod,
            onRetrySummary: m.summary.reload,
            onResultBack: m.dismissResult,
          }}
        />
      )}

      {m.changePrompt && (
        <ChangeDialog
          modal={m.changePrompt.modal}
          entityName={m.changePrompt.entity.entity_name}
          busy={m.changeBusy}
          // A paid cancellation asks why, optionally (owner, 2026-11-13: free text); a trial
          // stopping is not a cancellation and is not asked.
          askReason={
            m.changePrompt.modal.kind === "remove" ||
            m.changePrompt.modal.kind === "cancel_subscription"
          }
          onConfirm={(reason) => m.applyChangePrompt(reason)}
          onBack={m.dismissChangePrompt}
          // the reason's browser draft: per person and company, the company's one subscription
          draft={{ scope: cancelDraftScope, record: m.changePrompt.entity.entity_id }}
        />
      )}

      {m.accountStep && (
        <AccountPickerDialog
          key={m.accountStep.key}
          data={m.accountStep.data}
          currentId={m.accountStep.picked}
          targets={m.accountStep.targets}
          busy={m.changeBusy}
          error={m.accountStep.error}
          lead={m.accountStep.lead}
          renewable={m.accountStep.renewable}
          onConfirm={(accountId) => void m.confirmAccount(accountId)}
          onOpened={m.accountOpened}
          onCardAdded={m.accountCardAdded}
          onClose={m.dismissAccountStep}
        />
      )}

      {/* Paid: the change's section-06 modal celebrates it (the owner, 2026-11-11 - the billing
          account first, then "You have unlocked …"). Nothing to go back to: its Confirm, Escape
          and the backdrop all land the row on its result. */}
      {m.celebration && (
        <ChangeDialog
          modal={m.celebration.modal}
          entityName={m.celebration.entity.entity_name}
          busy={false}
          hideBack
          onConfirm={m.confirmCelebration}
          onBack={m.confirmCelebration}
        />
      )}

      {m.declined && (
        <PaymentFailedDialog
          card={m.declined.prompt.card ?? m.summary.view?.paymentMethod?.label ?? null}
          autoRetry={m.declined.autoRetry}
          busy={m.changeBusy}
          onTryAgain={() => void m.retryDeclined()}
          onDone={m.dismissDeclined}
        />
      )}

      {m.leavePrompt && <LeaveDialog onDiscard={m.discardAndLeave} onStay={m.stay} />}

      {m.trialPrompt && (
        <StartTrialDialog
          entityName={m.trialPrompt.entity.entity_name}
          code={m.trialPrompt.code}
          moduleName={m.trialPrompt.moduleName}
          busy={m.trialBusy}
          onConfirm={() => void m.confirmStartTrial()}
          onBack={m.dismissTrialPrompt}
        />
      )}
    </div>
  );
}
