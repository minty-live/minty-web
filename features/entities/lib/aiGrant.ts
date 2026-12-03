/**
 * The "Give credits or a grant" form's rules and the AI allowances mode's words (owner,
 * 2026-11-18; HKD since the user's 2026-12-02). The same limits as minty-accounts-api's
 * `hub/ai_grants.py` (`check_grant`), which checks again: each field checks itself as it is typed;
 * "give nothing" is only said on a refused submit (it means "not finished yet"). Part 11 wording:
 * the issue, then what to do.
 */

import { formatMoney } from "@minty/shared/money";

import type {
  AiCompany,
  AiCompanyRow,
  AiGrant,
  GrantInput,
} from "@/features/entities/api/aiAllowances";

export const MIN_HKD = 0.01;
export const MAX_HKD = 100_000;
export const MAX_TOKENS = 10_000_000;
export const MAX_READS = 10_000;
export const MAX_DAYS = 3650;
export const MAX_NOTE = 255;

export type GrantField = Exclude<keyof GrantInput, "kind">;

export const FIELD_MESSAGE: Record<GrantField | "nothing" | "noCredits", string> = {
  nothing: "The grant gives nothing yet. Add tokens, reads or both to continue.",
  noCredits: "The credits are still empty. Add an amount in HKD to continue.",
  hkd: "Enter the credits in HKD from 0.01 to 100,000.00, to the cent.",
  tokens: `Enter the tokens as a whole number from 1 to ${MAX_TOKENS.toLocaleString("en-GB")}.`,
  reads: `Enter the reads as a whole number from 1 to ${MAX_READS.toLocaleString("en-GB")}.`,
  days: `Enter the days as a whole number from 1 to ${MAX_DAYS.toLocaleString("en-GB")}, or leave it empty for no end date.`,
  note: `Shorten the note to ${MAX_NOTE} characters or fewer.`,
};

/** Credits first: the HKD allowance's own top-up (the user, 2026-12-02). */
export const EMPTY_GRANT: GrantInput = {
  kind: "credits",
  hkd: "",
  tokens: "",
  reads: "",
  days: "",
  note: "",
};

export const KIND_LABEL = { credits: "Credits (HKD)", grant: "Tokens or reads" } as const;
export const KIND_HINT = {
  credits: "Credits don't end. They are used after the allowance that comes with its subscription.",
  grant: "It adds to what the company has left. A receipt takes about 3,500–6,000 tokens.",
} as const;
export const GIVE_LABEL = { credits: "Give credits", grant: "Give grant" } as const;

/** "HKD 1,234.50" - extra decimals are cut, never rounded (the money rule). */
export const hkd = (amount: string | null | undefined) => formatMoney(amount ?? null, "HKD");

/** Exact sum of HKD amounts as text, in millionths (a read's cost has six places). */
export function addHkd(amounts: string[]): string {
  const micro = amounts.reduce((total, text) => total + Math.round(Number(text) * 1_000_000), 0);
  const sign = micro < 0 ? "-" : "";
  const abs = Math.abs(micro);
  return `${sign}${Math.floor(abs / 1_000_000)}.${String(abs % 1_000_000).padStart(6, "0")}`;
}

/** An amount in HKD to the cent from 0.01 to 100,000; "" is fine here (the submit asks for it). */
function hkdOk(raw: string): boolean {
  const text = raw.replace(/,/g, "").trim();
  if (!text) return true;
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return false;
  const n = Number(text);
  return n >= MIN_HKD && n <= MAX_HKD;
}

/** A whole number in range; "" is fine (optional); anything else is a problem. */
function wholeOk(raw: string, max: number): boolean {
  const text = raw.replace(/,/g, "").trim();
  if (!text) return true;
  if (!/^\d+$/.test(text)) return false;
  const n = Number(text);
  return n >= 1 && n <= max;
}

/** Each field's own problem, as it is typed - only the fields of the kind chosen. */
export function fieldProblems(input: GrantInput): Partial<Record<GrantField, string>> {
  const out: Partial<Record<GrantField, string>> = {};
  if (input.kind === "credits") {
    if (!hkdOk(input.hkd)) out.hkd = FIELD_MESSAGE.hkd;
  } else {
    if (!wholeOk(input.tokens, MAX_TOKENS)) out.tokens = FIELD_MESSAGE.tokens;
    if (!wholeOk(input.reads, MAX_READS)) out.reads = FIELD_MESSAGE.reads;
    if (!wholeOk(input.days, MAX_DAYS)) out.days = FIELD_MESSAGE.days;
  }
  if (input.note.trim().length > MAX_NOTE) out.note = FIELD_MESSAGE.note;
  return out;
}

/** Everything a submit checks: the fields, then that it gives something. */
export function submitProblems(input: GrantInput): Partial<Record<GrantField, string>> {
  const out = fieldProblems(input);
  if (input.kind === "credits") {
    if (!out.hkd && !input.hkd.trim()) out.hkd = FIELD_MESSAGE.noCredits;
  } else if (!out.tokens && !out.reads && !input.tokens.trim() && !input.reads.trim()) {
    out.tokens = FIELD_MESSAGE.nothing;
  }
  return out;
}

/** "20,000" */
export const count = (n: number) => n.toLocaleString("en-GB");

/** "18 Nov 2026" */
export function day(iso: string | null): string {
  if (!iso) return "";
  const when = new Date(iso);
  if (Number.isNaN(when.getTime())) return "";
  return when.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

/** The row's line: "75% left · HKD 5.00 of HKD 20.00 used" (tokens when nothing is in HKD). */
export function rowAllowance(row: AiCompanyRow): string {
  const percent = row.percent_left ?? 0;
  const use =
    row.hkd_given !== null && row.hkd_used !== null
      ? ` · ${hkd(row.hkd_used)} of ${hkd(row.hkd_given)} used`
      : row.tokens_given !== null && row.tokens_used !== null
        ? ` · ${count(row.tokens_used)} of ${count(row.tokens_given)} tokens used`
        : "";
  return `${percent}% left${use}`;
}

/** A row's pill when it can't read: "No subscription" or "Used up" (the user, 2026-12-03). */
export function blockedLabel(why: AiCompanyRow["why"]): "No subscription" | "Used up" {
  return why === "no_subscription" ? "No subscription" : "Used up";
}

/** The dialog's first line: what is left, or why it can't read. */
export function allowanceLine(allowance: AiCompany["allowance"]): string {
  if (allowance.blocked && allowance.why === "no_subscription")
    return "No subscription: its allowance comes back when it subscribes. Give it credits to let it read now.";
  if (allowance.blocked)
    return allowance.resumes_at
      ? `Used up until ${day(allowance.resumes_at)}, when its next allowance comes.`
      : "Used up: it can't read until it is given credits or a grant.";
  const percent = allowance.percent_left ?? 0;
  return allowance.hkd_left !== null
    ? `${hkd(allowance.hkd_left)} of its AI allowance left (${percent}%).`
    : `${percent}% of its AI allowance left.`;
}

/** "1 read · last 18 Nov 2026", or "No reads yet". */
export function rowReads(row: AiCompanyRow): string {
  if (!row.reads) return "No reads yet";
  const plural = row.reads === 1 ? "read" : "reads";
  return `${count(row.reads)} ${plural}${row.last_read_at ? ` · last ${day(row.last_read_at)}` : ""}`;
}

/** A grant's size and use: "HKD 5.25 of HKD 20.00 used", "5,000 of 20,000 tokens used · 1 of 10 reads used". */
export function grantUse(grant: AiGrant): string {
  const parts: string[] = [];
  if (grant.hkd_total !== null)
    parts.push(`${hkd(grant.hkd_used)} of ${hkd(grant.hkd_total)} used`);
  if (grant.tokens_total !== null)
    parts.push(`${count(grant.tokens_used)} of ${count(grant.tokens_total)} tokens used`);
  if (grant.reads_total !== null)
    parts.push(`${count(grant.reads_used)} of ${count(grant.reads_total)} reads used`);
  return parts.join(" · ");
}

/** The grant's status pill: Open, Used up or Ended (expired, or ended by support). */
export function grantStatus(grant: AiGrant, now = new Date()): "Open" | "Used up" | "Ended" {
  if (grant.ended_at) return "Ended";
  if (grant.open) return "Open";
  if (grant.expires_at && new Date(grant.expires_at) <= now) return "Ended";
  return "Used up";
}

// ---- ending a grant (owner, 2026-11-20) ----------------------------------------------------------

export const END_GRANT = "End grant";
export const END_GRANT_LABEL = "End this grant";
export const END_TITLE = "End this grant?";
export const END_TEXT = "What is left of it can't be used anymore. This can't be undone.";
export const GRANT_ENDED = "Grant ended.";
/** Only open grants are listed (owner, 2026-11-20); none open: */
export const NO_OPEN_GRANTS = "No open grants. Give it credits or a grant to let it read.";

/** Still running (open or used up): not ended by support and not past its end date. */
export function canEnd(grant: AiGrant, now = new Date()): boolean {
  if (grant.ended_at) return false;
  return !(grant.expires_at && new Date(grant.expires_at) <= now);
}

/** "Ended 20 Nov 2026 by boss@test.com" - only for a grant support ended. */
export function endedLine(grant: AiGrant): string | null {
  if (!grant.ended_at) return null;
  return `Ended ${day(grant.ended_at)}${grant.ended_by ? ` by ${grant.ended_by}` : ""}`;
}

/** Used-up and ended grants wait behind a button that takes over the dialog (owner, 2026-11-20). */
export const showPastLabel = (n: number) => `Show past grants (${n})`;
export const PAST_GRANTS = "Past grants";
export const PAST_TEXT = "Grants used up or ended. They can't be used anymore.";
export const BACK = "Back";
/** Last reads: the newest three; the rest on their own view (owner, 2026-11-20). */
export const SHOW_MORE_READS = "Show more reads";
export const ALL_READS = "All reads";
export const LOAD_OLDER = "Load older reads";

/**
 * A grant's name on its card (the user, 2026-12-02: the HKD that comes with the subscription, for
 * its module trial or a billing period; credits and grants by support; the old AI trial and
 * default grant as they were).
 */
export const GRANT_NAME: Record<AiGrant["source"], string> = {
  cycle: "Subscription allowance",
  credit: "Credits",
  manual: "Grant",
  trial: "AI trial",
  default: "Default grant",
};

/** What a company gets by itself, under "None yet" (`cycle_hkd`). */
export function automaticGrants(company: Pick<AiCompany, "cycle_hkd">): string {
  if (company.cycle_hkd === null)
    return "It gets nothing automatically: give it credits or a grant to let it read.";
  return `It gets ${hkd(company.cycle_hkd)} with its subscription: for its module trial, then each billing period.`;
}
