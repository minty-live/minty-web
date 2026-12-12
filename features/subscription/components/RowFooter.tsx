/**
 * The paragraph under an open row - the same one on the summary row (Figma 05·A) and on a
 * result row (05·C, e.g. RV11): when the company was created, when it renews, and the standing
 * terms. The design draws it as ONE text node, identical in all 99 frames that carry it but for
 * the company's name.
 *
 * Its three parts are guarded SEPARATELY, and that is the point: the last two sentences are
 * terms, not status - they carry no date and belong under every company, whether anything bills
 * or not. Hanging them off the renewal date (as they were until 2026-09-23) made them vanish
 * for any company whose only module is a free trial, which is exactly RV11's company.
 *
 * The renewal sentence and the terms (the user, 2026-12-12, replacing 2026-11-10's separate trial
 * terms and 2026-12-11's two-date sentence): "Your subscription renews on the 6th of each month.
 * The trial period will be prorated accordingly. Minty subscriptions automatically renew monthly
 * until cancellation takes effect in accordance with our Terms and Conditions." The day is the
 * renewal date's; every company reads the same words, paid or on trial (the user, 2026-12-12),
 * the renewal sentence only left out when nothing will renew; the Terms and Conditions open in
 * the Legal centre on www, in a new tab, as the sign-up box's do.
 */

import { CONSENT_COPY } from "@/components/ui/legal/consent";
import { LEGAL_PATHS } from "@/lib/legal/paths";

export const TRIAL_PRORATED = "The trial period will be prorated accordingly.";

/** The terms sentence up to its link, which reads "Terms and Conditions". */
export const AUTO_RENEW =
  "Minty subscriptions automatically renew monthly until cancellation takes effect in accordance with our";

/** 1st, 2nd, 3rd, 4th ... 11th, 12th, 13th ... 21st, 22nd, 23rd ... 31st. */
export function ordinal(day: number): string {
  const tens = day % 100;
  if (tens >= 11 && tens <= 13) return `${day}th`;
  const suffix = { 1: "st", 2: "nd", 3: "rd" }[day % 10] ?? "th";
  return `${day}${suffix}`;
}

/**
 * "Your subscription renews on the 6th of each month." `renewalOn` is `shortDate`'s "6 Jan 2027",
 * so the day is its first number; anything else is a bug, and says so.
 */
export function renewalSentence(renewalOn: string | null): string {
  if (!renewalOn) return "";
  const day = /^(\d{1,2}) /.exec(renewalOn)?.[1];
  if (!day) throw new Error(`renewalSentence: not a "D Mon YYYY" date: ${renewalOn}`);
  return `Your subscription renews on the ${ordinal(Number(day))} of each month. `;
}

export function RowFooter({
  entityName,
  createdOn,
  renewalOn,
}: {
  entityName: string;
  createdOn: string | null;
  /** The first charge when it comes before the renewal day; the prorated trial covers it now. */
  firstChargeOn?: string | null;
  renewalOn: string | null;
}) {
  return (
    <div className="flex flex-col gap-3 text-[15px] text-quiet">
      {createdOn && (
        <p>
          Minty for <span className="text-text-link">{entityName}</span> was originally created{" "}
          {createdOn}.
        </p>
      )}
      <p>
        {renewalSentence(renewalOn)}
        {TRIAL_PRORATED} {AUTO_RENEW}{" "}
        <a
          href={LEGAL_PATHS.terms}
          target="_blank"
          rel="noopener noreferrer"
          className="text-text-link underline underline-offset-2 hover:no-underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-border-focus"
        >
          Terms and Conditions
          <span className="sr-only">{CONSENT_COPY.newTab}</span>
        </a>
        .
      </p>
    </div>
  );
}
