/**
 * AI allowances for Minty support (owner, 2026-11-18): minty-accounts-api's `hub/ai_grants.py`,
 * drawn as the entity list's "AI allowances" mode (like "Archive companies"; owner, 2026-11-19).
 * Superusers only - anyone else is refused (403). Each company reads receipts
 * and invoices against its own AI grants (minty-db's `ai_grant`); here support sees what is left and
 * gives a company HKD credits or a grant of tokens or reads. The allowance is in HKD and comes with
 * the subscription (the user, 2026-12-02): HKD 20 for the module trial, then each billing period.
 * The models, that size and the extra caps stay on minty-petty-cash-api's `manage.py ai_policy`.
 *
 * HKD amounts come as exact decimal text ("20.00", "0.050015"); the page formats them.
 */

import { mintyFetch } from "@/lib/apiClient";

/**
 * Why a company can't read (the user, 2026-12-03): `used_up` - it had an allowance and used it;
 * `no_subscription` - nothing comes with its subscription now (still being set up, or its first module's trial ended
 * unpaid); null - it can read.
 */
export type AllowanceWhy = "used_up" | "no_subscription" | null;

export type AiCompanyRow = {
  id: string;
  name: string;
  /** How much of the company's open grants is left, 0-100. */
  percent_left: number | null;
  /** Nothing left (or an extra cap reached): its read buttons are disabled. */
  blocked: boolean;
  /** Why it can't read (the user, 2026-12-03); null when it can. */
  why: AllowanceWhy;
  /** HKD used / given over the HKD grants that still have room; null when none is in HKD. */
  hkd_used: string | null;
  hkd_given: string | null;
  /** Tokens used / given over the grants that still have room; null when none has a token cap. */
  tokens_used: number | null;
  tokens_given: number | null;
  /** False: never given anything - the figures count any grant due (its trial's or this period's HKD). */
  has_grant: boolean;
  /** Reads a model answered, all time. */
  reads: number;
  last_read_at: string | null;
};

export type AiCompanyList = {
  companies: AiCompanyRow[];
  page: number;
  page_size: number;
  total: number;
};

export type AiGrant = {
  id: string;
  /**
   * `cycle` = the HKD that comes with the subscription, for its module trial or one billing period
   * (the user, 2026-12-02); `credit` = HKD credits given by support; `manual` = tokens or reads
   * given by support; `trial` = the 30-day AI trial of 27 Nov - 2 Dec 2026; `default` = the
   * one-time grant before 27 Nov 2026.
   */
  source: "cycle" | "credit" | "manual" | "trial" | "default";
  /** HKD given and charged (reads' cost); null total = not an HKD grant. */
  hkd_total: string | null;
  hkd_used: string;
  tokens_total: number | null;
  tokens_used: number;
  reads_total: number | null;
  reads_used: number;
  expires_at: string | null;
  /** Still has room and has not expired. */
  open: boolean;
  granted_by: string | null;
  note: string | null;
  created_at: string;
  /** Ended early by Minty support (owner, 2026-11-20): when, and who. Absent from an older API. */
  ended_at?: string | null;
  ended_by?: string | null;
};

export type AiRead = {
  id: string;
  created_at: string;
  module: "petty_cash" | "payment_request";
  status: "pending" | "ok" | "failed";
  model: string | null;
  attempts: string | null;
  tokens: number;
  /** What the read cost, in HKD; null when unknown. */
  cost_hkd: string | null;
};

export type AiCompany = {
  company: { id: string; name: string };
  allowance: {
    percent_left: number | null;
    blocked: boolean;
    resumes_at: string | null;
    reads_left: number | null;
    reads_limit: number | null;
    /** HKD its open HKD grants still hold; null when none is in HKD. */
    hkd_left: string | null;
    why: AllowanceWhy;
  };
  /** The HKD its module trial and each billing period bring; null = none. */
  cycle_hkd: string | null;
  /** HKD per USD: a read's cost to the HKD it is charged. */
  hkd_per_usd: string;
  grants: AiGrant[];
  /** The 20 newest; `reads_more` when older ones are left ("Show more reads"). */
  reads: AiRead[];
  reads_more: boolean;
  /** After a grant is given. */
  message?: string;
};

/** What support gives: HKD credits (no end date), or tokens and/or reads (the user, 2026-12-02). */
export type GrantKind = "credits" | "grant";

export type GrantInput = {
  kind: GrantKind;
  hkd: string;
  tokens: string;
  reads: string;
  days: string;
  note: string;
};

/** The body for `input`'s kind only: credits never carry tokens, reads or an end date. */
export function grantBody(input: GrantInput): Record<string, string> {
  return input.kind === "credits"
    ? { hkd: input.hkd, note: input.note }
    : { tokens: input.tokens, reads: input.reads, days: input.days, note: input.note };
}

/** The allowance of exactly the companies the list shows (`?ids=`, at most 500). */
export function fetchAiCompanies(ids: string[], signal?: AbortSignal): Promise<AiCompanyList> {
  return mintyFetch<AiCompanyList>("/api/me/ai/companies", {
    query: { ids: ids.join(",") },
    signal,
  });
}

export function fetchAiCompany(id: string, signal?: AbortSignal): Promise<AiCompany> {
  return mintyFetch<AiCompany>(`/api/me/ai/companies/${encodeURIComponent(id)}`, { signal });
}

/** The next 20 reads older than `before` (a read of this company), and whether more are left. */
export function fetchAiReads(
  id: string,
  before: string,
  signal?: AbortSignal,
): Promise<{ reads: AiRead[]; more: boolean }> {
  return mintyFetch<{ reads: AiRead[]; more: boolean }>(
    `/api/me/ai/companies/${encodeURIComponent(id)}/reads`,
    { query: { before }, signal },
  );
}

/** End one of the company's grants now (owner, 2026-11-20); the API answers the company again. */
export function endAiGrant(id: string, grantId: string): Promise<AiCompany> {
  return mintyFetch<AiCompany>(
    `/api/me/ai/companies/${encodeURIComponent(id)}/grants/${encodeURIComponent(grantId)}/end`,
    { method: "POST" },
  );
}

/** Give the company credits or a grant; the API answers the company again, with `message`. */
export function giveAiGrant(id: string, input: GrantInput): Promise<AiCompany> {
  return mintyFetch<AiCompany>(`/api/me/ai/companies/${encodeURIComponent(id)}/grants`, {
    method: "POST",
    json: grantBody(input),
  });
}
