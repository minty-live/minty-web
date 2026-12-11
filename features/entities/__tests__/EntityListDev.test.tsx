// "Select Entity" in development (APP_ENV=development, the user 2026-12-11): the Xero mark and the
// last-opened clock the owner took off on 2026-12-08 stay after the module badges. Production
// (EntityListScreen.test.tsx) draws neither.

import { render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SidebarProvider } from "@/components/ui/Sidebar";
import { ToastProvider } from "@/components/ui/Toast";
import { setAuth } from "@/lib/auth";
import { _resetHandoffForTests } from "@/lib/handoff";
import { _setViewerLoaderForTests } from "@/lib/viewer";

import { LIST } from "@/features/entities/__fixtures__/entities";
import { EntityListScreen } from "@/features/entities/routes/EntityListScreen";

vi.mock("@/lib/env", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/env")>()),
  IS_DEVELOPMENT: true,
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => "/entities",
}));

const fetchMock = vi.fn<typeof fetch>();

function card(name: RegExp) {
  return within(screen.getByText(name).closest("li") as HTMLElement);
}

describe("EntityListScreen in development", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
    _resetHandoffForTests(vi.fn());
    setAuth("h.eyJ1c2VyX2lkIjoidTEifQ.s", "", "");
    _setViewerLoaderForTests(() => Promise.resolve({ name: "Olive Vine", initials: "OV" }));
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify(LIST), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    _resetHandoffForTests();
    _setViewerLoaderForTests(null);
  });

  it("draws the Xero mark and the last-opened clock after the module badges", async () => {
    render(
      <ToastProvider>
        <SidebarProvider look="classic">
          <EntityListScreen />
        </SidebarProvider>
      </ToastProvider>,
    );
    await screen.findByRole("list", { name: "Your entities" });

    // connected: the mark names the organisation, on hover and to a reader
    const five = card(/Scenario 5/);
    const xero = five.getByRole("img", { name: "Xero: Digitalisation Ltd (HK)" });
    expect(xero.querySelector("img")?.getAttribute("src")).toBe("/settings/xero-mark.svg");
    expect(
      within(xero.parentElement as HTMLElement).getByText("Digitalisation Ltd (HK)"),
    ).toBeInTheDocument();
    expect(five.getByRole("img", { name: /^Last opened .+ by Olive Vine$/ })).toBeInTheDocument();
    // after both module badges
    const pr = five.getByRole("img", { name: "Payment Request module" });
    expect(pr.compareDocumentPosition(xero) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    // connected with no organisation name sent: "Connected to Xero"; disconnected: no mark
    expect(card(/Scenario 8/).getByRole("img", { name: "Connected to Xero" })).toBeInTheDocument();
    expect(card(/Scenario 10/).queryByRole("img", { name: /Xero/ })).toBeNull();

    // nobody opened it yet: the grey clock
    expect(card(/^Scenario$/).getByRole("img", { name: "Not opened yet" })).toBeInTheDocument();
  });
});
