// Who to ask about a subscription the viewer does not hold (the user, 2026-12-09): "Please
// contact the subscriber, Name (email), to manage your subscription." - the email alone when the
// subscriber has no name on file.
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import {
  ManagedByNotice,
  UNASSIGNED,
  contactSubscriber,
} from "@/features/subscription/components/ManagedByNotice";
import { whole } from "@/features/subscription/__tests__/whole";

describe("ManagedByNotice", () => {
  it("names the subscriber and their email, the email a mail link", () => {
    render(<ManagedByNotice payer={{ name: "Priya Chan", email: "priya@example.com" }} />);
    expect(
      screen.getByText(
        whole(
          "Please contact the subscriber, Priya Chan (priya@example.com), to manage your subscription.",
        ),
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "priya@example.com" })).toHaveAttribute(
      "href",
      "mailto:priya@example.com",
    );
  });

  it("a subscriber with no name on file: the email alone", () => {
    render(<ManagedByNotice payer={{ name: "  ", email: "priya@example.com" }} />);
    expect(
      screen.getByText(
        whole("Please contact the subscriber, priya@example.com, to manage your subscription."),
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "priya@example.com" })).toBeInTheDocument();
    expect(contactSubscriber("", "priya@example.com")).toBe(
      "Please contact the subscriber, priya@example.com, to manage your subscription.",
    );
  });

  it("nobody assigned, or a subscriber who is no longer an admin: unchanged", () => {
    const { rerender } = render(<ManagedByNotice payer={null} subscriberSet={false} />);
    expect(screen.getByText(UNASSIGNED)).toBeInTheDocument();
    rerender(<ManagedByNotice payer={null} />);
    expect(screen.getByText("Only admins can change modules.")).toBeInTheDocument();
  });
});
