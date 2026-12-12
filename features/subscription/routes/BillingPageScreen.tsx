"use client";

/**
 * "Manage billing details and Payment Methods" - one billing account's page, composed (Figma
 * 08-B and its states): the banner, the account's next bill and who it is addressed to (with
 * the way to 08-C), the expired-card line when there is one (08-I), its cards with their menus
 * (08-W/08-X, 08-H when there are none, 08-J expanded), its invoices - a declined one red, with
 * *Retry payment* and, when the card declines again, 06·B's "Payment could not be processed"
 * (08-K); each Inv# opening a view-only preview of the invoice's PDF (`InvoicePreviewDialog`),
 * which hands the keyboard back to it on closing - and the two things a card can ask - it has
 * just been added (08-N/08-S) or it is being removed (08-R). Both top cards - Next billing and
 * Payment Methods - open 08-A's own
 * billing-account picker (`AccountPickerDialog`) on a click, the same way 08-A's card does;
 * picking another account lands this same page on IT (`confirmPick`), rather than only
 * rewriting the URL as 08-A does. A payer with no
 * account at all is offered one instead, opened in onboarding's sheet (`NewAccountDialog`).
 * `BillingPage` reads the URL and hands the parameters here; the tests render this directly with
 * fixtures.
 */

import {
  AccountPickerDialog,
  NewAccountDialog,
} from "@/features/subscription/components/BillingAccountDialogs";
import { PortalHero } from "@/features/subscription/components/PortalHero";
import {
  AccountEntitiesPanel,
  ExpiredCardNotice,
  InvoiceHistoryTable,
  NextBillingCard,
  NoAccountPanel,
  OneCardPanel,
  PaymentMethodsPanel,
} from "@/features/subscription/components/BillingPanels";
import {
  CardAddedDialog,
  RemoveCardDialog,
  shortCardName,
} from "@/features/subscription/components/CardDialogs";
import { PaymentFailedDialog } from "@/features/subscription/components/InterruptedDialogs";
import { InvoicePreviewDialog } from "@/features/subscription/components/InvoicePreviewDialog";
import {
  useBillingPage,
  type UseBillingPageArgs,
} from "@/features/subscription/hooks/useBillingPage";
import { MULTI_BILLING_ACCOUNTS } from "@/features/subscription/lib/billingAccountRule";
import {
  BILLING_TITLE,
  CHANGED_CARD,
  CHANGED_CARD_OTHER,
} from "@/features/subscription/lib/billing";

export function BillingPageScreen(args: UseBillingPageArgs) {
  const b = useBillingPage(args);

  return (
    <div className="flex flex-col gap-8 pb-16">
      <PortalHero title={BILLING_TITLE} onBack={b.back} />

      {b.status === "error" ? (
        <div
          role="alert"
          className="flex flex-col items-start gap-3 rounded-lg border border-action-danger/30 bg-status-danger-bg px-4 py-3 text-sm text-status-danger-ink"
        >
          {b.error}
          <button
            type="button"
            onClick={b.reload}
            className="rounded-lg border border-action-danger/30 bg-surface-card px-4 py-1.5 font-semibold"
          >
            Try again
          </button>
        </div>
      ) : b.status === "ready" && !b.account ? (
        <div className="mx-auto flex w-full max-w-[942px] flex-col gap-8">
          <NoAccountPanel onOpen={b.openAccount} />
        </div>
      ) : (
        // The design's blocks sit in a 942px column inside the banner's 1298px one.
        <div className="mx-auto flex w-full max-w-[942px] flex-col gap-8">
          {!MULTI_BILLING_ACCOUNTS && args.changed && (
            <p
              role="status"
              className={`rounded-lg border px-4 py-3 text-[15px] ${
                args.changed === "failed"
                  ? "border-action-danger/30 bg-status-danger-bg text-status-danger-ink"
                  : "border-border-subtle bg-surface-sunk text-text-primary"
              }`}
            >
              {CHANGED_CARD[args.changed] ?? CHANGED_CARD_OTHER}
            </p>
          )}
          <NextBillingCard
            next={b.next}
            onChangeDetails={b.account ? b.changeDetails : undefined}
            onPick={b.openPicker}
          />
          {b.expired && <ExpiredCardNotice text={b.expired} onAdd={b.addCard} />}
          {!MULTI_BILLING_ACCOUNTS ? (
            <OneCardPanel
              row={b.rows.find((row) => row.card.id === b.account?.default_id) ?? null}
              busy={b.busy || b.status === "loading"}
              actionError={b.actionError}
              accountFailed={b.next.failed}
              onChange={b.addCard}
            />
          ) : (
            <PaymentMethodsPanel
              rows={b.rows}
              shown={b.shown}
              expanded={b.expanded}
              showMore={b.showMore}
              busy={b.busy || b.status === "loading"}
              actionError={b.actionError}
              menuFor={b.menuFor}
              onMenu={b.onMenu}
              onToggle={b.toggleExpanded}
              onAdd={b.addCard}
              onPick={b.openPicker}
              accountFailed={b.next.failed}
            />
          )}
          <InvoiceHistoryTable
            invoices={b.invoices}
            loadError={b.invoicesError}
            onReload={b.reloadInvoices}
            amountHeader={b.invoiceHeader}
            paging={b.invoicePaging}
            onPage={b.goToInvoicePage}
            onPerPage={b.setInvoicesPerPage}
            onPdf={(invoiceId) => void b.downloadInvoicePdf(invoiceId)}
            pdfBusy={b.pdfBusy}
            pdfError={b.pdfError}
            onPreview={(invoiceId) => void b.previewInvoice(invoiceId)}
            onBreakdown={(invoiceId) => void b.downloadBreakdown(invoiceId)}
            breakdownBusy={b.breakdownBusy}
            breakdownError={b.breakdownError}
            onRetry={(invoiceId) => void b.retryInvoice(invoiceId)}
            retrying={b.retrying}
            retryNotice={b.retryNotice}
          />
          {b.account && <AccountEntitiesPanel entities={b.account.companies} />}
        </div>
      )}

      {MULTI_BILLING_ACCOUNTS && b.added && (
        <CardAddedDialog
          added={b.added}
          busy={b.busy}
          onSetDefault={b.makeAddedDefault}
          onDone={b.dismissAdded}
        />
      )}
      {MULTI_BILLING_ACCOUNTS && b.prompt && (
        <RemoveCardDialog
          prompt={b.prompt}
          busy={b.busy}
          error={b.actionError}
          onConfirm={b.confirmRemove}
          onBack={b.dismissPrompt}
        />
      )}
      {b.preview && (
        // One dialog per invoice, so another's preview starts clean. It gives the keyboard back
        // to what had it when it opened - the Inv# that opened it.
        <InvoicePreviewDialog
          key={b.preview.invoiceId}
          preview={b.preview}
          onClose={b.closePreview}
        />
      )}
      {b.declined && (
        // The card declined again: the account's own card named, and the scheduled retries
        // promised only while collection is running.
        <PaymentFailedDialog
          card={
            b.account?.card ? shortCardName(b.account.card.brand_label, b.account.card.last4) : null
          }
          autoRetry={Boolean(b.account?.in_dunning)}
          busy={b.retrying !== null}
          onTryAgain={b.tryAgain}
          onDone={b.closeDeclined}
        />
      )}
      {b.opening && (
        <NewAccountDialog
          fixture={args.fixture}
          onOpened={b.accountOpened}
          onClose={b.closeOpening}
        />
      )}
      {/* Sibling of the cards, never inside them: a click in the dialog would otherwise bubble
          to a card's own click and reopen the picker under it (the same rule 08-A follows). */}
      {b.picking && b.accounts && (
        <AccountPickerDialog
          data={b.accounts}
          currentId={b.account?.id ?? null}
          fixture={args.fixture}
          onConfirm={b.confirmPick}
          onOpened={b.accountOpened}
          onClose={b.closePicker}
        />
      )}
    </div>
  );
}
