"use client";

/**
 * The billing-account dialogs of 08-A and 08-B, all three built from onboarding's sheet
 * (`AccountSheet` - its `BillingSheet`, 01-L / 01-D / 01-J), so they look and behave as it does:
 *
 * - WHICH ACCOUNT TO SHOW (`AccountPickerDialog`) - opened by clicking 08-A's card: the accounts
 *   as radio rows, *New billing account* under them, Confirm. Picking changes nothing but the
 *   page (the choice rides in the URL). *New billing account* turns the SAME sheet into the form,
 *   and a saved account into 01-J; Done lands 08-A on it. With no account to list, it opens on
 *   the form (onboarding's empty wallet). Manage Subscriptions asks with it too - WHICH ACCOUNT
 *   PAYS for a company, when Confirm Subscription Change is pressed on a change that bills -
 *   with the rows the API would refuse disabled, as the move's step 2 does.
 * - "CHANGE BILLING ACCOUNT" (`MoveCompanyDialog`) - moves ONE company to another account, in
 *   two steps: the company (each row names the account it is on now), then where it goes.
 *   Nothing is charged; its paid days travel with it. The rows the API would refuse are shown
 *   and disabled with the reason, rather than refused after Confirm. Step 2's *New billing
 *   account* opens one in place, and the company moves onto it.
 * - "OPEN A BILLING ACCOUNT" (`NewAccountDialog`) - 08-B for a payer with none: the form, then
 *   01-J; and the handover's 07-E, whose "New billing account" opens one over the offer.
 *
 * Section 08 draws none of these: the look is onboarding's, the pickers' words are ours.
 *
 * ONE ACCOUNT PER PAYER (`MULTI_BILLING_ACCOUNTS` off, owner 2026-12-12): *New billing account*
 * is offered only to a payer with none, and when "which account pays" has ONE answer that can
 * pay, the sheet confirms it itself and is never drawn - it appears only if that is refused, or
 * the one account cannot pay ("Add a card to …").
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { ApiError } from "@/lib/apiClient";
import {
  setAccountDefaultCard,
  type BillingAccount,
  type BillingAccounts,
  type ConfirmedCard,
} from "@/features/subscription/api/payerPortal";
import {
  AccountRow,
  NewAccountStage,
  SheetFlag,
  SheetFrame,
  SheetRow,
  newAccountFrame,
  useNewAccountSheet,
} from "@/features/subscription/components/AccountSheet";
import {
  SHEET_ADD,
  SHEET_ERROR,
  SHEET_GHOST,
  SHEET_LIST,
  SHEET_PAIR,
  SHEET_PAIR_BACK,
  SHEET_PAIR_MAIN,
  SHEET_PRIMARY,
  SHEET_SINGLE,
} from "@/components/ui/sheetClasses";
import { CardCapturePanel } from "@/features/subscription/components/CardCaptureForm";
import { useSetupIntent, type OpenedAccount } from "@/features/subscription/hooks/useCardForm";
import { STRIPE_NOTE } from "@/features/subscription/lib/billing";
import {
  BILLING_ACCOUNTS,
  CARD_NOT_CHARGED,
  CONFIRM_BUSY,
  SAVE_CARD,
  MOVE_BLOCK_LABEL,
  MOVE_BUSY,
  MOVE_NO_COMPANIES,
  MOVE_PICK_COMPANY,
  MOVE_PICK_COMPANY_LEAD,
  MULTI_BILLING_ACCOUNTS,
  NEW_BILLING_ACCOUNT,
  PAYMENT_FAILED_CHIP,
  addCardTo,
  moveTargets,
  movableCompanies,
  type MoveTarget,
} from "@/features/subscription/lib/billingAccounts";

/**
 * The accounts as radio rows, each that cannot be picked disabled with its reason - the list of
 * "Billing Accounts" (below), and of the handover's 07-E, which asks the same question of the
 * incoming payer ("which account pays for this company?") in its own panel.
 */
export function AccountTargetList({
  rows,
  picked,
  busy = false,
  name = "billing-account",
  onPick,
}: {
  rows: MoveTarget[];
  picked: string | null;
  busy?: boolean;
  name?: string;
  onPick: (accountId: string) => void;
}) {
  return (
    <ul className={SHEET_LIST}>
      {rows.map(({ account, block }) => (
        <AccountRow
          key={account.id}
          name={name}
          account={account}
          checked={picked === account.id}
          disabled={busy || block !== null}
          onSelect={onPick}
          // A row that cannot be picked says why; the others keep the account's own flags
          // (`undefined`, not null - AccountRow reads null as "no flags").
          flags={
            block ? (
              <SheetFlag
                text={MOVE_BLOCK_LABEL[block]}
                tone={
                  block === "in_dunning" || block === "no_card" || block === "card_expired"
                    ? "red"
                    : "grey"
                }
              />
            ) : undefined
          }
        />
      ))}
    </ul>
  );
}

/**
 * Which billing account 08-A shows - and the way to open another. Manage Subscriptions asks
 * with the same sheet which account PAYS for a company before a change that bills is applied:
 * it passes `targets` (the rows that cannot take the company, disabled with their reason),
 * `busy` from Confirm until the change is paid for (Confirm reads "Confirming…" and nothing
 * closes the sheet), the API's refusal as `error`, and a `lead` line.
 */
export function AccountPickerDialog({
  data,
  currentId,
  fixture,
  targets,
  busy = false,
  error = null,
  lead,
  renewable = null,
  onConfirm,
  onOpened,
  onCardAdded,
  onClose,
}: {
  data: BillingAccounts;
  currentId: string | null;
  fixture?: string | null;
  /** Every account, each with the reason it cannot be picked; absent, all can (08-A). */
  targets?: MoveTarget[];
  busy?: boolean;
  /** The API's refusal, as written. */
  error?: string | null;
  lead?: string;
  /**
   * The account the company is on, shut because its card has expired (`expiredOwnAccount`):
   * offered a new card in place, "Add a card to …" (owner, 2026-12-03). Needs `onCardAdded`.
   */
  renewable?: BillingAccount | null;
  onConfirm: (accountId: string) => void;
  /** An account was opened here, and the payer said Done. */
  onOpened: (opened: OpenedAccount) => void;
  /** A card was saved on `renewable` and is now the card it charges; the accounts as they stand. */
  onCardAdded?: (accountId: string, accounts: BillingAccounts) => void;
  onClose: () => void;
}) {
  const empty = data.accounts.length === 0;
  const [picked, setPicked] = useState<string | null>(currentId);
  const [adding, setAdding] = useState(empty);
  const [carding, setCarding] = useState(false);
  const [saving, setSaving] = useState(false);
  const sheet = useNewAccountSheet(onOpened);
  const rows = targets ?? data.accounts.map((account) => ({ account, block: null }));
  const pickable = rows.some((r) => r.account.id === picked && r.block === null);
  const renew = renewable && onCardAdded ? { account: renewable, onAdded: onCardAdded } : null;
  // One account per payer: asked "which account pays" (`targets`) with one account that can,
  // there is nothing to choose - Confirm is pressed for the payer, once, and the sheet stays
  // undrawn until an answer needs it (a refusal, said in `error`).
  const [silent, setSilent] = useState(
    () =>
      !MULTI_BILLING_ACCOUNTS &&
      targets !== undefined &&
      data.accounts.length === 1 &&
      pickable &&
      !error &&
      !renew,
  );
  if (silent && error) setSilent(false);
  const fired = useRef(false);
  useEffect(() => {
    // The ref keeps a development double-mount from confirming twice.
    if (!silent || fired.current || !picked) return;
    fired.current = true;
    onConfirm(picked);
    // Once, on mount: what was picked then is what is confirmed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const offerNew = MULTI_BILLING_ACCOUNTS || empty;

  if (silent) return null;

  if (carding && renew) {
    const title = addCardTo(renew.account.name);
    return (
      <SheetFrame
        size="form"
        label={title}
        title={title}
        sub={STRIPE_NOTE}
        busy={saving || busy}
        onClose={onClose}
        onDismiss={onClose}
      >
        <AddCardStage
          account={renew.account}
          fixture={fixture}
          onBusy={setSaving}
          onAdded={renew.onAdded}
          onBack={() => setCarding(false)}
        />
      </SheetFrame>
    );
  }

  if (adding || sheet.opened) {
    return (
      <SheetFrame {...newAccountFrame(sheet, onClose)}>
        {/* Cancel goes back to the list (01-D's arrow to 01-L) - or closes, with none to go to. */}
        <NewAccountStage
          sheet={sheet}
          fixture={fixture}
          onBack={empty ? onClose : () => setAdding(false)}
        />
      </SheetFrame>
    );
  }

  return (
    <SheetFrame
      size="list"
      label={BILLING_ACCOUNTS}
      title={BILLING_ACCOUNTS}
      sub={lead}
      busy={busy}
      onClose={onClose}
      onDismiss={onClose}
    >
      <AccountTargetList rows={rows} picked={picked} busy={busy} onPick={setPicked} />
      {renew && (
        <button
          type="button"
          onClick={() => setCarding(true)}
          disabled={busy}
          className={SHEET_ADD}
        >
          {addCardTo(renew.account.name)}
        </button>
      )}
      {offerNew && (
        <button type="button" onClick={() => setAdding(true)} disabled={busy} className={SHEET_ADD}>
          {NEW_BILLING_ACCOUNT}
        </button>
      )}
      {error && (
        <p role="alert" className={SHEET_ERROR}>
          {error}
        </p>
      )}
      <div className={SHEET_SINGLE}>
        <button
          type="button"
          onClick={() => picked && onConfirm(picked)}
          disabled={busy || !pickable}
          aria-busy={busy || undefined}
          className={`${SHEET_PRIMARY} min-w-[130px]`}
        >
          {busy ? CONFIRM_BUSY : "Confirm"}
        </button>
      </div>
    </SheetFrame>
  );
}

/**
 * "Add a card to <account>": the card form, the card going on THAT account, then made the card
 * it charges (`POST /billing/accounts/default-card` - confirming only puts it on the account's
 * shelf). Only then is `onAdded` told, with the accounts as they now stand, so the change the
 * sheet was asked for carries on there. A card saved but not made the account's is said here, in
 * the API's words; nothing carries on.
 */
function AddCardStage({
  account,
  fixture,
  onBusy,
  onAdded,
  onBack,
}: {
  account: BillingAccount;
  fixture?: string | null;
  onBusy: (busy: boolean) => void;
  onAdded: (accountId: string, accounts: BillingAccounts) => void;
  onBack: () => void;
}) {
  const setup = useSetupIntent({ fixture });
  const [error, setError] = useState<string | null>(null);
  const choice = useMemo(() => ({ billingGroupId: account.id }), [account.id]);
  const saved = useCallback(
    async (_confirmed: ConfirmedCard, paymentMethodId: string | null) => {
      setError(null);
      if (!paymentMethodId) {
        onBusy(false);
        setError(CARD_NOT_CHARGED);
        return;
      }
      onBusy(true);
      try {
        const accounts = await setAccountDefaultCard(account.id, paymentMethodId);
        onAdded(account.id, accounts);
      } catch (err) {
        setError(err instanceof ApiError ? err.message : CARD_NOT_CHARGED);
        onBusy(false);
      }
    },
    [account.id, onAdded, onBusy],
  );
  return (
    <>
      <CardCapturePanel
        look="sheet"
        setup={setup}
        account={choice}
        country={account.address?.country ?? null}
        onSaved={saved}
        onCancel={onBack}
        onBusy={onBusy}
        submitLabel={SAVE_CARD}
      />
      {error && (
        <p role="alert" className={SHEET_ERROR}>
          {error}
        </p>
      )}
    </>
  );
}

/** "Change billing account": one company to another of the payer's accounts, or a new one. */
export function MoveCompanyDialog({
  data,
  busy,
  error,
  fixture,
  onMove,
  onOpened,
  onClose,
}: {
  data: BillingAccounts;
  busy: boolean;
  /** The API's refusal, as written. */
  error: string | null;
  fixture?: string | null;
  onMove: (entityId: string, accountId: string) => void;
  /** An account was opened for the company picked (and it moved onto it, or was refused). */
  onOpened: (opened: OpenedAccount) => void;
  onClose: () => void;
}) {
  const [entityId, setEntityId] = useState<string | null>(null);
  const [step, setStep] = useState<"company" | "account" | "form">("company");
  const [accountId, setAccountId] = useState<string | null>(null);
  const sheet = useNewAccountSheet(onOpened);

  const companies = useMemo(() => movableCompanies(data), [data]);
  const company = companies.find((c) => c.entityId === entityId) ?? null;
  const targets = useMemo(() => (company ? moveTargets(data, company) : []), [data, company]);

  if ((step === "form" || sheet.opened) && company) {
    return (
      <SheetFrame {...newAccountFrame(sheet, onClose)}>
        <NewAccountStage
          sheet={sheet}
          fixture={fixture}
          move={company.entityId}
          onBack={() => setStep("account")}
        />
      </SheetFrame>
    );
  }

  if (step === "account" && company) {
    const title = `Move ${company.entityName} to`;
    return (
      <SheetFrame
        size="list"
        label={title}
        title={title}
        busy={busy}
        onClose={onClose}
        onDismiss={onClose}
      >
        <ul className={SHEET_LIST}>
          {targets.map(({ account, block }) => (
            <AccountRow
              key={account.id}
              name="move-to"
              account={account}
              checked={accountId === account.id}
              disabled={busy || block !== null}
              onSelect={setAccountId}
              flags={
                block ? (
                  <SheetFlag
                    text={MOVE_BLOCK_LABEL[block]}
                    tone={block === "current" ? "grey" : "red"}
                  />
                ) : null
              }
            />
          ))}
        </ul>
        {MULTI_BILLING_ACCOUNTS && (
          <button
            type="button"
            onClick={() => setStep("form")}
            disabled={busy}
            className={SHEET_ADD}
          >
            {NEW_BILLING_ACCOUNT}
          </button>
        )}
        {error && (
          <p role="alert" className={SHEET_ERROR}>
            {error}
          </p>
        )}
        <div className={SHEET_PAIR}>
          <button
            type="button"
            onClick={() => {
              setAccountId(null);
              setStep("company");
            }}
            disabled={busy}
            className={`${SHEET_GHOST} ${SHEET_PAIR_BACK}`}
          >
            Back
          </button>
          <button
            type="button"
            onClick={() => accountId && onMove(company.entityId, accountId)}
            disabled={busy || !accountId}
            aria-busy={busy || undefined}
            className={`${SHEET_PRIMARY} ${SHEET_PAIR_MAIN}`}
          >
            {busy ? MOVE_BUSY : "Confirm"}
          </button>
        </div>
      </SheetFrame>
    );
  }

  return (
    <SheetFrame
      size="list"
      label={MOVE_PICK_COMPANY}
      title={MOVE_PICK_COMPANY}
      sub={MOVE_PICK_COMPANY_LEAD}
      busy={busy}
      onClose={onClose}
      onDismiss={onClose}
    >
      {companies.length === 0 ? (
        <p className="text-[13.5px] text-text-secondary">{MOVE_NO_COMPANIES}</p>
      ) : (
        <ul className={SHEET_LIST}>
          {companies.map((row) => (
            <SheetRow
              key={row.entityId}
              name="move-company"
              value={row.entityId}
              checked={entityId === row.entityId}
              // Its debt, its retries and "Pay now" follow the account it is on: it stays.
              disabled={row.pastDue}
              onSelect={setEntityId}
              title={row.entityName}
              meta={`On ${row.accountName}`}
              flags={row.pastDue ? <SheetFlag text={PAYMENT_FAILED_CHIP} tone="red" /> : null}
            />
          ))}
        </ul>
      )}
      <div className={SHEET_PAIR}>
        <button type="button" onClick={onClose} className={`${SHEET_GHOST} ${SHEET_PAIR_BACK}`}>
          Cancel
        </button>
        <button
          type="button"
          onClick={() => setStep("account")}
          disabled={!company}
          className={`${SHEET_PRIMARY} ${SHEET_PAIR_MAIN}`}
        >
          Next
        </button>
      </div>
    </SheetFrame>
  );
}

/**
 * 08-B's "Open a billing account": the sheet straight on the form, as onboarding opens it for a
 * payer with no card - Cancel closes it, there is no list to go back to.
 */
export function NewAccountDialog({
  fixture,
  onOpened,
  onClose,
}: {
  fixture?: string | null;
  onOpened: (opened: OpenedAccount) => void;
  onClose: () => void;
}) {
  const sheet = useNewAccountSheet(onOpened);
  return (
    <SheetFrame {...newAccountFrame(sheet, onClose)}>
      <NewAccountStage sheet={sheet} fixture={fixture} onBack={onClose} />
    </SheetFrame>
  );
}
