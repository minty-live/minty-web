"use client";

/**
 * The payer's side of a handover, drawn (Figma 07-A/B/C): the picker card - "SELECT NEW
 * SUBSCRIBER FOR THIS ENTITY", a row per member with the current payer tagged and a member below
 * admin marked "becomes admin on accepting", "Invite someone new" (sends the request with an
 * invitation - the owner, 2026-12-12), Cancel / Request transfer - beside Minty handing the papers to Lemon;
 * the pending state - the amber notice, the person with a Pending tag, Back / Withdraw request
 * - beside Minty with a clock; and "Transfer requested", Lemon stamping the papers. Everything
 * shown is the hook's (`useTransferSubscription`).
 */

import Image from "next/image";

import type { SubscriberCandidate } from "@/features/subscription/api/payerPortal";
import {
  INVITE_HEADING,
  INVITE_PLACEHOLDER,
  INVITE_TRANSFER_NOTE,
  NO_MEMBERS,
  PICK_HEADING,
  REQUEST_TRANSFER,
  REQUEST_WAITING,
  SEND_REQUEST,
  WITHDRAW_REQUEST,
  pendingSentence,
  roleNote,
} from "@/features/subscription/lib/transfer";
import { EMAIL_ASCII_HINT, useEmailInput } from "@minty/shared/emailInput";

/** "Send request to take over … paid up until <date> …", the company teal and the date bold. */
export function ResponsibilityNote({ note, entityName }: { note: string; entityName: string }) {
  const parts = note.split(entityName);
  const dated = /paid up until ([^.]+)\./.exec(note);
  const date = dated?.[1] ?? null;
  const tail = parts[1] ?? "";
  const [beforeDate, afterDate] = date ? tail.split(date) : [tail, ""];
  return (
    <p className="text-base leading-relaxed text-text-secondary">
      {parts[0]}
      <span className="text-text-link">{entityName}</span>
      {date ? (
        <>
          {beforeDate}
          <span className="text-text-primary">{date}</span>
          {afterDate}
        </>
      ) : (
        tail
      )}
    </p>
  );
}

function CandidateRow({
  person,
  selected,
  onSelect,
}: {
  person: SubscriberCandidate;
  selected: boolean;
  onSelect: () => void;
}) {
  const current = person.is_current;
  const role = roleNote(person);
  return (
    <label
      className={`flex cursor-pointer items-center gap-3 rounded-lg border px-4 py-3 ${
        selected
          ? "border-border-selected bg-state-selected"
          : "border-border-default bg-surface-card hover:bg-surface-sunk"
      } ${current ? "cursor-default" : ""}`}
    >
      <input
        type="radio"
        name="subscriber"
        value={person.id}
        checked={selected}
        disabled={current}
        onChange={onSelect}
        // The app's drawn radio (as AccountSheet and AiGrantDialog), never the browser's: a
        // native control tinted with accent-color is darkened by Chrome (the user, 2026-12-03).
        className="size-5 flex-none cursor-pointer appearance-none rounded-full border-2 border-border-default bg-surface-card transition-[border-color,border-width] duration-150 checked:border-[6px] checked:border-border-selected focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-focus disabled:cursor-default disabled:opacity-60"
      />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-semibold text-text-primary">
          {person.name || person.email}
        </span>
        <span className="block truncate text-[13px] text-text-secondary">
          {person.email || "No email on file"}
        </span>
        {role && <span className="block text-[13px] text-text-muted">{role}</span>}
      </span>
      {current && (
        <span className="shrink-0 rounded-md bg-status-neutral-bg px-2.5 py-1 text-xs font-semibold text-status-neutral-ink">
          Current
        </span>
      )}
    </label>
  );
}

export type PickerHandlers = {
  onSelect: (id: string) => void;
  onInviteChange: (value: string) => void;
  onSendInvite: () => void;
  onCancel: () => void;
  onRequest: () => void;
};

export function SubscriberPicker({
  candidates,
  selected,
  blockers,
  invite,
  inviting,
  inviteError,
  busy,
  canRequest,
  sendError,
  loading,
  on,
}: {
  candidates: SubscriberCandidate[];
  selected: string | null;
  blockers: string[];
  invite: string;
  inviting: boolean;
  inviteError: string | null;
  busy: boolean;
  canRequest: boolean;
  sendError: string | null;
  loading: boolean;
  on: PickerHandlers;
}) {
  const inviteEmail = useEmailInput(on.onInviteChange);
  return (
    <section
      aria-label="Select new subscriber"
      className="flex w-full max-w-[720px] flex-col gap-4 rounded-2xl border border-border-default bg-surface-card p-8"
    >
      <p className="text-[13px] font-semibold uppercase tracking-[0.06em] text-text-muted">
        {PICK_HEADING}
      </p>

      {blockers.length > 0 && (
        <div
          role="status"
          className="rounded-lg border border-status-warning-ink/30 bg-status-warning-bg px-4 py-3 text-sm text-status-warning-ink"
        >
          {blockers.map((reason) => (
            <p key={reason}>{reason}</p>
          ))}
        </div>
      )}

      <div className="flex flex-col gap-3">
        {loading ? (
          Array.from({ length: 3 }).map((_, i) => (
            <div
              key={i}
              className="h-[62px] animate-pulse rounded-lg border border-border-default bg-surface-sunk"
            />
          ))
        ) : candidates.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border-default px-5 py-8 text-center text-sm text-text-secondary">
            {NO_MEMBERS}
          </p>
        ) : (
          candidates.map((person) => (
            <CandidateRow
              key={person.id}
              person={person}
              selected={selected === person.id}
              onSelect={() => on.onSelect(person.id)}
            />
          ))
        )}
      </div>

      <hr className="border-border-subtle" />

      <div className="flex flex-col gap-2">
        <label htmlFor="inviteEmail" className="text-sm font-semibold text-text-secondary">
          {INVITE_HEADING}
        </label>
        <div className="flex items-center gap-2 rounded-lg border border-border-default bg-surface-card pr-2 focus-within:border-border-focus focus-within:ring-2 focus-within:ring-border-focus/20">
          <input
            id="inviteEmail"
            {...inviteEmail.props}
            value={invite}
            placeholder={INVITE_PLACEHOLDER}
            aria-describedby={inviteEmail.rejected ? "inviteEmail-hint" : undefined}
            className="min-w-0 flex-1 bg-transparent px-4 py-3 text-[15px] text-text-primary placeholder:text-text-muted focus:outline-none"
          />
          <button
            type="button"
            onClick={on.onSendInvite}
            disabled={inviting || busy || !invite.trim() || blockers.length > 0}
            aria-describedby="inviteEmail-note"
            className="inline-flex min-h-11 shrink-0 items-center rounded-lg px-3 text-[15px] font-semibold text-text-link hover:opacity-80 disabled:cursor-not-allowed disabled:text-text-disabled"
          >
            {inviting ? "Sending…" : SEND_REQUEST}
          </button>
        </div>
        <p id="inviteEmail-note" className="text-xs text-text-secondary">
          {INVITE_TRANSFER_NOTE}
        </p>
        {inviteEmail.rejected && (
          <p id="inviteEmail-hint" className="text-sm text-status-danger-ink" role="status">
            {EMAIL_ASCII_HINT}
          </p>
        )}
        {inviteError && (
          <p className="text-sm text-status-danger-ink" role="alert">
            {inviteError}
          </p>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
        <button
          type="button"
          onClick={on.onCancel}
          className="rounded-lg border border-border-default bg-surface-card px-6 py-2.5 text-[15px] font-semibold text-text-primary hover:bg-surface-sunk"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={on.onRequest}
          disabled={!canRequest}
          className="rounded-lg bg-action-primary px-6 py-2.5 text-[15px] font-semibold text-action-on-primary hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {busy ? "Sending…" : REQUEST_TRANSFER}
        </button>
      </div>
      {sendError && (
        <p className="text-right text-sm text-status-danger-ink" role="alert">
          {sendError}
        </p>
      )}
    </section>
  );
}

export function PendingRequestPanel({
  recipient,
  busy,
  sendError,
  onBack,
  onWithdraw,
}: {
  recipient: { name: string; email: string; since: Date | null };
  busy: boolean;
  sendError: string | null;
  onBack: () => void;
  onWithdraw: () => void;
}) {
  return (
    <section aria-label="Request pending" className="flex w-full max-w-[760px] flex-col gap-6">
      <div
        role="status"
        className="rounded-lg border border-status-warning-ink/30 bg-status-warning-bg px-5 py-4 text-[15px] text-status-warning-ink"
      >
        <p className="font-bold">{REQUEST_WAITING}</p>
        <p className="mt-1">{pendingSentence(recipient)}</p>
      </div>
      <div className="flex items-center justify-between gap-4 rounded-lg border border-border-default bg-surface-card px-8 py-5">
        <div className="min-w-0">
          {recipient.name ? (
            <>
              <p className="truncate text-[17px] font-semibold text-text-primary">
                {recipient.name}
              </p>
              <p className="truncate text-[15px] text-text-secondary">{recipient.email}</p>
            </>
          ) : (
            // Someone invited with the request has only their address: shown once, whole.
            <p className="break-all text-[17px] font-semibold text-text-primary">
              {recipient.email}
            </p>
          )}
        </div>
        <span className="shrink-0 rounded-md bg-status-neutral-bg px-5 py-2 text-sm font-semibold text-status-neutral-ink">
          Pending
        </span>
      </div>
      <div className="flex flex-wrap items-center justify-end gap-4">
        <button
          type="button"
          onClick={onBack}
          className="h-[52px] w-[150px] rounded-lg border border-border-default bg-surface-card text-[17px] font-semibold text-text-primary hover:bg-surface-sunk"
        >
          Back
        </button>
        <button
          type="button"
          onClick={onWithdraw}
          disabled={busy}
          className="h-[52px] w-[240px] rounded-lg border border-action-danger/30 bg-surface-card text-[17px] font-semibold text-status-danger-ink hover:bg-status-danger-bg disabled:opacity-60"
        >
          {busy ? "Withdrawing…" : WITHDRAW_REQUEST}
        </button>
      </div>
      {sendError && (
        <p className="text-right text-sm text-status-danger-ink" role="alert">
          {sendError}
        </p>
      )}
    </section>
  );
}

export function TransferRequested({
  email,
  note,
  entityName,
  onBack,
}: {
  email: string;
  note: string;
  entityName: string;
  onBack: () => void;
}) {
  return (
    <section
      aria-label="Transfer requested"
      className="grid grid-cols-1 items-center gap-8 md:grid-cols-[minmax(0,1fr)_auto] md:px-6"
    >
      <div className="flex flex-col gap-6">
        <h2 className="text-[28px] font-bold leading-tight text-text-primary sm:text-[36px]">
          Transfer requested
        </h2>
        <div className="flex max-w-[520px] flex-col gap-3">
          <p className="text-base leading-relaxed text-text-secondary">
            Request has been sent to <span className="text-text-link">{email}</span>.
          </p>
          <ResponsibilityNote
            note={note.replace(/^Send request to take over the subscription\. /, "")}
            entityName={entityName}
          />
        </div>
        <button
          type="button"
          onClick={onBack}
          className="h-[56px] w-[368px] max-w-full rounded-[24px] bg-action-primary text-lg font-semibold text-action-on-primary hover:opacity-90"
        >
          Back to Manage Subscriptions
        </button>
      </div>
      <Image
        src="/portal/lemon-approved.png"
        alt=""
        width={400}
        height={455}
        unoptimized
        className="justify-self-center"
      />
    </section>
  );
}
