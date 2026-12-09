// The side menu on every page (Figma 02 / 10-C), as the ≡ draws it WITHOUT a sidebar provider
// around it (a screen on its own): the person first - a link to the entity list here, the
// package's fallback when no profile sheet is in the slot (there is no /profile page) - then
// Select Entity and Manage subscriptions; the company's sections and Settings only INSIDE a
// company, never on the entity list; the cat above Settings and Logout. The sidebar's two
// views are Sidebar.test.tsx's.

import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";

import { AppHeader } from "@/components/ui/AppHeader";
import { NavMenu } from "@/components/ui/NavMenu";
import { billsHref } from "@/components/ui/sidebarHost";
import { getAuth, setAuth } from "@/lib/auth";
import { DISCARD_CHANGES, GO_BACK_UPPER, LEAVE_TITLE } from "@/components/ui/LeaveDialog";
import { useLeaveGuard } from "@minty/shared/leaveGuard";
import { env } from "@/lib/env";
import { pettyCashWebUrl } from "@/lib/mintyEntry";
import { _setViewerLoaderForTests } from "@/lib/viewer";

const TOKEN = "h.eyJ1c2VyX2lkIjoidTEifQ.s";

async function openMenu() {
  await userEvent.click(screen.getByRole("button", { name: "Open navigation menu" }));
  return within(screen.getByRole("navigation", { name: "Main navigation" }));
}

function at(path: string) {
  window.history.replaceState({}, "", path);
}

const ADMIN = { name: "Olive Vine", initials: "OV", can_view_subscriptions: true };

describe("NavMenu", () => {
  afterEach(() => _setViewerLoaderForTests(null));

  it("on the entity list: the person, Select Entity (here), Manage subscriptions - and no Settings", async () => {
    setAuth(TOKEN, "", "");
    at("/entities");
    _setViewerLoaderForTests(() => Promise.resolve(ADMIN));
    render(<NavMenu />);

    const menu = await openMenu();
    // no sidebar around it, so no sheet to open: the person is plain text (@minty/shared v0.12)
    await waitFor(() => expect(menu.getByText("OV")).toBeInTheDocument());
    expect(menu.queryByRole("link", { name: /My Profile/ })).toBeNull();
    expect(menu.getByRole("link", { name: "Select Entity" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(menu.getByRole("link", { name: "Manage subscriptions" })).toHaveAttribute(
      "href",
      "/subscription",
    );
    expect(menu.queryByRole("link", { name: "Settings" })).toBeNull();
    expect(menu.queryByRole("group", { name: "Petty Cash" })).toBeNull();
    expect(menu.queryByRole("group", { name: "Payment Request" })).toBeNull();
    expect(menu.getByRole("button", { name: "Logout" })).toBeInTheDocument();
  });

  // The user, 2026-12-09: Manage subscriptions is for every member, cashier and up, and
  // subscribers - accounts-api's `user.can_view_subscriptions`, which the host passes on.
  it("a member with no role who pays for nothing is not offered Manage subscriptions", async () => {
    setAuth(TOKEN, "", "");
    at("/entities");
    _setViewerLoaderForTests(() =>
      Promise.resolve({ name: "Bea Base", initials: "BB", can_view_subscriptions: false }),
    );
    render(<NavMenu />);
    const menu = await openMenu();
    await waitFor(() => expect(menu.getByText("BB")).toBeInTheDocument());
    expect(menu.getByRole("link", { name: "Select Entity" })).toBeInTheDocument();
    expect(menu.queryByRole("link", { name: "Manage subscriptions" })).toBeNull();
  });

  it("the list never offers a company's items, even with one left in the cookie", async () => {
    setAuth(TOKEN, "e1", "Olive Shop");
    at("/entities");
    render(<NavMenu />);
    const menu = await openMenu();
    expect(menu.queryByRole("link", { name: "Settings" })).toBeNull();
    expect(menu.queryByRole("group", { name: "Petty Cash" })).toBeNull();
  });

  it("inside a company: its sections, and Settings to its own settings page", async () => {
    setAuth(TOKEN, "e1", "Olive Shop");
    at("/subscription");
    _setViewerLoaderForTests(() => Promise.resolve(ADMIN));
    render(<NavMenu modules={{ pettyCash: true, billing: true }} />);

    const menu = await openMenu();
    await waitFor(() => expect(menu.getByText("OV")).toBeInTheDocument());
    const petty = within(menu.getByRole("group", { name: "Petty Cash" }));
    // Petty Cash is its own app since Step 5: Flask's hand-off mints its token for this company
    expect(petty.getByRole("link", { name: "Dashboard" })).toHaveAttribute(
      "href",
      pettyCashWebUrl("e1"),
    );
    expect(petty.getByRole("link", { name: "Reports" })).toHaveAttribute(
      "href",
      pettyCashWebUrl("e1", "/entity/e1/olive-shop/petty-cash/reports"),
    );
    // Bills names THIS company: the payments app's bare `/` opens whichever company ITS cookie
    // last held, which is another company's list after a visit there.
    const payments = within(menu.getByRole("group", { name: "Payment Request" }));
    expect(payments.getByRole("link", { name: "Bills" })).toHaveAttribute(
      "href",
      `${env.ACCOUNTS_API_URL}/entity/e1/enter?next=${encodeURIComponent("/entity/e1/payment-request")}`,
    );
    expect(menu.getByRole("link", { name: "Settings" })).toHaveAttribute(
      "href",
      "/entity/e1/olive-shop/settings/general",
    );
    expect(menu.getByRole("link", { name: "Manage subscriptions" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  // jsdom cannot serve a page on another host, so the host is handed in. Inside a branch preview
  // set Bills stays in the set: Minty's hand-over would leave for the payments app Flask knows.
  it("Bills: Minty's hand-over for this company, but the set's own payments app in a preview set", () => {
    setAuth(TOKEN, "e1", "Olive Shop");
    expect(billsHref("my.dailyminty.com")).toBe(
      `${env.ACCOUNTS_API_URL}/entity/e1/enter?next=${encodeURIComponent("/entity/e1/payment-request")}`,
    );
    // Host and scheme only: the configured URL here is localhost:3020, whose port siblingUrl keeps.
    const inSet = new URL(billsHref("pr-ui-update-my.dailyminty.com"));
    expect(inSet.protocol).toBe("https:");
    expect(inSet.hostname).toBe("pr-ui-update-payment-request.dailyminty.com");
    expect(inSet.pathname).toBe("/");
  });

  it("the cat sits above Settings and Logout", async () => {
    setAuth(TOKEN, "e1", "Olive Shop");
    at("/entity/e1/olive-shop/settings/modules");
    render(<NavMenu modules={{ pettyCash: true, billing: false }} />);

    const menu = await openMenu();
    const nav = screen.getByRole("navigation", { name: "Main navigation" });
    const cat = nav.querySelector('img[src*="sidepanel_cat"]');
    expect(cat).not.toBeNull();
    for (const below of [
      menu.getByRole("link", { name: "Settings" }),
      menu.getByRole("button", { name: "Logout" }),
    ]) {
      expect(cat!.compareDocumentPosition(below) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
  });

  it("opens with the keyboard inside it; Escape and the backdrop close it", async () => {
    setAuth(TOKEN, "", "");
    at("/entities");
    render(<NavMenu />);

    const menu = await openMenu();
    // the person is plain text here (no sheet to open), so focus lands on the first link
    await waitFor(() => expect(menu.getByRole("link", { name: "Select Entity" })).toHaveFocus());
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("navigation", { name: "Main navigation" })).toBeNull(); // hidden again
    expect(screen.getByRole("button", { name: "Open navigation menu" })).toHaveFocus();

    await openMenu();
    await userEvent.click(screen.getByRole("button", { name: "Close menu" }));
    expect(screen.queryByRole("navigation", { name: "Main navigation" })).toBeNull();
  });
});

describe("the header's avatar, without a sidebar around it", () => {
  afterEach(() => _setViewerLoaderForTests(null));

  // @minty/shared v0.60 (the user, 2026-12-09): no sheet, no /profile page - just the person
  it("is the person, not a link or a button (no sheet, no /profile page), with the name on hover", async () => {
    setAuth(TOKEN, "", "");
    at("/subscription");
    _setViewerLoaderForTests(() => Promise.resolve(ADMIN));
    render(
      <AppHeader
        title="Subscriptions"
        back={{ href: "/entities", label: "Entity List" }}
        companyName="Subscriptions"
      />,
    );

    const badge = await screen.findByRole("img", { name: "Olive Vine" });
    expect(badge).toHaveTextContent("OV");
    expect(badge).toHaveAttribute("title", "Olive Vine");
    expect(
      within(screen.getByRole("banner")).queryByRole("link", { name: "Select Entity" }),
    ).toBeNull();
  });

  // Logout is a BUTTON, so the leave guard's click rule never sees it - SideMenu asks through
  // `guardLeave` instead. It has to: `logOut` clears the token before it navigates, so a browser
  // prompt answered with "stay" would leave the person on the page already signed out.
  it("Logout asks while a page has unsaved changes, and Go Back leaves the person signed in", async () => {
    setAuth(TOKEN, "e1", "Olive Shop");
    at("/entity/e1/olive-shop/settings/integration");

    function Guarded() {
      const leave = useLeaveGuard(true, () => {});
      return (
        <>
          <NavMenu />
          {leave.open ? (
            <div data-leave-dialog="">
              <button type="button" onClick={leave.stay}>
                {GO_BACK_UPPER}
              </button>
              <button type="button" onClick={leave.discard}>
                {DISCARD_CHANGES}
              </button>
              <p>{LEAVE_TITLE}</p>
            </div>
          ) : null}
        </>
      );
    }
    render(<Guarded />);

    const menu = await openMenu();
    await userEvent.click(menu.getByRole("button", { name: "Logout" }));
    expect(screen.getByText(LEAVE_TITLE)).toBeInTheDocument();
    expect(getAuth()?.token).toBe(TOKEN); // still signed in

    await userEvent.click(screen.getByRole("button", { name: GO_BACK_UPPER }));
    expect(screen.queryByText(LEAVE_TITLE)).toBeNull();
    expect(getAuth()?.token).toBe(TOKEN);
  });
});
