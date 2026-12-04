"use client";

/**
 * "Subscription requests" - the recipient's side of a handover, composed (Figma 07-D/E/F): the
 * banner, then "No requests waiting" (07-F), the requests to pick from when several wait, the
 * one under review with its Confirm Subscription Transfer (07-D), or the billing-account picker
 * (07-E) - with the billing-account sheet over it while a new account is opened. The
 * `SubscriptionRequests` reads the URL and hands the parameters here; the tests render this
 * directly with fixtures.
 */

import Image from "next/image";

import { NewAccountDialog } from "@/features/subscription/components/BillingAccountDialogs";
import { PortalHero } from "@/features/subscription/components/PortalHero";
import {
  IncomingRequestReview,
  NoRequests,
  RequestList,
  TransferAccountPicker,
} from "@/features/subscription/components/SubscriptionRequestsPanels";
import {
  useSubscriptionRequests,
  type UseSubscriptionRequestsArgs,
} from "@/features/subscription/hooks/useSubscriptionRequests";

export function SubscriptionRequestsScreen(args: UseSubscriptionRequestsArgs) {
  const r = useSubscriptionRequests(args);
  const reviewing = r.reviewed && r.step === "review";
  const picking = r.reviewed && r.step !== "review";
  const title = reviewing
    ? "Transfer Subscription - Choose Modules"
    : picking
      ? "Transfer Subscription"
      : "Subscription requests";

  return (
    <div className="flex flex-col gap-8 pb-16">
      <PortalHero title={title} />

      {r.status === "error" && (
        <div
          role="alert"
          className="flex items-center gap-4 rounded-lg border border-action-danger/30 bg-status-danger-bg px-3.5 py-2.5 text-sm text-status-danger-ink"
        >
          <p>{r.error}</p>
          <button type="button" onClick={r.reload} className="font-bold">
            Try again
          </button>
        </div>
      )}
      {r.status === "loading" && (
        <div className="h-[132px] animate-pulse rounded-xl bg-surface-sunk" role="status">
          <span className="sr-only">Loading…</span>
        </div>
      )}

      {r.status === "ready" && r.requests.length === 0 && <NoRequests onBack={r.backToList} />}

      {r.status === "ready" && r.requests.length > 1 && !r.reviewed && (
        <RequestList requests={r.requests} onReview={r.review} />
      )}

      {r.status === "ready" && r.reviewed && (
        <section className="flex flex-col gap-6 rounded-xl bg-surface-card px-8 pb-8 pt-10 shadow-[0px_2px_8px_0px_rgba(0,0,0,0.1)]">
          {picking ? (
            <>
              <h2 className="text-[25px] font-bold text-text-primary">
                {r.reviewed.row.entity_name}
              </h2>
              <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[minmax(0,1fr)_auto]">
                <div className="flex justify-center">
                  <TransferAccountPicker
                    targets={r.reviewed.targets}
                    accountId={r.reviewed.accountId}
                    busy={r.busy}
                    actionError={r.actionError}
                    onPick={r.pickAccount}
                    onAdd={r.addAccount}
                    onConfirm={r.confirmAccount}
                  />
                </div>
                <Image
                  src="/portal/minty-lemon-handoff.png"
                  alt=""
                  width={433}
                  height={270}
                  unoptimized
                  className="justify-self-center lg:mt-16"
                />
              </div>
            </>
          ) : (
            <IncomingRequestReview
              reviewed={r.reviewed}
              busy={r.busy}
              actionError={r.actionError}
              onChangeCard={r.chooseAccount}
              onToggleModule={r.toggleModule}
              onAccept={() => void r.accept()}
              onDecline={() => void r.decline()}
            />
          )}
        </section>
      )}

      {r.addingAccount && (
        <NewAccountDialog
          fixture={args.fixture}
          onOpened={r.accountOpened}
          onClose={r.cancelAddAccount}
        />
      )}
    </div>
  );
}
