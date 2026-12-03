// The "Give credits or a grant" form's rules and the AI allowances mode's words (owner,
// 2026-11-18; HKD since the user's 2026-12-02).

import { describe, expect, it } from "vitest";

import {
  grantBody,
  type AiCompany,
  type AiCompanyRow,
  type AiGrant,
} from "@/features/entities/api/aiAllowances";
import {
  addHkd,
  allowanceLine,
  blockedLabel,
  automaticGrants,
  canEnd,
  EMPTY_GRANT,
  endedLine,
  FIELD_MESSAGE,
  fieldProblems,
  GRANT_NAME,
  grantStatus,
  grantUse,
  rowAllowance,
  rowReads,
  submitProblems,
} from "@/features/entities/lib/aiGrant";

/** The NBSP between a code and its amount (the money rule). */
const NB = " ";

const row = (over: Partial<AiCompanyRow> = {}): AiCompanyRow => ({
  id: "e1",
  name: "Olive & Vine",
  percent_left: 75,
  blocked: false,
  why: null,
  hkd_used: null,
  hkd_given: null,
  tokens_used: 5000,
  tokens_given: 20000,
  has_grant: true,
  reads: 1,
  last_read_at: "2026-11-18T08:00:00Z",
  ...over,
});

const grant = (over: Partial<AiGrant> = {}): AiGrant => ({
  id: "g1",
  source: "manual",
  hkd_total: null,
  hkd_used: "0",
  tokens_total: 20000,
  tokens_used: 5000,
  reads_total: null,
  reads_used: 1,
  expires_at: null,
  open: true,
  granted_by: "boss@test.com",
  note: null,
  created_at: "2026-11-18T08:00:00Z",
  ...over,
});

const allowance = (over: Partial<AiCompany["allowance"]> = {}): AiCompany["allowance"] => ({
  percent_left: 74,
  blocked: false,
  resumes_at: null,
  reads_left: null,
  reads_limit: null,
  hkd_left: "14.750000",
  why: null,
  ...over,
});

/** The tokens/reads form. */
const TOKENS = { ...EMPTY_GRANT, kind: "grant" as const };

describe("the form's checks", () => {
  it("opens on credits, and lets every field be empty while typing", () => {
    expect(EMPTY_GRANT.kind).toBe("credits");
    expect(fieldProblems(EMPTY_GRANT)).toEqual({});
    expect(fieldProblems(TOKENS)).toEqual({});
    expect(fieldProblems({ ...TOKENS, tokens: "50,000", days: "90" })).toEqual({});
  });

  it("credits are HKD to the cent, from 0.01 to 100,000", () => {
    for (const ok of ["20", "0.01", "1,000.50", "100000"])
      expect(fieldProblems({ ...EMPTY_GRANT, hkd: ok })).toEqual({});
    for (const bad of ["0", "1.005", "100000.01", "twenty", "-5", "1e3"])
      expect(fieldProblems({ ...EMPTY_GRANT, hkd: bad })).toEqual({ hkd: FIELD_MESSAGE.hkd });
    expect(FIELD_MESSAGE.hkd).toBe(
      "Enter the credits in HKD from 0.01 to 100,000.00, to the cent.",
    );
  });

  it("checks only the fields of the kind chosen", () => {
    expect(fieldProblems({ ...EMPTY_GRANT, tokens: "lots" })).toEqual({});
    expect(fieldProblems({ ...TOKENS, hkd: "nonsense" })).toEqual({});
  });

  it("says at once when a number can't be used, naming the allowed range", () => {
    expect(fieldProblems({ ...TOKENS, tokens: "lots" })).toEqual({ tokens: FIELD_MESSAGE.tokens });
    expect(fieldProblems({ ...TOKENS, tokens: "0" })).toEqual({ tokens: FIELD_MESSAGE.tokens });
    expect(fieldProblems({ ...TOKENS, reads: "10.5" })).toEqual({ reads: FIELD_MESSAGE.reads });
    expect(fieldProblems({ ...TOKENS, days: "3651" })).toEqual({ days: FIELD_MESSAGE.days });
    expect(fieldProblems({ ...EMPTY_GRANT, note: "x".repeat(256) })).toEqual({
      note: FIELD_MESSAGE.note,
    });
    expect(FIELD_MESSAGE.tokens).toBe("Enter the tokens as a whole number from 1 to 10,000,000.");
  });

  it("only a submit says it gives nothing", () => {
    expect(submitProblems(EMPTY_GRANT)).toEqual({ hkd: FIELD_MESSAGE.noCredits });
    expect(submitProblems({ ...EMPTY_GRANT, hkd: "20" })).toEqual({});
    expect(submitProblems(TOKENS)).toEqual({ tokens: FIELD_MESSAGE.nothing });
    expect(submitProblems({ ...TOKENS, reads: "10" })).toEqual({});
  });

  it("sends only the kind chosen: credits never carry tokens, reads or an end date", () => {
    const typed = { ...EMPTY_GRANT, hkd: "20", tokens: "5", reads: "1", days: "9", note: "pilot" };
    expect(grantBody(typed)).toEqual({ hkd: "20", note: "pilot" });
    expect(grantBody({ ...typed, kind: "grant" })).toEqual({
      tokens: "5",
      reads: "1",
      days: "9",
      note: "pilot",
    });
  });
});

describe("the mode's words", () => {
  it("a company row: what is left, in HKD when it has HKD, and its reads", () => {
    expect(rowAllowance(row({ hkd_used: "5.250000", hkd_given: "20.00" }))).toBe(
      `75% left · HKD${NB}5.25 of HKD${NB}20.00 used`,
    );
    expect(rowAllowance(row())).toBe("75% left · 5,000 of 20,000 tokens used");
    expect(rowReads(row())).toBe("1 read · last 18 Nov 2026");
    expect(rowAllowance(row({ tokens_given: null, tokens_used: null, percent_left: 0 }))).toBe(
      "0% left",
    );
    expect(rowReads(row({ reads: 0, has_grant: false, last_read_at: null }))).toBe("No reads yet");
  });

  it("the dialog's first line: HKD left, or why it can't read", () => {
    expect(allowanceLine(allowance())).toBe(`HKD${NB}14.75 of its AI allowance left (74%).`);
    expect(allowanceLine(allowance({ hkd_left: null }))).toBe("74% of its AI allowance left.");
    expect(
      allowanceLine(
        allowance({ blocked: true, resumes_at: "2027-01-01T04:00:00Z", percent_left: 0 }),
      ),
    ).toBe("Used up until 1 Jan 2027, when its next allowance comes.");
    expect(allowanceLine(allowance({ blocked: true, percent_left: 0, why: "used_up" }))).toBe(
      "Used up: it can't read until it is given credits or a grant.",
    );
    // the user, 2026-12-03: a company with nothing coming from its subscription isn't "used up"
    expect(
      allowanceLine(allowance({ blocked: true, percent_left: 0, why: "no_subscription" })),
    ).toBe(
      "No subscription: its allowance comes back when it subscribes. Give it credits to let it read now.",
    );
    expect(blockedLabel("no_subscription")).toBe("No subscription");
    expect(blockedLabel("used_up")).toBe("Used up");
  });

  it("names each grant and says what a company gets by itself (the user, 2026-12-02)", () => {
    expect(GRANT_NAME).toEqual({
      cycle: "Subscription allowance",
      credit: "Credits",
      manual: "Grant",
      trial: "AI trial",
      default: "Default grant",
    });
    expect(automaticGrants({ cycle_hkd: "20.00" })).toBe(
      `It gets HKD${NB}20.00 with its subscription: for its module trial, then each billing period.`,
    );
    expect(automaticGrants({ cycle_hkd: null })).toBe(
      "It gets nothing automatically: give it credits or a grant to let it read.",
    );
  });

  it("a grant: its use and its pill", () => {
    expect(grantUse(grant({ reads_total: 10 }))).toBe(
      "5,000 of 20,000 tokens used · 1 of 10 reads used",
    );
    expect(grantUse(grant({ hkd_total: "20.00", hkd_used: "5.259999", tokens_total: null }))).toBe(
      `HKD${NB}5.25 of HKD${NB}20.00 used`,
    ); // extra decimals are cut, never rounded
    expect(grantStatus(grant())).toBe("Open");
    expect(grantStatus(grant({ open: false }))).toBe("Used up");
    expect(grantStatus(grant({ open: false, expires_at: "2026-01-01T00:00:00Z" }))).toBe("Ended");
  });

  it("adds HKD exactly, to a read's six places", () => {
    expect(addHkd(["0.1", "0.2"])).toBe("0.300000");
    expect(addHkd(["5.250000", "0.050015", "10.00"])).toBe("15.300015");
    expect(addHkd([])).toBe("0.000000");
  });
});

describe("ending a grant (owner, 2026-11-20)", () => {
  const now = new Date("2026-11-20T10:00:00Z");

  it("an open or used-up grant can be ended; an ended or expired one can't", () => {
    expect(canEnd(grant(), now)).toBe(true);
    expect(canEnd(grant({ open: false }), now)).toBe(true); // used up
    expect(canEnd(grant({ ended_at: "2026-11-20T09:00:00Z", ended_by: "x@y.z" }), now)).toBe(false);
    expect(canEnd(grant({ open: false, expires_at: "2026-11-19T00:00:00Z" }), now)).toBe(false);
  });

  it("says when and who", () => {
    expect(endedLine(grant({ ended_at: "2026-11-20T09:00:00Z", ended_by: "boss@test.com" }))).toBe(
      "Ended 20 Nov 2026 by boss@test.com",
    );
    expect(endedLine(grant())).toBeNull();
  });
});
