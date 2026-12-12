// The paragraph under an open row: the renewal day and the terms (the user, 2026-12-12).
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { RowFooter, ordinal, renewalSentence } from "@/features/subscription/components/RowFooter";
import { LEGAL_PATHS } from "@/lib/legal/paths";

const paragraph = () =>
  screen.getByText((_, el) => el?.tagName === "P" && /renew/.test(el.textContent ?? ""));

describe("RowFooter", () => {
  it("names the renewal day, the prorated trial and the terms, on trials only", () => {
    render(
      <RowFooter
        entityName="Acme"
        createdOn={null}
        firstChargeOn="10 Jan 2027"
        renewalOn="6 Feb 2027"
        trial
      />,
    );
    expect(paragraph()).toHaveTextContent(
      "Your subscription renews on the 6th of each month. The trial period will be prorated " +
        "accordingly. Minty subscriptions automatically renew monthly until cancellation takes " +
        "effect in accordance with our Terms and Conditions (opens in a new tab).",
    );
    const link = screen.getByRole("link", { name: /Terms and Conditions/ });
    expect(link).toHaveAttribute("href", LEGAL_PATHS.terms);
    expect(link).toHaveAttribute("target", "_blank");
  });

  it("a company that pays for a module reads no trial sentence", () => {
    render(<RowFooter entityName="Acme" createdOn={null} renewalOn="21 Jan 2027" trial={false} />);
    expect(paragraph()).toHaveTextContent(
      "Your subscription renews on the 21st of each month. Minty subscriptions automatically renew",
    );
    expect(paragraph()).not.toHaveTextContent(/trial/);
  });

  it("with no renewal date the terms still read", () => {
    render(<RowFooter entityName="Acme" createdOn={null} renewalOn={null} trial={false} />);
    expect(paragraph()).toHaveTextContent(/^Minty subscriptions automatically renew monthly/);
  });
});

describe("ordinal and renewalSentence", () => {
  it("writes every day of the month the English way", () => {
    expect([1, 2, 3, 4, 10, 11, 12, 13, 21, 22, 23, 30, 31].map(ordinal)).toEqual([
      "1st",
      "2nd",
      "3rd",
      "4th",
      "10th",
      "11th",
      "12th",
      "13th",
      "21st",
      "22nd",
      "23rd",
      "30th",
      "31st",
    ]);
  });

  it("refuses a date that is not shortDate's", () => {
    expect(renewalSentence(null)).toBe("");
    expect(() => renewalSentence("Jan 6 2027")).toThrow(/not a "D Mon YYYY" date/);
  });
});
