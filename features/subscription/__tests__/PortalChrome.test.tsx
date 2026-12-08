// The subscription pages' header names no company (the user, 2026-12-08): these pages cover
// every company the person pays for, so the one in the cookie would mislead. The back slot and
// the menu stay.

import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ usePathname: () => "/subscription/subscriptions" }));

import { SidebarProvider } from "@/components/ui/Sidebar";
import { PortalBack, PortalBackProvider } from "@/features/subscription/components/PortalBack";
import { PortalChrome } from "@/features/subscription/routes/PortalChrome";
import { setAuth } from "@/lib/auth";
import { _setViewerLoaderForTests } from "@/lib/viewer";

describe("PortalChrome", () => {
  beforeEach(() => {
    _setViewerLoaderForTests(() => Promise.resolve({ name: "Olive Vine", initials: "OV" }));
  });

  function renderChrome() {
    render(
      <SidebarProvider profile={null}>
        <PortalBackProvider>
          <PortalChrome />
          <PortalBack>
            <button type="button">Back</button>
          </PortalBack>
        </PortalBackProvider>
      </SidebarProvider>,
    );
    return screen.getByRole("banner");
  }

  it("names no company, even with one in the cookie", () => {
    setAuth("h.eyJ1c2VyX2lkIjoidTEifQ.s", "e1", "Belliskor Limited");
    const header = renderChrome();
    expect(within(header).queryByText("Belliskor Limited")).toBeNull();
    expect(within(header).queryByText("Subscriptions")).toBeNull();
    expect(within(header).getByRole("button", { name: "Back" })).toBeTruthy();
  });

  it("names nothing in place of a missing company either", () => {
    setAuth("h.eyJ1c2VyX2lkIjoidTEifQ.s", "", "");
    const header = renderChrome();
    expect(within(header).queryByText("Subscriptions")).toBeNull();
  });
});
