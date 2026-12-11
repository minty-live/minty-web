"use client";

/**
 * `/entity/<shortid>/<name>/settings/integration/match` - Match your accounts to Xero (Settings
 * Phase 2, 2026-11-11; Figma 353:999 frames 3, 3b, 4, 5 - the visual design; the rules are the
 * owner's, from Minty `docs/modernisation/xero_optional_database.md` §4, and the user's of
 * 2026-11-24).
 *
 * Where a company lands after signing in to Xero when its accounts need matching. Every account is a
 * row with a Xero account to pick (same code and type was picked for it; on a reconnect the ones
 * already linked come picked; every other row starts on Minty's closest match by name - the user,
 * 2026-11-25 - marked in orange for the person to check or change). Every account needs a Xero
 * account - used or not; several may share one (owner, 2026-12-09), but a Xero bank account takes one
 * account only - so the ones still to match come first. Each pick saves at once, so the page can be
 * left and finished later.
 * No contacts step (the user, 2026-12-11; "Step 2 of 2 · Contacts" ran from 2026-11-24): contacts keep
 * syncing, publishing finds or makes each one in Xero, and the three Petty Cash contacts are set in
 * Petty Cash Settings. The accounts page ends with Finish, which asks first (the user, 2026-12-11:
 * it can't be undone), then connects.
 */

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import { AppHeader } from "@/components/ui/AppHeader";
import { SETTINGS_OUTLINE, SETTINGS_PRIMARY } from "@/components/ui/settingsButtons";
import { RequiredMark } from "@/components/ui/RequiredMark";
import { SETTINGS_INPUT_OK } from "@/components/ui/settingsFields";
import { LoadState, SettingsDialog } from "@/components/ui/SettingsShell";
import { useToast } from "@/components/ui/Toast";
import { ApiError } from "@/lib/apiClient";

import {
  cancelChangeMatches,
  fetchMatchOne,
  fetchMatching,
  finishMatching,
  mapMatchOne,
  pickMatch,
  refreshMatching,
  type MatchOnePage,
  type MatchOption,
  type MatchRow,
  type MatchingPage,
  type PettyCashContact,
} from "@/features/company-settings/api/companySettings";
import { xeroConnectUrl } from "@/features/company-settings/components/XeroCard";
import {
  generalPath,
  integrationPath,
  pettyCashTabPath,
} from "@/features/company-settings/lib/paths";

export const MATCH_COPY = {
  title: "Match your accounts to Xero",
  lead: "Match each Minty account to a Xero account. Several can share one Xero account, but a bank account takes only one. We've filled each one in with its closest Xero account. Check them, and change any that's wrong.",
  matched: (n: number, total: number) => `${n} of ${total} matched`,
  toGo: (n: number) => `${n} to go`,
  blocking: (n: number) =>
    `${n} ${n === 1 ? "account still needs" : "accounts still need"} a Xero account before you can go on.`,
  allMatched: "Every account has its Xero account.",
  guessed: (n: number) =>
    `Minty filled in ${n} ${n === 1 ? "account" : "accounts"} by name. Check ${n === 1 ? "it" : "them"} before you finish.`,
  guessNote: "Filled in by Minty. Check it's right.",
  // the list's column headers (the user, 2026-12-11: Current account / New account)
  currentColumn: "Current account",
  newColumn: "New account",
  xero: "Xero account",
  choose: "Choose a Xero account",
  suggested: "Suggested",
  allAccounts: "All accounts",
  matchedRow: "Matched",
  heldBy: (name: string) => `matched to ${name}`,
  alsoHeldBy: (names: string) => `also matched to ${names}`,
  conflict: (code: string, name: string) =>
    `Xero's ${code} is ${name}, a different type - choose the account to use.`,
  nothingFits:
    "Nothing in Xero fits? Add the missing account in Xero, then Refresh from Xero pulls it in.",
  refresh: "Refresh from Xero",
  refreshing: "Refreshing…",
  back: "Back",
  finish: "Finish",
  finishBlocked: "Match every account marked * to finish.",
  // the user, 2026-12-11: the question before Finish, one wording for every case
  confirmTitle: "Finish matching?",
  confirmBody: "Are you sure you want to update account code?",
  confirmNote: "Update in account code cannot be undone.",
  // the user, 2026-12-11: no contacts step, so a Finish that leaves daily closing's contacts empty
  // says so - Petty Cash can't publish to Xero until they are set in Petty Cash Settings
  contactsMissingTitle: "Set your Petty Cash contacts",
  contactsMissingBody:
    "You're connected to Xero. Petty Cash needs these contacts before it can publish to Xero:",
  contactsMissingGo: "Go to Petty Cash Settings",
  contactsMissingLater: "Later",
  contactNames: {
    cash_sale: "Cash sale contact",
    director: "Director contact",
    discrepancy: "Discrepancy contact",
  } as Record<PettyCashContact, string>,
  // Phase 3 (2026-11-12): why the page is open
  changeTitle: "Change your matches",
  changeLead:
    "Pick a different Xero account for any account. Only what's published from now on uses the new matches.",
  newOrgTitle: "Match your accounts to your new Xero organisation",
  newOrgLead:
    "This entity now connects to a different Xero organisation. Tell us where each account should post there.",
  chartReplacedTitle: "Match your accounts to Xero's new chart",
  chartReplacedLead:
    "Xero's chart of accounts changed while this entity was disconnected. Match each account to one in the new chart. Records already in Xero stay as they are.",
  newAccountsTitle: "Match your accounts again",
  newAccountsLead:
    "Some accounts were added or changed while Xero was disconnected. The ones already matched are filled in, and we've filled in the closest Xero account for each new one. Anything you deleted or archived meanwhile is still in Xero, so it comes back. Archive it in Xero to keep it out.",
  // the user, 2026-11-27: a disconnected company is Minty-only; its changes are matched at reconnect
  changedOffline: "Changed while Xero was off. Once you finish, Xero's name and type are kept.",
  cancel: "Cancel",
  goBack: "Go back",
  finishing: "Connecting to Xero…",
  connected: "Connected to Xero.",
  nothing: "There's nothing to match with Xero for this entity.",
  backToIntegration: "Back to Integration",
  // Xero refused the organisation (403) or there's no Xero token (production, 2026-12-03)
  lostTitle: "Connect to Xero again",
  connectAgain: "Connect to Xero",
} as const;

function refusal(err: unknown): string {
  return err instanceof ApiError ? err.message : "I couldn't reach the server. Mind trying again?";
}

/** accounts-api's `code: "xero_reconnect"`: connecting again is the way on, not trying later. */
function needsReconnect(err: unknown): err is ApiError {
  return (
    err instanceof ApiError &&
    typeof err.body === "object" &&
    err.body !== null &&
    (err.body as { code?: unknown }).code === "xero_reconnect"
  );
}

/** The code, unless it only repeats the name (a Xero bank coded with its own name). */
function shownCode(code: string | null | undefined, name: string): string {
  return code && code.trim().toLowerCase() !== name.trim().toLowerCase() ? code : "";
}

function optionLabel(o: MatchOption): string {
  const code = shownCode(o.code, o.name);
  return code ? `${code} · ${o.name}` : o.name;
}

/** A guessed row's stand-in option (see `Row`). */
const GUESS = "__guess__";

function Row({
  row,
  options,
  busy,
  showGroup = false,
  onPick,
}: {
  row: MatchRow;
  options: MatchOption[];
  busy: boolean;
  /** In the "Not matched yet" section: the account's own group under its name. */
  showGroup?: boolean;
  onPick: (xeroAccountId: string | null) => void;
}) {
  const fitting = options.filter((o) => o.kind === row.kind);
  const suggestion =
    !row.pick && row.suggestion ? fitting.find((o) => o.id === row.suggestion) : undefined;
  const picked = row.pick?.xero_account_id ?? "";
  const needed = !row.pick;
  // Minty's guess by name: orange like an empty row until the person picks an account - the same
  // one included (the user, 2026-11-25). A native select fires no change for its current option, so
  // a guess sits on a hidden stand-in carrying its name, and choosing the real one is a change.
  const guess = Boolean(row.pick?.guess);
  const guessed = guess ? fitting.find((o) => o.id === picked) : undefined;
  // Xero's codes can be long (4000_01_01): the code runs with the name instead of a fixed column.
  const code = shownCode(row.code, row.name);
  const label = `${code ? `${code} ` : ""}${row.name}`;
  const note = row.conflict ? MATCH_COPY.conflict(row.conflict.code, row.conflict.name) : null;
  // Several accounts may share one Xero account (owner, 2026-12-09): one another account has is
  // named and may be picked too - except a bank account, which takes one account only.
  const option = (o: MatchOption) => {
    const held = o.held_by && o.id !== picked ? o.held_by : null;
    const locked = Boolean(held) && o.shareable === false;
    const note = held ? (locked ? MATCH_COPY.heldBy(held) : MATCH_COPY.alsoHeldBy(held)) : null;
    return (
      <option key={o.id} value={o.id} disabled={locked}>
        {note ? `${optionLabel(o)} - ${note}` : optionLabel(o)}
      </option>
    );
  };
  return (
    // Frame 3's row: the code, the name (a red *: every account needs a match), a tick once matched,
    // and the Xero account; one line each from a tablet up, the select under the name on a phone.
    <li className="flex min-w-0 flex-col gap-2 border-b border-set-line px-4 py-2.5 last:border-b-0 md:flex-row md:items-center md:gap-4">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <span data-account className="min-w-0 flex-1 break-words text-[14px] text-set-ink">
          {code ? (
            <>
              <span className="mr-1 text-[12.5px] tabular-nums text-set-mute">{code}</span>{" "}
            </>
          ) : null}
          {row.name}
          <RequiredMark />
          <span className="sr-only"> (required)</span>
          {showGroup && row.group ? (
            <span className="block text-[12.5px] text-set-mute">{row.group}</span>
          ) : null}
          {note ? <span className="block text-[12.5px] text-set-ink-2">{note}</span> : null}
          {row.changed_offline ? (
            <span className="block text-[12.5px] text-set-ink-2">{MATCH_COPY.changedOffline}</span>
          ) : null}
          {guess ? (
            <span className="block text-[12.5px] text-status-warning-ink">
              {MATCH_COPY.guessNote}
            </span>
          ) : null}
        </span>
        {row.pick && !guess ? (
          <span
            className="material-symbols-outlined shrink-0 text-set-ok-ink"
            aria-label={MATCH_COPY.matchedRow}
            role="img"
          >
            check
          </span>
        ) : null}
      </div>
      <label className="relative min-w-0 md:w-[42%] md:shrink-0">
        <span className="sr-only">
          {MATCH_COPY.xero} for {label}
        </span>
        <select
          value={guessed ? GUESS : picked}
          disabled={busy}
          aria-required
          aria-invalid={needed ? true : undefined}
          onChange={(e) => {
            if (e.target.value !== GUESS) onPick(e.target.value || null);
          }}
          className={`block min-h-11 w-full appearance-none rounded-[12px] border bg-surface-card py-2 pr-10 pl-3 text-[13.5px] text-set-ink transition-[border-color,box-shadow] focus:outline-none disabled:cursor-not-allowed disabled:bg-set-pill md:min-h-9 ${needed || guess ? "border-status-warning-ink focus:shadow-[0_0_0_3px_rgba(232,161,58,0.2)]" : SETTINGS_INPUT_OK} ${picked ? "" : "text-set-mute"}`}
        >
          <option value="">{MATCH_COPY.choose}</option>
          {guessed ? (
            <option value={GUESS} hidden disabled>
              {optionLabel(guessed)}
            </option>
          ) : null}
          {suggestion ? (
            <optgroup label={MATCH_COPY.suggested}>{option(suggestion)}</optgroup>
          ) : null}
          {suggestion ? (
            <optgroup label={MATCH_COPY.allAccounts}>
              {fitting.filter((o) => o.id !== suggestion.id).map(option)}
            </optgroup>
          ) : (
            fitting.map(option)
          )}
        </select>
        <span
          className="material-symbols-outlined pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-set-mute"
          aria-hidden
        >
          expand_more
        </span>
      </label>
    </li>
  );
}

/** The matching page, or - with `account` - one account mapped again (A3). */
export function MatchingScreen({
  company,
  account = null,
}: {
  company: { id: string; name: string };
  account?: string | null;
}) {
  return account ? (
    <OneAccount company={company} accountId={account} />
  ) : (
    <FullMatching company={company} />
  );
}

/** Where each row sits, as the page last opened or refreshed: a pick saves at once and the API
 * answers with the row in its group, but the row stays where the person is working. */
type Layout = { key: string; title: string; ids: string[] }[];

function layoutOf(page: MatchingPage): Layout {
  return page.groups.map((g) => ({
    key: g.key,
    title: g.title,
    ids: g.rows.map((r) => r.account_id),
  }));
}

function laidOut(page: MatchingPage, layout: Layout | null) {
  const byId = new Map(page.groups.flatMap((g) => g.rows).map((r) => [r.account_id, r]));
  const placed = layout?.flatMap((g) => g.ids) ?? [];
  if (!layout || placed.length !== byId.size || placed.some((id) => !byId.has(id))) {
    return page.groups;
  }
  return layout.map((g) => ({
    key: g.key,
    title: g.title,
    rows: g.ids.map((id) => byId.get(id) as MatchRow),
  }));
}

function FullMatching({ company }: { company: { id: string; name: string } }) {
  const router = useRouter();
  const { showToast } = useToast();
  const [page, setPage] = useState<MatchingPage | null>(null);
  const [layout, setLayout] = useState<Layout | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  // after Finish: daily closing's contacts still empty (the user, 2026-12-11)
  const [contactsMissing, setContactsMissing] = useState<PettyCashContact[] | null>(null);
  // Xero's refusal that only connecting again mends: shown on the page with Connect to Xero
  const [lost, setLost] = useState("");
  const integration = integrationPath(company.id, company.name);

  const run = useCallback(
    async (
      what: string,
      call: () => Promise<MatchingPage>,
      relayout = false,
    ): Promise<MatchingPage | null> => {
      setBusy(what);
      try {
        const answer = await call();
        setPage(answer);
        setLost("");
        if (relayout) setLayout(layoutOf(answer));
        return answer;
      } catch (err) {
        if (needsReconnect(err)) setLost(err.message);
        else showToast(refusal(err), "error");
        return null;
      } finally {
        setBusy(null);
      }
    },
    [showToast],
  );

  useEffect(() => {
    const controller = new AbortController();
    fetchMatching(company.id, controller.signal).then(
      (answer) => {
        if (controller.signal.aborted) return;
        setError("");
        setPage(answer);
        setLayout(layoutOf(answer));
        // Opening the page reads Xero again (at most every 2 minutes), so an account made in Xero
        // meanwhile - a bank, say - is there to pick (production, 2026-11-23).
        if (answer.can_edit && answer.pending.accounts) {
          void run("refresh", () => refreshMatching(company.id, { throttle: true }), true);
        }
      },
      (err: unknown) => {
        if (!controller.signal.aborted) setError(refusal(err));
      },
    );
    return () => controller.abort();
  }, [company.id, attempt, run]);

  const afterFinish = (answer: MatchingPage | null) => {
    if (!answer) return;
    if (answer.error) showToast(answer.error, "error");
    if (answer.connected) {
      showToast(MATCH_COPY.connected, "success");
      if (answer.pettycash_contacts_missing?.length) {
        setContactsMissing(answer.pettycash_contacts_missing);
      } else {
        router.push(integration);
      }
    }
  };

  const contactsMissingDialog = contactsMissing ? (
    <SettingsDialog
      title={MATCH_COPY.contactsMissingTitle}
      onClose={() => router.push(integration)}
      actions={
        <>
          <button
            type="button"
            className={SETTINGS_OUTLINE}
            onClick={() => router.push(integration)}
          >
            {MATCH_COPY.contactsMissingLater}
          </button>
          <button
            type="button"
            className={SETTINGS_PRIMARY}
            onClick={() => router.push(pettyCashTabPath(company.id, company.name))}
          >
            {MATCH_COPY.contactsMissingGo}
          </button>
        </>
      }
    >
      <p>{MATCH_COPY.contactsMissingBody}</p>
      <ul className="list-disc pl-5">
        {contactsMissing.map((slot) => (
          <li key={slot}>{MATCH_COPY.contactNames[slot]}</li>
        ))}
      </ul>
    </SettingsDialog>
  ) : null;

  if (!page) {
    return (
      <Frame back={integration}>
        <LoadState
          status={error ? "error" : "loading"}
          error={error}
          onRetry={() => {
            setError("");
            setAttempt((n) => n + 1);
          }}
        />
      </Frame>
    );
  }

  if (!page.pending.accounts && !busy) {
    return (
      <Frame back={integration}>
        <p className="text-sm text-set-ink-2">{MATCH_COPY.nothing}</p>
        <a href={integration} className={SETTINGS_OUTLINE}>
          {MATCH_COPY.backToIntegration}
        </a>
        {contactsMissingDialog}
      </Frame>
    );
  }

  const reason = page.reason ?? null;
  const [heading, lead] =
    reason === "change"
      ? [MATCH_COPY.changeTitle, MATCH_COPY.changeLead]
      : reason === "new_org"
        ? [MATCH_COPY.newOrgTitle, MATCH_COPY.newOrgLead]
        : reason === "chart_replaced"
          ? [MATCH_COPY.chartReplacedTitle, MATCH_COPY.chartReplacedLead]
          : reason === "new_accounts"
            ? [MATCH_COPY.newAccountsTitle, MATCH_COPY.newAccountsLead]
            : [MATCH_COPY.title, MATCH_COPY.lead];
  const finishBlocked = page.blocking > 0;
  return (
    <Frame back={integration}>
      <div className="flex min-w-0 flex-col gap-1">
        <h2 className="text-[26px] font-bold text-set-ink">{heading}</h2>
        <p className="text-[14px] text-set-ink-2">{lead}</p>
      </div>

      {lost ? (
        <section
          role="alert"
          aria-labelledby="xero-lost-title"
          className="flex flex-col gap-3 rounded-[14px] border border-set-edge bg-surface-card p-5"
        >
          <h3 id="xero-lost-title" className="text-[15px] font-semibold text-set-ink">
            {MATCH_COPY.lostTitle}
          </h3>
          <p className="text-[14.5px] text-set-ink">{lost}</p>
          <div className="flex flex-wrap gap-3">
            <a href={xeroConnectUrl(company.id)} className={SETTINGS_PRIMARY}>
              {MATCH_COPY.connectAgain}
            </a>
          </div>
        </section>
      ) : null}

      <section
        aria-live="polite"
        className="flex flex-col gap-2 rounded-[14px] border border-border-selected bg-set-ok-bg p-4"
      >
        <p className="flex flex-wrap items-baseline gap-x-2">
          <span className="text-lg font-bold text-set-ink">
            {MATCH_COPY.matched(page.matched, page.total)}
          </span>
          {page.blocking > 0 ? (
            <span className="text-[13px] text-set-ink-2">{MATCH_COPY.toGo(page.blocking)}</span>
          ) : null}
        </p>
        <div
          className="h-1.5 overflow-hidden rounded-full bg-state-selected"
          role="progressbar"
          aria-label={MATCH_COPY.matched(page.matched, page.total)}
          aria-valuenow={page.total ? Math.round((page.matched / page.total) * 100) : 100}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div
            className="h-full rounded-full bg-set-tab"
            style={{
              width: `${page.total ? Math.round((page.matched / page.total) * 100) : 100}%`,
            }}
          />
        </div>
        <p className="text-[13px] text-set-ink-2">
          {page.blocking ? MATCH_COPY.blocking(page.blocking) : MATCH_COPY.allMatched}
        </p>
        {page.guessed ? (
          <p className="text-[13px] text-set-ink-2">{MATCH_COPY.guessed(page.guessed)}</p>
        ) : null}
      </section>

      <section className="min-w-0 overflow-hidden rounded-[14px] border border-set-edge bg-surface-card">
        <div className="hidden border-b border-set-line px-4 py-2.5 text-[12px] font-semibold uppercase tracking-wide text-set-mute md:flex">
          <span className="flex-1">{MATCH_COPY.currentColumn}</span>
          <span className="w-[44%]">{MATCH_COPY.newColumn}</span>
        </div>
        {laidOut(page, layout).map((group) => {
          const done = group.rows.filter((r) => r.pick).length;
          return (
            <div key={group.key} className="min-w-0">
              <h3 className="border-b border-set-line px-4 pt-4 pb-1.5 text-[12.5px] font-medium text-set-mute">
                {group.title} · {done} of {group.rows.length} matched
              </h3>
              <ul className="min-w-0">
                {group.rows.map((row) => (
                  <Row
                    key={row.account_id}
                    row={row}
                    options={page.options}
                    busy={busy !== null}
                    showGroup={group.key === "unmatched"}
                    onPick={(id) =>
                      void run("pick", () => pickMatch(company.id, row.account_id, id))
                    }
                  />
                ))}
              </ul>
            </div>
          );
        })}
      </section>

      <div className="flex flex-col gap-3">
        <p className="text-[13px] text-set-mute">{MATCH_COPY.nothingFits}</p>
        <div>
          <button
            type="button"
            className={SETTINGS_OUTLINE}
            disabled={busy !== null}
            onClick={() => void run("refresh", () => refreshMatching(company.id), true)}
          >
            {busy === "refresh" ? MATCH_COPY.refreshing : MATCH_COPY.refresh}
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-set-line pt-4">
        <a href={integration} className={SETTINGS_OUTLINE}>
          {MATCH_COPY.back}
        </a>
        <div className="flex flex-wrap items-center justify-end gap-3">
          {reason === "change" ? (
            <button
              type="button"
              className={SETTINGS_OUTLINE}
              disabled={busy !== null}
              onClick={() =>
                void run("cancel", () => cancelChangeMatches(company.id)).then((answer) => {
                  if (answer) router.push(integration);
                })
              }
            >
              {MATCH_COPY.cancel}
            </button>
          ) : null}
          {finishBlocked ? (
            <span id="finish-reason" className="text-[13px] text-set-ink-2">
              {MATCH_COPY.finishBlocked}
            </span>
          ) : null}
          <button
            type="button"
            className={SETTINGS_PRIMARY}
            disabled={busy !== null || finishBlocked}
            aria-describedby={finishBlocked ? "finish-reason" : undefined}
            onClick={() => setConfirming(true)}
          >
            {MATCH_COPY.finish}
          </button>
        </div>
      </div>

      {confirming ? (
        <SettingsDialog
          title={MATCH_COPY.confirmTitle}
          busy={busy !== null}
          onClose={() => setConfirming(false)}
          actions={
            <>
              <button
                type="button"
                className={SETTINGS_OUTLINE}
                disabled={busy !== null}
                onClick={() => setConfirming(false)}
              >
                {MATCH_COPY.goBack}
              </button>
              <button
                type="button"
                className={SETTINGS_PRIMARY}
                disabled={busy !== null}
                onClick={() => {
                  setConfirming(false);
                  void run("finish", () => finishMatching(company.id)).then(afterFinish);
                }}
              >
                {MATCH_COPY.finish}
              </button>
            </>
          }
        >
          <p>{MATCH_COPY.confirmBody}</p>
          <p>{MATCH_COPY.confirmNote}</p>
        </SettingsDialog>
      ) : null}

      {busy === "finish" ? (
        <div
          className="fixed inset-0 z-[210] flex items-center justify-center bg-overlay-scrim p-4"
          role="status"
        >
          <div className="flex flex-col items-center gap-3 rounded-[16px] bg-surface-raised px-8 py-6 text-[14.5px] font-medium text-set-ink">
            <span className="material-symbols-outlined animate-spin text-set-tab" aria-hidden>
              progress_activity
            </span>
            {MATCH_COPY.finishing}
          </div>
        </div>
      ) : null}
    </Frame>
  );
}

function Frame({ back, children }: { back: string; children: React.ReactNode }) {
  return (
    // One scroll: the document's (the header is sticky). The settings pages' own scroll box, copied
    // here at first, drew a second scroll bar beside the page's.
    <div className="flex min-h-dvh min-w-0 max-w-full flex-col bg-surface-page">
      {/* Back = Integration, always: "where the person came from" was Xero's sign-in landing here. */}
      <AppHeader title="Connect to Xero" back={{ href: back, label: "Back", direct: true }} />
      <main className="flex min-w-0 flex-1 flex-col pb-[env(safe-area-inset-bottom,0px)]">
        <div className="mx-auto flex w-full max-w-[928px] min-w-0 flex-col gap-5 px-4 pt-6 pb-14 sm:px-6 sm:pt-10">
          {children}
        </div>
      </main>
    </div>
  );
}

/**
 * One account mapped again (the owner's decisions doc A3, 2026-11-19): its Xero account was archived
 * or removed, so the person picks the one to use - the matching page's own row, the account's
 * kind only. Only that account's link changes: no records move. Several accounts may share one
 * Xero account (owner, 2026-12-09), but a Xero bank account another account has is refused (409),
 * and named. Accounts are never merged (the user, 2026-11-24).
 */
function OneAccount({
  company,
  accountId,
}: {
  company: { id: string; name: string };
  accountId: string;
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const [page, setPage] = useState<MatchOnePage | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [pick, setPick] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState("");
  const general = generalPath(company.id, company.name);

  useEffect(() => {
    const controller = new AbortController();
    fetchMatchOne(company.id, accountId, controller.signal).then(
      (answer) => {
        setError("");
        setPage(answer);
      },
      (err: unknown) => {
        if (!controller.signal.aborted) setError(refusal(err));
      },
    );
    return () => controller.abort();
  }, [company.id, accountId, attempt]);

  if (!page) {
    return (
      <Frame back={general}>
        <LoadState
          status={error ? "error" : "loading"}
          error={error}
          onRetry={() => {
            setError("");
            setAttempt((n) => n + 1);
          }}
        />
      </Frame>
    );
  }

  const save = async () => {
    if (!pick) return;
    setBusy(true);
    setRefused("");
    try {
      const answer = await mapMatchOne(company.id, accountId, pick);
      showToast(answer.message, "success");
      router.push(general);
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setRefused(refusal(err));
      } else {
        showToast(refusal(err), "error");
      }
    } finally {
      setBusy(false);
    }
  };

  const row = { ...page.row, pick: pick ? { xero_account_id: pick, auto: false } : null };
  return (
    <Frame back={general}>
      <header className="flex min-w-0 flex-col gap-2">
        <h1 className="text-[22px] font-semibold text-set-ink [overflow-wrap:anywhere]">
          Map {page.row.name} to a Xero account
        </h1>
        {page.message ? <p className="text-[14px] text-set-ink-2">{page.message}</p> : null}
      </header>
      <ul className="m-0 list-none rounded-[12px] border border-set-line p-0">
        <Row
          row={row}
          options={page.options}
          busy={busy}
          onPick={(id) => {
            setRefused("");
            setPick(id);
          }}
        />
      </ul>
      {refused ? (
        <p
          className="rounded-[12px] border border-set-line p-4 text-[14px] text-set-ink"
          role="alert"
        >
          {refused}
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          className={SETTINGS_PRIMARY}
          disabled={busy || !pick}
          onClick={() => void save()}
        >
          Save
        </button>
        {!pick ? (
          <span className="text-[12.5px] text-set-mute">Choose the Xero account to use.</span>
        ) : null}
      </div>
    </Frame>
  );
}
