"use client";

/**
 * The billing page, drawn (Figma 08-B and its states) - ONE billing account's profile: the
 * "Next billing" block - the account's name, address and billing email with the way to change
 * them (08-C), and when it next bills, amber with "Due Immediately" when a payment on it has
 * failed (08-K); its cards, the one it charges pinned first with its chip, each with the
 * "Update card" menu (08-W/08-X) - red on the card to fix: expired, or the one charged when a
 * payment failed - "Show more (6)" for the rest (08-J), "No card saved" when there are none
 * (08-H) and the red line when the card being charged has expired (08-I); and its invoices,
 * each previewed from its Inv# (view-only), downloading as our own PDF and giving its billing
 * breakdown - company by company - as a CSV, 10 / 50 / 100 to a page; a declined one red,
 * "Failed 26 Jul" where it would have been paid, with *Retry payment* on the one a retry would
 * charge (08-K). Everything shown is the hook's (`useBillingPage`).
 */

import Image from "next/image";
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";

import type { AccountCompany } from "@/features/subscription/api/payerPortal";
import { CardBrandChip } from "@/features/subscription/components/CardBrand";
import { fromControl } from "@/features/subscription/components/SubscriptionSummaryRow";
import {
  CHOOSE_ACCOUNT,
  MULTI_BILLING_ACCOUNTS,
  NO_ACCOUNT_BODY,
  NO_ACCOUNT_TITLE,
  OPEN_BILLING_ACCOUNT,
} from "@/features/subscription/lib/billingAccounts";
import {
  BILLING_BREAKDOWN,
  DOWNLOAD_CSV,
  PREPARING_CSV,
} from "@/features/subscription/lib/breakdown";
import {
  ADD_A_PAYMENT_METHOD,
  ADD_CARD,
  ADD_PAYMENT_METHOD,
  AMOUNT,
  BILL_TO,
  CHANGE_BILLING_DETAILS,
  CHANGE_CARD,
  DUE_IMMEDIATELY,
  ENTITIES_ON_ACCOUNT,
  ESTIMATED,
  INVOICE_HISTORY,
  INVOICE_PAGE_SIZES,
  LOADING_INVOICES,
  NEXT_BILLING,
  NEXT_BILL_DATE,
  NO_CARD,
  NO_CARD_BODY,
  NO_ENTITIES_ON_ACCOUNT,
  NO_INVOICES,
  PAYMENT_FAILED,
  PAYMENT_METHOD,
  PAYMENT_METHODS,
  RETRY_PAYMENT,
  RETRYING,
  UPDATE_CARD,
  cardNeedsUpdate,
  invoiceRange,
  isInvoicePageSize,
  type CardMenuItem,
  type CardRow,
  type InvoiceLine,
  type InvoicePageSize,
  type NextBilling,
} from "@/features/subscription/lib/billing";
import { moduleRoutes } from "@/features/subscription/lib/paths";

const MENU_LABEL: Record<CardMenuItem, string> = {
  set_default: "Set as default",
  edit: "Edit",
  delete: "Delete",
};

const CHIP: Record<CardRow["chip"], string> = {
  default: "bg-status-info-bg text-status-info-ink",
  saved: "bg-status-neutral-bg text-status-neutral-ink",
  expired: "bg-status-danger-bg text-status-danger-ink",
};

const CHIP_LABEL: Record<CardRow["chip"], string> = {
  default: "Default",
  saved: "Saved",
  expired: "Expired",
};

/** An email that breaks after its "@" when it must, never mid-word ("…vinehk.co" / "m"). */
function BreakableEmail({ address }: { address: string }) {
  const at = address.indexOf("@");
  if (at <= 0) return <>{address}</>;
  return (
    <>
      {address.slice(0, at + 1)}
      <wbr />
      {address.slice(at + 1)}
    </>
  );
}

/**
 * The portal's cats are drawn from files with transparent canvas around the artwork - the clock
 * cat is a 477x400 PNG whose cat fills only its top-left 310x306 - and drawn whole they sit small
 * and off to one side of their box. This draws the ARTWORK at `width` and clips the rest, the way
 * the design's frame crops it: the file is used as it is, only positioned.
 */
const CATS = {
  clock: { src: "/portal/minty-clock.png", file: [477, 400], art: [5, 86, 319, 396] },
  thinking: { src: "/portal/minty-thinking.png", file: [235, 276], art: [35, 9, 217, 265] },
} as const;

function CatArt({
  cat,
  width,
  className = "",
}: {
  cat: keyof typeof CATS;
  width: number;
  className?: string;
}) {
  const { src, file, art } = CATS[cat];
  const [left, top, right, bottom] = art;
  const scale = width / (right - left);
  return (
    <div
      aria-hidden
      className={`relative overflow-hidden ${className}`}
      style={{ width, height: Math.round((bottom - top) * scale) }}
    >
      <Image
        src={src}
        alt=""
        width={file[0]}
        height={file[1]}
        unoptimized
        className="absolute max-w-none"
        style={{ width: file[0] * scale, left: -left * scale, top: -top * scale }}
      />
    </div>
  );
}

/**
 * 08-B's first block: who Minty bills - the account's name, its address (the charged card's)
 * and its billing email - and when it next will. "Change billing details" is 08-C.
 *
 * The top card of 08-B, so it opens the same billing-account picker 08-A's card does (`onPick`):
 * clicking anywhere on it that is not one of its own controls (`fromControl`), with a sr-only
 * keyboard button doing the same, out of sight until focused.
 */
export function NextBillingCard({
  next,
  onChangeDetails,
  onPick,
}: {
  next: NextBilling;
  onChangeDetails?: () => void;
  onPick: () => void;
}) {
  return (
    <section
      aria-label={NEXT_BILLING}
      data-state={next.failed ? "failed" : "ok"}
      onClick={(e) => {
        if (MULTI_BILLING_ACCOUNTS && !fromControl(e)) onPick();
      }}
      // THREE COLUMNS from a tablet up, as the design draws them: "Bill to", the date and the
      // amount, and Minty - the cat is a column of its own, not an ornament. The date and amount
      // stay beside "Bill to" however long the name, address or email (it was once a wrapping
      // row, and a long billing email pushed them under it). "Bill to" takes everything the
      // other two leave, with the gaps kept tight to give it room; what still does not fit
      // WRAPS rather than clipping - an email after its "@". Only a phone stacks them; the cat
      // waits for a desktop's width - beside a failed bill's full amount on a tablet it left
      // "Bill to" too narrow for a company name (2026-12-12).
      className={`grid ${MULTI_BILLING_ACCOUNTS ? "cursor-pointer" : ""} grid-cols-1 gap-x-6 gap-y-5 rounded-[20px] px-8 py-7 sm:grid-cols-[minmax(0,1fr)_auto] lg:grid-cols-[minmax(0,1fr)_auto_auto] ${
        next.failed ? "bg-status-danger-bg" : "bg-state-selected"
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3 sm:col-span-2">
        <h2 className="text-[17px] font-bold text-text-primary">{NEXT_BILLING}</h2>
        {/* What a click on the card does, for the keyboard - shown only while focused. One
            account per payer (`MULTI_BILLING_ACCOUNTS` off): there is nothing to choose. */}
        {MULTI_BILLING_ACCOUNTS && (
          <button
            type="button"
            onClick={onPick}
            aria-haspopup="dialog"
            className="sr-only shrink-0 rounded-md text-[13px] font-semibold text-text-link underline underline-offset-4 focus-visible:not-sr-only focus-visible:px-2 focus-visible:py-1"
          >
            {CHOOSE_ACCOUNT}
          </button>
        )}
      </div>
      <div className="min-w-0 [overflow-wrap:anywhere] sm:col-start-1 sm:row-start-2">
        <p className="text-[17px] font-bold text-text-primary">{BILL_TO}</p>
        <p className="mt-2 text-[17px] text-text-primary">{next.billTo || "—"}</p>
        {next.addressLines.length > 0 && (
          <address className="mt-3 text-[15px] not-italic leading-snug text-text-muted">
            {next.addressLines.map((line) => (
              <span key={line} className="block">
                {line}
              </span>
            ))}
          </address>
        )}
        {next.email && (
          <p className="mt-3 text-[15px] text-text-muted">
            <BreakableEmail address={next.email} />
          </p>
        )}
        {onChangeDetails && (
          <button
            type="button"
            onClick={onChangeDetails}
            className="mt-5 text-[15px] text-text-primary underline underline-offset-4 hover:text-text-link"
          >
            {CHANGE_BILLING_DETAILS}
          </button>
        )}
      </div>
      <div className="sm:col-start-2 sm:row-start-2">
        {/* The design's two rows: the labels in a column, their values right-aligned beside
            them, and the amount set large in the price teal with "(estimated)" under it -
            the API prices it with the renewal runner itself, but a trial that lapses or a
            module cancelled before the date changes the bill. A failed account (08-K) is due
            NOW: the date reads "Due Immediately" and the amount is what failed, nothing more
            (the user, 2026-12-12). A phone stacks each label over its value, so neither a
            long amount nor "Due Immediately" can run off the card. */}
        <dl className="grid grid-cols-1 sm:grid-cols-[auto_auto] sm:items-baseline sm:gap-x-6 sm:gap-y-6">
          <dt className="whitespace-nowrap text-[17px] font-bold text-text-primary">
            {NEXT_BILL_DATE}
          </dt>
          <dd
            className={`mt-1 text-[17px] sm:mt-0 sm:text-right ${next.failed ? "text-status-danger-ink" : "text-text-primary"}`}
          >
            {next.failed ? DUE_IMMEDIATELY : (next.date ?? "—")}
          </dd>
          <dt className="mt-5 whitespace-nowrap text-[17px] font-bold text-text-primary sm:mt-0">
            {AMOUNT}
          </dt>
          <dd className="mt-2 sm:mt-0 sm:text-right">
            <span className="block text-[28px] font-bold leading-none tabular-nums text-text-primary">
              {next.amount ?? "—"}
            </span>
            {next.estimated && (
              <span className="mt-1.5 block text-[13px] text-text-muted">{ESTIMATED}</span>
            )}
          </dd>
        </dl>
        {/* Which companies failed is the overview's line (08-A); here the block only
            says that the account owes something now. */}
        {next.failed && (
          <div className="mt-4 flex flex-col items-start gap-3">
            <span className="rounded-lg bg-status-danger-bg px-5 py-2 text-[15px] font-semibold text-status-danger-ink">
              {PAYMENT_FAILED}
            </span>
          </div>
        )}
      </div>
      {/* The third column, from a desktop up: the whole block's height, centred, against the
          right edge. */}
      <CatArt
        cat={next.failed ? "thinking" : "clock"}
        width={next.failed ? 124 : 172}
        className="hidden self-center justify-self-end lg:col-start-3 lg:row-span-2 lg:row-start-1 lg:block"
      />
    </section>
  );
}

/** 08-I: the card everything is charged to has already expired. */
export function ExpiredCardNotice({ text, onAdd }: { text: string; onAdd: () => void }) {
  return (
    <p
      role="alert"
      className="mx-auto flex w-fit items-center gap-3 rounded-lg border border-action-danger/30 bg-status-danger-bg px-6 py-3.5 text-[15px] text-text-primary"
    >
      <span aria-hidden className="text-lg text-status-danger-ink">
        ⚠
      </span>
      {text.replace(/\s*Update your payment method here\.$/, "")}{" "}
      <button
        type="button"
        onClick={onAdd}
        className="font-semibold text-status-danger-ink underline"
      >
        Update your payment method here.
      </button>
    </p>
  );
}

/** 08-W / 08-X: what "Update card" opens - the items this row actually has. */
function CardMenu({
  row,
  items,
  attention,
  onSelect,
}: {
  row: CardRow;
  items: CardMenuItem[];
  /** Red: the card the payer has to fix (`cardNeedsUpdate`) - expired, or charged and failing. */
  attention: boolean;
  onSelect: (item: CardMenuItem) => void;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    const onPress = (e: MouseEvent | TouchEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onPress);
    document.addEventListener("touchstart", onPress);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPress);
      document.removeEventListener("touchstart", onPress);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={root} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        aria-label={`${UPDATE_CARD} · ${row.title}`}
        data-attention={attention || undefined}
        className={`h-[38px] w-[112px] rounded-lg border bg-surface-card text-[13px] font-semibold hover:bg-surface-sunk ${
          attention
            ? "border-action-danger text-status-danger-ink"
            : "border-border-default text-text-primary"
        }`}
      >
        {UPDATE_CARD}
      </button>
      {open && (
        <div
          id={menuId}
          role="menu"
          className="absolute right-0 top-[44px] z-20 w-[164px] overflow-hidden rounded-xl border border-border-subtle bg-surface-raised py-2 shadow-[0px_8px_24px_0px_rgba(0,0,0,0.12)]"
        >
          {items.map((item) => (
            <button
              key={item}
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onSelect(item);
              }}
              className={`block w-full px-5 py-2.5 text-left text-[15px] hover:bg-surface-sunk ${
                item === "delete" ? "text-status-danger-ink" : "text-text-primary"
              }`}
            >
              {MENU_LABEL[item]}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function CardRowView({
  row,
  items,
  attention,
  onSelect,
}: {
  row: CardRow;
  items: CardMenuItem[];
  attention: boolean;
  onSelect: (item: CardMenuItem) => void;
}) {
  return (
    <li className="flex items-center gap-3 sm:gap-4" data-card={row.card.id} data-chip={row.chip}>
      <CardBrandChip card={row.card} />
      {/* The phone first: the name on its own line, then the expiry, the chip and the menu
          wrapping under it - the same facts as the desktop's one row, never fewer. */}
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-3 rounded-xl border border-border-subtle bg-surface-card px-4 py-4 shadow-[0px_2px_8px_0px_rgba(0,0,0,0.06)] sm:flex-nowrap sm:gap-6 sm:px-7">
        <div className="min-w-0 basis-full sm:basis-auto sm:flex-1">
          <p className="text-[13px] text-text-muted">Payment Method</p>
          <p className="text-[15px] font-bold text-text-primary [overflow-wrap:anywhere] sm:truncate">
            {row.title}
          </p>
        </div>
        <div className="sm:min-w-[110px]">
          <p className="text-[13px] text-text-muted">Expiry date</p>
          <p
            className={`text-[15px] font-bold ${
              row.chip === "expired" ? "text-status-danger-ink" : "text-text-primary"
            }`}
          >
            {row.expiry ?? "—"}
          </p>
        </div>
        <span
          data-chip-label
          className={`shrink-0 rounded-md px-4 py-1.5 text-[13px] font-semibold ${CHIP[row.chip]}`}
        >
          {CHIP_LABEL[row.chip]}
        </span>
        <CardMenu row={row} items={items} attention={attention} onSelect={onSelect} />
      </div>
    </li>
  );
}

/**
 * A payer with no billing account at all - nothing has ever been billed or put on a card. The
 * page has no account to be the profile of, so it offers to open one.
 */
export function NoAccountPanel({ onOpen }: { onOpen: () => void }) {
  return (
    <div
      role="status"
      className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border-default px-6 py-10 text-center"
    >
      <p className="text-[17px] font-bold text-text-primary">{NO_ACCOUNT_TITLE}</p>
      <p className="max-w-[520px] text-[15px] text-text-muted">{NO_ACCOUNT_BODY}</p>
      <button
        type="button"
        onClick={onOpen}
        className="mt-2 h-[44px] w-[220px] rounded-lg bg-action-primary text-[15px] font-semibold text-action-on-primary hover:opacity-90"
      >
        {OPEN_BILLING_ACCOUNT}
      </button>
    </div>
  );
}

/** 08-H: an account with no card on it. Trials keep running; nothing can be charged. */
export function NoCardPanel({
  onAdd,
  label = ADD_A_PAYMENT_METHOD,
}: {
  onAdd: () => void;
  label?: string;
}) {
  return (
    <div
      role="status"
      className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border-default px-6 py-10 text-center"
    >
      <p className="text-[17px] font-bold text-text-primary">{NO_CARD}</p>
      <p className="max-w-[520px] text-[15px] text-text-muted">{NO_CARD_BODY}</p>
      <button
        type="button"
        onClick={onAdd}
        className="mt-2 h-[44px] w-[220px] rounded-lg bg-action-primary text-[15px] font-semibold text-action-on-primary hover:opacity-90"
      >
        {label}
      </button>
    </div>
  );
}

/**
 * 08-B's second block, ONE CARD PER SUBSCRIBER (owner, 2026-12-12; `MULTI_BILLING_ACCOUNTS`
 * off): the one card every entity the payer pays for is charged to, and one button - "Change
 * card" (it replaces the card; the old one is removed from Minty), or "Add card" with none. No
 * list, no "Default" / "Saved", no menu.
 */
export function OneCardPanel({
  row,
  busy,
  actionError,
  accountFailed = false,
  onChange,
}: {
  /** The account's charged card, or null with none. */
  row: CardRow | null;
  busy: boolean;
  actionError: string | null;
  /** This account's payment failed (08-K): the card is the one to change. */
  accountFailed?: boolean;
  onChange: () => void;
}) {
  const attention = row ? cardNeedsUpdate(row, accountFailed) : false;
  return (
    <section aria-label={PAYMENT_METHOD} aria-busy={busy} className="flex flex-col gap-4">
      <h2 className="text-[15px] font-bold text-text-primary">{PAYMENT_METHOD}</h2>
      {row === null ? (
        <NoCardPanel onAdd={onChange} label={ADD_CARD} />
      ) : (
        <div className="flex items-center gap-3 sm:gap-4" data-card={row.card.id}>
          <CardBrandChip card={row.card} />
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-3 rounded-xl border border-border-subtle bg-surface-card px-4 py-4 shadow-[0px_2px_8px_0px_rgba(0,0,0,0.06)] sm:flex-nowrap sm:gap-6 sm:px-7">
            <div className="min-w-0 basis-full sm:basis-auto sm:flex-1">
              <p className="text-[13px] text-text-muted">{PAYMENT_METHOD}</p>
              <p className="text-[15px] font-bold text-text-primary [overflow-wrap:anywhere] sm:truncate">
                {row.title}
              </p>
            </div>
            <div className="sm:min-w-[110px]">
              <p className="text-[13px] text-text-muted">Expiry date</p>
              <p
                className={`text-[15px] font-bold ${
                  row.chip === "expired" ? "text-status-danger-ink" : "text-text-primary"
                }`}
              >
                {row.expiry ?? "—"}
              </p>
            </div>
            <button
              type="button"
              onClick={onChange}
              data-attention={attention || undefined}
              className={`h-[38px] shrink-0 whitespace-nowrap rounded-lg border px-4 text-[13px] font-semibold ${
                attention
                  ? "border-action-danger text-status-danger-ink"
                  : "border-border-default text-text-primary"
              } bg-surface-card hover:bg-surface-sunk`}
            >
              {CHANGE_CARD}
            </button>
          </div>
        </div>
      )}
      {actionError && (
        <p role="alert" className="text-[13px] text-status-danger-ink">
          {actionError}
        </p>
      )}
    </section>
  );
}

/**
 * 08-B's second block: this account's cards. Also a top card of the page, so it opens the same
 * billing-account picker as `NextBillingCard` does (`onPick`) - anywhere on it that is not one
 * of its own controls (`fromControl`: "Add a payment method", a card's "Update card" menu).
 */
export function PaymentMethodsPanel({
  rows,
  shown,
  expanded,
  showMore,
  busy,
  actionError,
  menuFor,
  onMenu,
  onToggle,
  onAdd,
  onPick,
  accountFailed = false,
}: {
  rows: CardRow[];
  shown: CardRow[];
  expanded: boolean;
  showMore: string | null;
  busy: boolean;
  actionError: string | null;
  menuFor: (row: CardRow) => CardMenuItem[];
  onMenu: (row: CardRow, item: CardMenuItem) => void;
  onToggle: () => void;
  onAdd: () => void;
  onPick: () => void;
  /** This account's payment failed (08-K): the card it charges is the one to fix. */
  accountFailed?: boolean;
}) {
  return (
    <section
      aria-label={PAYMENT_METHODS}
      aria-busy={busy}
      onClick={(e) => {
        if (MULTI_BILLING_ACCOUNTS && !fromControl(e)) onPick();
      }}
      className={`flex ${MULTI_BILLING_ACCOUNTS ? "cursor-pointer" : ""} flex-col gap-4`}
    >
      <div className="flex items-center justify-between gap-4">
        <h2 className="text-[15px] font-bold text-text-primary">{PAYMENT_METHODS}</h2>
        {/* What a click on the card does, for the keyboard - shown only while focused. One
            account per payer (`MULTI_BILLING_ACCOUNTS` off): there is nothing to choose. */}
        {MULTI_BILLING_ACCOUNTS && (
          <button
            type="button"
            onClick={onPick}
            aria-haspopup="dialog"
            className="sr-only shrink-0 rounded-md text-[13px] font-semibold text-text-link underline underline-offset-4 focus-visible:not-sr-only focus-visible:px-2 focus-visible:py-1"
          >
            {CHOOSE_ACCOUNT}
          </button>
        )}
        {rows.length > 0 && (
          <button
            type="button"
            onClick={onAdd}
            className="h-[38px] shrink-0 whitespace-nowrap rounded-lg bg-action-primary px-5 text-[13px] font-semibold text-action-on-primary hover:opacity-90"
          >
            {ADD_PAYMENT_METHOD}
          </button>
        )}
      </div>

      {rows.length === 0 ? (
        <NoCardPanel onAdd={onAdd} />
      ) : (
        <>
          <ul className="flex flex-col gap-4">
            {shown.map((row) => (
              <CardRowView
                key={row.card.id}
                row={row}
                items={menuFor(row)}
                attention={cardNeedsUpdate(row, accountFailed)}
                onSelect={(item) => onMenu(row, item)}
              />
            ))}
          </ul>
          {showMore && (
            <button
              type="button"
              onClick={onToggle}
              className="self-end text-[15px] text-text-secondary hover:underline"
            >
              {expanded ? "Show less" : showMore}
            </button>
          )}
          {expanded && (
            <p className="text-[13px] text-text-muted">
              All {rows.length} saved cards. The default card is the one this account charges.
            </p>
          )}
        </>
      )}
      {actionError && (
        <p role="alert" className="text-[13px] text-status-danger-ink">
          {actionError}
        </p>
      )}
    </section>
  );
}

/**
 * The entities this billing account pays for, by name - each a link to its row in Manage
 * Subscriptions, one whose payment failed marked "Payment Failed", as the Next billing block
 * says it for the account.
 */
export function AccountEntitiesPanel({ entities }: { entities: AccountCompany[] }) {
  return (
    <section aria-label={ENTITIES_ON_ACCOUNT} className="flex flex-col gap-3">
      <h2 className="text-[15px] font-bold text-text-primary">{ENTITIES_ON_ACCOUNT}</h2>
      {entities.length === 0 ? (
        <p className="text-[15px] text-text-muted">{NO_ENTITIES_ON_ACCOUNT}</p>
      ) : (
        <ul className="flex flex-col">
          {entities.map((entity) => (
            <li
              key={entity.entity_id}
              className="flex min-h-11 flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-border-subtle py-1 text-[13px] text-text-primary"
            >
              {/* Opens the entity's row in Manage Subscriptions. */}
              <Link
                href={moduleRoutes(entity.entity_id).manage}
                data-entity-name
                className="inline-flex min-h-11 min-w-0 items-center break-words text-text-link underline-offset-4 hover:underline focus-visible:underline"
              >
                {entity.entity_name}
              </Link>
              {entity.past_due && (
                <span className="shrink-0 rounded-lg bg-status-danger-bg px-3 py-1 text-[13px] font-semibold text-status-danger-ink">
                  {PAYMENT_FAILED}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/**
 * 08-B's invoice history and its two downloads, one at a time whichever file: "Invoice PDF"
 * saves the invoice as our own document (Figma 09-A) - a button, since the file is fetched with
 * the bearer and saved, not linked - with "—" where it has none (never sent, or void); "Billing
 * Breakdown · Download csv" saves it company by company. A refusal is the API's sentence under
 * the table. The Inv# PREVIEWS that same PDF (`onPreview`, `InvoicePreviewDialog`) - to look at,
 * never a download - where there is one, and is plain text where there is not. A read that
 * failed says so here, with Try again (`loadError`, 2026-10-19) - it is never "nothing billed".
 */
export function InvoiceHistoryTable({
  invoices,
  loadError = null,
  onReload,
  amountHeader,
  paging,
  onPage,
  onPerPage,
  onPdf,
  pdfBusy,
  pdfError,
  onPreview,
  onBreakdown,
  breakdownBusy,
  breakdownError,
  onRetry,
  retrying,
  retryNotice,
}: {
  invoices: InvoiceLine[];
  /** The invoices could not be read: said here, with Try again - never "Nothing has been billed yet." */
  loadError?: string | null;
  onReload: () => void;
  amountHeader: string;
  paging: {
    page: number;
    pages: number;
    total: number;
    perPage: InvoicePageSize;
    loading: boolean;
  };
  onPage: (page: number) => void;
  onPerPage: (perPage: InvoicePageSize) => void;
  /** "Invoice PDF": the invoice as our own document. */
  onPdf: (invoiceId: string) => void;
  /** The invoice whose PDF is being prepared, while it is. */
  pdfBusy: string | null;
  pdfError: string | null;
  /** The Inv#: the invoice's PDF in a preview - to look at, never saved. */
  onPreview: (invoiceId: string) => void;
  /** "Download csv": one invoice, company by company. */
  onBreakdown: (invoiceId: string) => void;
  /** The invoice whose breakdown is being prepared, while it is. */
  breakdownBusy: string | null;
  breakdownError: string | null;
  /** *Retry payment* on a declined invoice's row: collect it now. */
  onRetry: (invoiceId: string) => void;
  /** The invoice being retried, while it is - one at a time. */
  retrying: string | null;
  /** What the last retry said, in the API's words. */
  retryNotice: { tone: "ok" | "error"; text: string } | null;
}) {
  const perPageId = useId();
  const downloading = pdfBusy !== null || breakdownBusy !== null;
  return (
    <section aria-label={INVOICE_HISTORY} className="flex flex-col gap-3">
      <h2 className="text-[15px] font-bold text-text-primary">{INVOICE_HISTORY}</h2>
      {invoices.length === 0 && paging.loading ? (
        <p role="status" className="text-[15px] text-text-muted">
          {LOADING_INVOICES}
        </p>
      ) : loadError ? (
        <div
          role="alert"
          className="flex flex-col items-start gap-3 text-[15px] text-status-danger-ink"
        >
          {loadError}
          <button
            type="button"
            onClick={onReload}
            className="h-[44px] rounded-lg border border-border-default bg-surface-card px-4 text-[15px] font-semibold text-text-link hover:bg-surface-sunk"
          >
            Try again
          </button>
        </div>
      ) : invoices.length === 0 ? (
        <p className="text-[15px] text-text-muted">{NO_INVOICES}</p>
      ) : (
        // ONE table, two shapes. On a phone each invoice is a card - its number and amount,
        // the paid date, then its PDF, its breakdown and (declined) Retry payment as 44px
        // buttons - since six columns do not fit and a sideways scroll hid Retry payment.
        // From `sm` it is the design's table. One markup, so the desktop is unchanged and
        // nothing is drawn twice.
        <table
          aria-busy={paging.loading || undefined}
          className={`block w-full border-collapse text-left sm:table ${paging.loading ? "opacity-60" : ""}`}
        >
          {/* The phone's cards name each value in the card instead. */}
          <thead className="hidden sm:table-header-group">
            <tr className="text-[13px] font-semibold text-text-primary">
              <th scope="col" className="pb-2">
                Inv#
              </th>
              <th scope="col" className="pb-2">
                {amountHeader}
              </th>
              <th scope="col" className="pb-2">
                Paid date
              </th>
              {/* The two downloads, centred over their icon and link as the design sets them. */}
              <th scope="col" className="pb-2 text-center">
                Invoice PDF
              </th>
              <th scope="col" className="pb-2 text-center">
                {BILLING_BREAKDOWN}
              </th>
              <th scope="col" className="pb-2">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody className="block text-[13px] text-text-primary sm:table-row-group">
            {invoices.map((inv) => (
              // A declined charge is red across the row (08-K); the two downloads keep their own
              // colours - they are actions, not what went wrong.
              <tr
                key={inv.id}
                data-failed={inv.failed || undefined}
                className={`flex flex-wrap items-center gap-x-3 gap-y-3 border-b border-border-subtle py-4 sm:table-row sm:py-0 ${inv.failed ? "text-status-danger-ink" : ""}`}
              >
                <td className="min-w-0 flex-1 text-[15px] font-semibold sm:py-3 sm:text-[13px] sm:font-normal">
                  {/* The Inv# opens the preview where there is a PDF to show. It keeps the row's
                      colour (a button inherits it), so a declined invoice's stays red. */}
                  {inv.hasPdf ? (
                    <button
                      type="button"
                      onClick={() => onPreview(inv.id)}
                      aria-haspopup="dialog"
                      aria-label={`Preview invoice ${inv.reference}`}
                      className="inline-flex min-h-11 cursor-pointer items-center underline-offset-2 hover:underline focus-visible:underline sm:min-h-0"
                    >
                      {inv.reference}
                    </button>
                  ) : (
                    inv.reference
                  )}
                </td>
                <td className="text-right text-[15px] font-semibold tabular-nums sm:py-3 sm:text-left sm:text-[13px] sm:font-normal">
                  {inv.amount}
                </td>
                <td className="basis-full sm:py-3">
                  <span className="mr-2 text-text-muted sm:hidden">Paid date</span>
                  {inv.paid ?? "—"}
                </td>
                {/* No PDF: the desktop's column says so with a dash; the phone's card simply has
                    no PDF button. */}
                <td
                  className={`${inv.hasPdf ? "" : "hidden"} sm:table-cell sm:py-3 sm:text-center`}
                >
                  {inv.hasPdf ? (
                    <button
                      type="button"
                      onClick={() => onPdf(inv.id)}
                      disabled={downloading}
                      aria-busy={pdfBusy === inv.id || undefined}
                      aria-label={`Invoice ${inv.reference} (PDF)`}
                      className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-lg border border-border-default px-3 text-text-primary hover:text-text-link disabled:cursor-not-allowed disabled:opacity-60 sm:h-auto sm:border-0 sm:px-0"
                    >
                      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
                        <path
                          d="M8 1.5v8m0 0 3-3m-3 3-3-3M2 11.5v1.5a1.5 1.5 0 0 0 1.5 1.5h9a1.5 1.5 0 0 0 1.5-1.5v-1.5"
                          stroke="currentColor"
                          strokeWidth="1.4"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                      <span className="sm:hidden">PDF</span>
                    </button>
                  ) : (
                    <span className="text-text-disabled">—</span>
                  )}
                </td>
                <td className="sm:py-3 sm:text-center">
                  <button
                    type="button"
                    onClick={() => onBreakdown(inv.id)}
                    disabled={downloading}
                    aria-busy={breakdownBusy === inv.id || undefined}
                    aria-label={`${DOWNLOAD_CSV}: the billing breakdown of invoice ${inv.reference}`}
                    className="inline-flex h-11 items-center rounded-lg border border-border-default px-3 text-[13px] text-text-link hover:underline hover:underline-offset-2 disabled:cursor-not-allowed disabled:opacity-60 sm:inline sm:h-auto sm:border-0 sm:px-0"
                  >
                    {breakdownBusy === inv.id ? PREPARING_CSV : DOWNLOAD_CSV}
                  </button>
                </td>
                <td
                  className={`${inv.retryable ? "basis-full" : "hidden"} sm:table-cell sm:py-2 sm:pl-3 sm:text-right`}
                >
                  {/* Only on the invoice a retry would charge: an abandoned bill stays red, with
                      no button that could only refuse. */}
                  {inv.retryable && (
                    <button
                      type="button"
                      onClick={() => onRetry(inv.id)}
                      disabled={retrying !== null}
                      aria-busy={retrying === inv.id || undefined}
                      aria-label={`${RETRY_PAYMENT}: invoice ${inv.reference}`}
                      className="h-11 w-full whitespace-nowrap rounded-lg bg-action-danger px-5 text-[13px] font-semibold text-action-on-danger hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60 sm:h-[32px] sm:w-auto"
                    >
                      {retrying === inv.id ? RETRYING : RETRY_PAYMENT}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {pdfError && (
        <p role="alert" className="text-[13px] text-status-danger-ink">
          {pdfError}
        </p>
      )}
      {breakdownError && (
        <p role="alert" className="text-[13px] text-status-danger-ink">
          {breakdownError}
        </p>
      )}
      {retryNotice && (
        <p
          role={retryNotice.tone === "ok" ? "status" : "alert"}
          className={`text-[13px] ${retryNotice.tone === "ok" ? "text-status-success-ink" : "text-status-danger-ink"}`}
        >
          {retryNotice.text}
        </p>
      )}
      {paging.total > 0 && (
        // The payer's pick of 10, 50 or 100 to a page, and the way through them.
        <nav
          aria-label="Invoice pages"
          className="flex w-full flex-wrap items-center justify-between gap-3 text-[13px] text-text-secondary"
        >
          <div className="flex items-center gap-2">
            <label htmlFor={perPageId}>Rows per page</label>
            <select
              id={perPageId}
              value={paging.perPage}
              onChange={(e) => {
                const size = Number(e.target.value);
                if (isInvoicePageSize(size)) onPerPage(size);
              }}
              className="h-8 rounded-md border border-border-default bg-surface-card px-2 text-[13px] text-text-primary"
            >
              {INVOICE_PAGE_SIZES.map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-2">
            <span aria-live="polite">
              {invoiceRange(paging.page, paging.perPage, paging.total)}
            </span>
            <button
              type="button"
              onClick={() => onPage(paging.page - 1)}
              disabled={paging.page <= 1}
              aria-label="Previous page"
              className="h-8 w-8 rounded-md border border-border-default bg-surface-card text-[15px] text-text-primary hover:bg-surface-sunk disabled:opacity-40"
            >
              ‹
            </button>
            <button
              type="button"
              onClick={() => onPage(paging.page + 1)}
              disabled={paging.page >= paging.pages}
              aria-label="Next page"
              className="h-8 w-8 rounded-md border border-border-default bg-surface-card text-[15px] text-text-primary hover:bg-surface-sunk disabled:opacity-40"
            >
              ›
            </button>
          </div>
        </nav>
      )}
    </section>
  );
}
