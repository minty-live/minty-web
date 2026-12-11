// The paragraph under an open row: the renewal sentence's two shapes (2026-12-11).
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { RowFooter } from "@/features/subscription/components/RowFooter";

describe("RowFooter's renewal sentence", () => {
  it("names the first charge and then the subscriber's own billing day when they differ", () => {
    render(
      <RowFooter
        entityName="Acme"
        createdOn={null}
        firstChargeOn="10 Jan 2027"
        renewalOn="6 Feb 2027"
        trial
      />,
    );
    expect(
      screen.getByText(
        /Billing starts on 10 Jan 2027, then renews on 6 Feb 2027 and each month after\./,
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Your next subscription renewal date is/)).toBeNull();
  });

  it("keeps the one-date sentence when billing starts on the renewal day", () => {
    render(
      <RowFooter
        entityName="Acme"
        createdOn={null}
        firstChargeOn={null}
        renewalOn="10 Jan 2027"
        trial
      />,
    );
    expect(
      screen.getByText(/Your next subscription renewal date is 10 Jan 2027 and each month after\./),
    ).toBeInTheDocument();
  });
});
