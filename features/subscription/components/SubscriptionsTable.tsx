"use client";

/**
 * The list itself (Figma 04-A): a section title with the count, the column heads with their
 * sort arrows, and one card per company - name, a cell per module, the expand chevron and the
 * ⋮ menu. Suspended companies (nothing running) sit in their own section below, greyed. The
 * open company (one at a time) renders as its Subscription Summary row (Figma 05·A) in place,
 * and the company whose change just landed as its result row (Figma 05·C).
 */

import { useEffect, useRef } from "react";

import { Icon } from "@/components/ui/Icon";

import type { ModuleCode } from "@/features/subscription/api/moduleSettings";
import type { PortalEntity } from "@/features/subscription/api/payerPortal";
import type {
  ListSort,
  MenuItem,
  SortColumn,
  SubscriptionRow,
} from "@/features/subscription/lib/portalRows";
import { pluralEntities } from "@/features/subscription/lib/portalRows";

import { ChangeResultRow } from "@/features/subscription/components/ChangeResultView";
import {
  LIST_ACTIONS,
  LIST_CELL,
  LIST_GRID,
  LIST_LG_COLUMNS,
  LIST_ROW,
} from "@/features/subscription/components/listGrid";
import { ModuleCellView } from "@/features/subscription/components/ModuleCellView";
import { RowMenu } from "@/features/subscription/components/RowMenu";
import {
  EntityNameLink,
  SubscriptionSummaryRow,
  fromControl,
  type SummaryRowHandlers,
} from "@/features/subscription/components/SubscriptionSummaryRow";
import type { ChangeResult } from "@/features/subscription/lib/changeResult";
import type { PendingChange, SummaryView } from "@/features/subscription/lib/subscriptionSummary";

export type RowHandlers = {
  /** The chevron: open this company's row in place, or close it if it is the open one. */
  onToggle: (entity: PortalEntity) => void;
  onStartTrial: (entity: PortalEntity, code: ModuleCode) => void;
  onSubscribe: (entity: PortalEntity, code: ModuleCode) => void;
  /** A paid module that has ended: Reactivate opens its row, that module ticked. */
  onReactivate: (entity: PortalEntity, code: ModuleCode) => void;
  /**
   * A company nobody pays for yet: confirm its billing, which makes the viewer its subscriber.
   * Asked from the OPEN row's Confirm Subscription Change slot (the user, 2026-10-08), never
   * from the closed row, and it carries the ticks because it asks in the same section-06 modal
   * a change does.
   */
  onActivate: (entity: PortalEntity, change: PendingChange) => void;
  onMenu: (entity: PortalEntity, item: MenuItem) => void;
  onTick: (entity: PortalEntity, code: ModuleCode) => void;
  onConfirmChange: (entity: PortalEntity, change: PendingChange) => void;
  onChangePaymentMethod: (entity: PortalEntity) => void;
  onRetrySummary: () => void;
  /** The result row's "Back to Manage Subscriptions". */
  onResultBack: () => void;
};

/** The company whose change just landed, and its result (row layout). */
export type ResultRow = { entityId: string; result: ChangeResult };

/** The open row: which company, and what its panel shows so far. */
export type OpenRow = {
  entityId: string;
  status: "loading" | "ready" | "error";
  /** The panel says "Calculating…" (05·B-C). */
  calculating?: boolean;
  view: SummaryView | null;
  error: string | null;
};

function SortHead({
  column,
  label,
  sort,
  onToggle,
  strong,
}: {
  column: SortColumn;
  label: string;
  sort: ListSort;
  onToggle: (column: SortColumn) => void;
  strong?: boolean;
}) {
  const active = sort?.column === column;
  const direction = active ? sort?.direction : null;
  return (
    <button
      type="button"
      onClick={() => onToggle(column)}
      aria-label={`Sort by ${label}`}
      aria-pressed={active}
      data-direction={direction ?? "none"}
      className={`flex items-center gap-1.5 ${
        strong
          ? "text-lg font-bold text-ink lg:text-[25px]"
          : "text-base text-text-secondary lg:text-lg"
      }`}
    >
      {label}
      <Icon
        name={direction === "asc" ? "chevron-up" : "chevron-down"}
        size={24}
        className={active ? "text-text-link" : "text-text-secondary"}
      />
    </button>
  );
}

function Row({ row, focused, on }: { row: SubscriptionRow; focused: boolean; on: RowHandlers }) {
  const ref = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (focused) ref.current?.scrollIntoView({ block: "center" });
  }, [focused]);

  const suspended = row.section === "suspended";
  return (
    // The whole card opens the company, not only the chevron - it reads as one thing. A
    // pointer affordance only: the chevron keeps the name and stays the focusable control, so
    // nothing is added to the tab order and "Open <Company>" still names exactly one element.
    <li
      ref={ref}
      data-entity={row.entity.entity_id}
      onClick={(e) => {
        if (!fromControl(e)) on.onToggle(row.entity);
      }}
      className={`${LIST_GRID} ${LIST_ROW} cursor-pointer shadow-[0px_2px_8px_0px_rgba(0,0,0,0.1)] ${
        suspended ? "bg-surface-sunk" : "bg-surface-card"
      } ${focused ? "ring-2 ring-border-focus" : ""}`}
    >
      {/* The closed row carries no Activate button (the user, 2026-10-08): activating is asked
          inside the OPEN row, where Confirm Subscription Change sits - see
          SubscriptionSummaryRow. */}
      <p className="min-w-0 text-xl font-bold text-text-primary sm:text-[25px]">
        <EntityNameLink entity={row.entity} />
      </p>
      {row.cells.map((cell) => (
        <ModuleCellView
          key={cell.code}
          cell={cell}
          entityName={row.entity.entity_name}
          className={LIST_CELL}
          onStartTrial={(code) => on.onStartTrial(row.entity, code)}
          onSubscribe={(code) => on.onSubscribe(row.entity, code)}
          onReactivate={(code) => on.onReactivate(row.entity, code)}
        />
      ))}
      <div className={`flex items-center gap-2 sm:gap-4 ${LIST_ACTIONS}`}>
        <button
          type="button"
          onClick={() => on.onToggle(row.entity)}
          aria-label={`Open ${row.entity.entity_name}`}
          aria-expanded={false}
          className="flex size-10 items-center justify-center rounded-md text-text-muted hover:bg-surface-sunk"
        >
          <Icon name="chevron-down" size={24} />
        </button>
        <RowMenu
          entityName={row.entity.entity_name}
          items={row.menu}
          onSelect={(item) => on.onMenu(row.entity, item)}
        />
      </div>
    </li>
  );
}

function Rows({
  rows,
  focusEntityId,
  open,
  result,
  on,
}: {
  rows: SubscriptionRow[];
  focusEntityId: string | null;
  open: OpenRow | null;
  result: ResultRow | null;
  on: RowHandlers;
}) {
  return (
    <>
      {rows.map((row) =>
        result && result.entityId === row.entity.entity_id ? (
          <ChangeResultRow
            key={row.entity.entity_id}
            entity={row.entity}
            result={result.result}
            menu={row.menu}
            onMenu={(item) => on.onMenu(row.entity, item)}
            onBack={on.onResultBack}
          />
        ) : open && open.entityId === row.entity.entity_id ? (
          <SubscriptionSummaryRow
            key={row.entity.entity_id}
            entity={row.entity}
            status={open.status}
            calculating={open.calculating}
            view={open.view}
            error={open.error}
            menu={row.menu}
            on={summaryHandlers(row.entity, on)}
          />
        ) : (
          <Row
            key={row.entity.entity_id}
            row={row}
            focused={row.entity.entity_id === focusEntityId}
            on={on}
          />
        ),
      )}
    </>
  );
}

function summaryHandlers(entity: PortalEntity, on: RowHandlers): SummaryRowHandlers {
  return {
    onClose: () => on.onToggle(entity),
    onStartTrial: (code) => on.onStartTrial(entity, code),
    onTick: (code) => on.onTick(entity, code),
    onConfirmChange: (change) => on.onConfirmChange(entity, change),
    onActivate: (change) => on.onActivate(entity, change),
    onMenu: (item) => on.onMenu(entity, item),
    onChangePaymentMethod: () => on.onChangePaymentMethod(entity),
    onRetry: on.onRetrySummary,
  };
}

export function SubscriptionsTable({
  active,
  suspended,
  sort,
  onToggleSort,
  focusEntityId,
  open,
  result = null,
  on,
}: {
  active: SubscriptionRow[];
  suspended: SubscriptionRow[];
  sort: ListSort;
  onToggleSort: (column: SortColumn) => void;
  focusEntityId: string | null;
  open: OpenRow | null;
  result?: ResultRow | null;
  on: RowHandlers;
}) {
  return (
    <div className="flex flex-col gap-10">
      <section aria-label="Active subscriptions" className="flex flex-col gap-4">
        <h2 className="px-3 text-xl font-bold text-ink sm:text-[25px]">
          Active Subscriptions ({pluralEntities(active.length)})
        </h2>
        {/* Below `lg` the rows have no columns to head: the sort buttons wrap on one line. */}
        <div
          className={`flex flex-wrap items-center gap-x-5 gap-y-1 px-4 sm:px-6 ${LIST_LG_COLUMNS}`}
          role="presentation"
        >
          <SortHead column="entity" label="Entity Name" sort={sort} onToggle={onToggleSort} />
          <SortHead
            column="PETTY_CASH"
            label="Petty Cash"
            sort={sort}
            onToggle={onToggleSort}
            strong
          />
          <SortHead
            column="PAYMENT_REQUEST"
            label="Payment Request"
            sort={sort}
            onToggle={onToggleSort}
            strong
          />
          <span aria-hidden className="hidden w-[88px] lg:block" />
        </div>
        <ul className="flex flex-col gap-[29px]">
          <Rows rows={active} focusEntityId={focusEntityId} open={open} result={result} on={on} />
        </ul>
      </section>
      {suspended.length > 0 && (
        <section aria-label="Suspended subscriptions" className="flex flex-col gap-4">
          <h2 className="px-3 text-xl font-bold text-[var(--ink-soft)] sm:text-[25px]">
            Suspended Subscriptions ({pluralEntities(suspended.length)})
          </h2>
          <ul className="flex flex-col gap-[29px]">
            <Rows
              rows={suspended}
              focusEntityId={focusEntityId}
              open={open}
              result={result}
              on={on}
            />
          </ul>
        </section>
      )}
    </div>
  );
}
