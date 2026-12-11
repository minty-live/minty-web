// "Select Entity" as a person sees it: the grid of cards (Flask's cards, across the whole
// screen since 2026-09-29), search, the "+" (in the Minty cat's pop-up 2026-11-05 to 2026-11-11),
// the empty and failed states, what Flask flashed on
// the way here, and the header bar - the initials (My Profile) and the side menu.

import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ContactLauncher } from "@/components/ui/ContactLauncher";
import { SidebarProvider } from "@/components/ui/Sidebar";
import { ToastProvider } from "@/components/ui/Toast";
import { setAuth } from "@/lib/auth";
import { env } from "@/lib/env";
import { _resetHandoffForTests } from "@/lib/handoff";
import { _setViewerLoaderForTests } from "@/lib/viewer";

import {
  ARCHIVED_ROW,
  EMPTY,
  INVITED,
  LIST,
  SUPERUSER,
} from "@/features/entities/__fixtures__/entities";
import type { EntityListAnswer } from "@/features/entities/api/entities";
import { EntityListScreen } from "@/features/entities/routes/EntityListScreen";

const replace = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace, back: vi.fn() }),
  usePathname: () => "/entities",
}));

const TOKEN = "h.eyJ1c2VyX2lkIjoidTEifQ.s";
const fetchMock = vi.fn<typeof fetch>();
const navigate = vi.fn<(url: string) => void>();

function serve(answer: EntityListAnswer | { error: string }, status = 200) {
  fetchMock.mockResolvedValueOnce(
    new Response(JSON.stringify(answer), {
      status,
      headers: { "Content-Type": "application/json" },
    }),
  );
}

function show(flash: string | null = null) {
  render(
    <ToastProvider>
      <SidebarProvider look="classic">
        <EntityListScreen flash={flash} />
        <ContactLauncher />
      </SidebarProvider>
    </ToastProvider>,
  );
}

const list = () => within(screen.getByRole("list", { name: "Your entities" }));

describe("EntityListScreen", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
    _resetHandoffForTests(navigate);
    setAuth(TOKEN, "", "");
    window.history.replaceState({}, "", "/entities");
    replace.mockReset();
    // the cat is drawn only once the person is known; stubbed, so it reaches no network
    _setViewerLoaderForTests(() => Promise.resolve({ name: "Olive Vine", initials: "OV" }));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    _resetHandoffForTests();
    _setViewerLoaderForTests(null);
  });

  it("draws every company as Flask did, each card leading into it", async () => {
    serve(LIST);
    show();

    expect(screen.getByRole("heading", { level: 1, name: "Select Entity" })).toBeInTheDocument();
    const five = await screen.findByRole("link", { name: /Scenario 5 - Free trial \+ Active/ });
    expect(five.getAttribute("href")).toBe(
      `${env.ACCOUNTS_API_URL}/entity/e-scenario-5/enter` +
        `?next=${encodeURIComponent("/entity/e-scenario-5/modules")}`,
    );
    const card = within(five.closest("li") as HTMLElement);
    // the trial countdown in place of the Free Trial tag (owner, 2026-12-08), after the name, a
    // link of its own into Manage subscriptions with this company brought into view
    expect(card.queryByRole("img", { name: /^Free trial/ })).toBeNull();
    const countdown = card.getByRole("link", { name: "Trial ending in 7 days" });
    expect(countdown).toHaveAttribute("href", "/subscription/subscriptions?entity=e-scenario-5");
    expect(five).not.toContainElement(countdown);
    expect(
      card
        .getByText("Digitalisation - Scenario 5 - Free trial + Active")
        .compareDocumentPosition(countdown) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    // both modules on: both icons in their colours
    expect(card.getByRole("img", { name: "Petty Cash module" })).toBeInTheDocument();
    // the sidebar's Payment Request icon
    expect(
      card
        .getByRole("img", { name: "Payment Request module" })
        .querySelector("img")
        ?.getAttribute("src"),
    ).toBe("/menu/payment-request.svg");
    // both module discs are drawn by their wash roles, so they deepen in Dark (2026-12-04)
    expect(card.getByRole("img", { name: "Petty Cash module" })).toHaveClass(
      "bg-module-pettycash-wash",
    );
    expect(card.getByRole("img", { name: "Payment Request module" })).toHaveClass(
      "bg-module-payment-wash",
    );
    // no Xero mark and no last-opened clock outside development (owner, 2026-12-08; EntityListDev.test.tsx)
    expect(list().queryByRole("img", { name: /Xero|Last opened|Not opened yet/ })).toBeNull();

    // a module not activated: its icon still there, grey (owner, 2026-12-08)
    const ten = within(
      list()
        .getByRole("link", { name: /Scenario 10/ })
        .closest("li")!,
    );
    expect(ten.getByRole("img", { name: "Petty Cash module" })).not.toHaveAttribute("data-off");
    const bills = ten.getByRole("img", { name: "Payment Request module (not activated)" });
    expect(bills).toHaveAttribute("data-off");
    expect(bills.querySelector("img")?.getAttribute("src")).toBe("/menu/payment-request.svg");
    // a trial nobody here may manage: the countdown as text, the row still opens the company
    const six = within(
      list()
        .getByRole("link", { name: /Scenario 6/ })
        .closest("li")!,
    );
    expect(six.getByText("Trial ending tomorrow")).toBeInTheDocument();
    expect(six.queryByRole("link", { name: /Trial ending/ })).toBeNull();

    // setup in progress: the pill over the card
    expect(list().getByText("Setup in progress")).toBeInTheDocument();
    // one way into each company, plus the two countdowns that may be managed
    expect(list().getAllByRole("link", { name: /^(?!Trial)/ })).toHaveLength(LIST.entities.length);
    expect(list().getAllByRole("link", { name: /^Trial ending/ })).toHaveLength(2);

    // "Create entity" is a labelled button in the column, above the search (owner, 2026-12-08;
    // the floating "+" in the corner before); the cat does not offer it
    expect(screen.queryByRole("menuitem", { name: "Create entity" })).toBeNull();
    const create = within(screen.getByRole("main")).getByRole("link", { name: "Create entity" });
    expect(create).toHaveAttribute("href", `${env.ACCOUNTS_API_URL}/entity/create`);
    expect(create).toHaveTextContent(/^Create entity$/);
    expect(
      create.compareDocumentPosition(screen.getByRole("textbox", { name: "Search entity" })) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    // one read of the list; nothing else went to the network (the viewer is stubbed out)
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toBe(`${env.ACCOUNTS_API_URL}/api/me/entities`);
  });

  it("a company still being set up opens only for the person setting it up (owner, 2026-12-08)", async () => {
    serve(INVITED);
    show();

    await waitFor(() => expect(list().getByText("Setup in progress")).toBeInTheDocument());
    // the invitee sees the row - not a link, no way in, and why
    expect(list().queryByRole("link", { name: /^Scenario/ })).toBeNull();
    const row = list().getByText("Scenario", { exact: true }).closest("li") as HTMLElement;
    expect(within(row).queryByRole("link", { name: (name) => !name.includes("@") })).toBeNull();
    expect(
      within(row).getByText(
        (_, el) =>
          el?.tagName === "P" &&
          el.textContent ===
            "You can open it once its setup is finished. For updates, contact Rebecca Park, rebecca@park.test.",
      ),
    ).toBeInTheDocument();
    // the subscriber's email is a mailto link (the user, 2026-12-10) - the row's only link
    expect(within(row).getByRole("link", { name: "rebecca@park.test" })).toHaveAttribute(
      "href",
      "mailto:rebecca@park.test",
    );
    expect(row.querySelectorAll("a")).toHaveLength(1);
    expect(row.querySelector("[aria-disabled='true']")).not.toBeNull();
    // every other company still leads into it
    expect(list().getAllByRole("link", { name: /^(?!Trial)(?!.*@)/ })).toHaveLength(
      INVITED.entities.length - 1,
    );
  });

  it("sorts by Last viewed at first, re-sorts on a pick and remembers it in this browser (owner, 2026-12-08)", async () => {
    localStorage.removeItem("minty-entity-sort");
    serve(LIST);
    show();
    await screen.findByRole("list", { name: "Your entities" });
    const sort = screen.getByRole("combobox", { name: "Sort by" });
    const first = () => list().getAllByRole("link")[0];
    // on Create entity's row, above the search (owner, 2026-12-09)
    const search = screen.getByRole("textbox", { name: "Search entity" });
    expect(
      screen.getByRole("link", { name: "Create entity" }).compareDocumentPosition(sort) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(sort.compareDocumentPosition(search) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    expect(sort).toHaveDisplayValue("Last viewed");
    expect(first()).toHaveAccessibleName(/Scenario 5 - Free trial/);

    await userEvent.selectOptions(sort, "Z - A");
    expect(first()).toHaveAccessibleName(/^Scenario/);
    expect(localStorage.getItem("minty-entity-sort")).toBe("za");

    // kept while searching
    await userEvent.type(screen.getByRole("textbox", { name: "Search entity" }), "scenario 1");
    expect(list().getAllByRole("link")).toHaveLength(1);
    localStorage.removeItem("minty-entity-sort");
  });

  it("opens on the sort this browser remembered", async () => {
    localStorage.setItem("minty-entity-sort", "created");
    serve(LIST);
    show();
    await screen.findByRole("list", { name: "Your entities" });
    expect(screen.getByRole("combobox", { name: "Sort by" })).toHaveDisplayValue("Created date");
    expect(list().getAllByRole("link")[0]).toHaveAccessibleName(/^Scenario/);
    localStorage.removeItem("minty-entity-sort");
  });

  it("falls back to Last viewed when the remembered sort is not one of the four", async () => {
    localStorage.setItem("minty-entity-sort", "newest");
    serve(LIST);
    show();
    await screen.findByRole("list", { name: "Your entities" });
    expect(screen.getByRole("combobox", { name: "Sort by" })).toHaveDisplayValue("Last viewed");
    localStorage.removeItem("minty-entity-sort");
  });

  it("searches as the person types, and says so when nothing matches", async () => {
    serve(LIST);
    show();
    await screen.findByRole("list", { name: "Your entities" });

    await userEvent.type(screen.getByRole("textbox", { name: "Search entity" }), "both active");
    expect(list().getAllByRole("link")).toHaveLength(1);
    expect(list().getByRole("link", { name: /Scenario 8 - Both Active/ })).toBeInTheDocument();

    await userEvent.type(screen.getByRole("textbox", { name: "Search entity" }), " nope");
    expect(screen.getByText("No entities found.")).toBeInTheDocument();
  });

  it("with no company at all, the empty page and a way to create one - and no +", async () => {
    serve(EMPTY);
    show();

    expect(await screen.findByRole("heading", { name: "No Entity Found" })).toBeInTheDocument();
    // Xero is optional (2026-11-10): the empty page never sends a person to Xero first
    expect(
      screen.getByText("You don't have any entities yet. Create one to get started."),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Create Entity" })).toHaveAttribute(
      "href",
      `${env.ACCOUNTS_API_URL}/entity/create`,
    );
    expect(screen.queryByRole("link", { name: "Create entity" })).toBeNull();
    expect(screen.queryByRole("textbox", { name: "Search entity" })).toBeNull();
  });

  it("a list that did not load says so, and tries again", async () => {
    serve({ error: "Your entities didn't load. Mind trying again?" }, 500);
    show();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Your entities didn't load. Mind trying again?");
    serve(LIST);
    await userEvent.click(within(alert).getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("list", { name: "Your entities" })).toBeInTheDocument();
  });

  it("says what Flask flashed on the way here, once, and drops the spent hand-over", async () => {
    serve({
      ...LIST,
      notices: [
        { category: "error", message: "Hmm, I looked everywhere but couldn't find that one." },
      ],
    });
    show("signed-hand-over");

    expect(
      await screen.findByText("Hmm, I looked everywhere but couldn't find that one."),
    ).toBeInTheDocument();
    expect(String(fetchMock.mock.calls[0][0])).toBe(
      `${env.ACCOUNTS_API_URL}/api/me/entities?flash=signed-hand-over`,
    );
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/entities"));
    expect(
      screen.getAllByText("Hmm, I looked everywhere but couldn't find that one."),
    ).toHaveLength(1);
  });

  it("a refusal to act on (a Xero connect in another currency) is a modal, not a toast", async () => {
    const SENTENCE =
      "Acme Ltd uses USD in Xero, but Olive & Vine uses HKD in Minty, so it wasn't connected. Connect a Xero organisation that uses HKD.";
    serve({ ...LIST, notices: [{ category: "dialog", message: SENTENCE }] });
    show("signed-hand-over");

    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveAccessibleName("Xero wasn't connected");
    expect(within(dialog).getByText(SENTENCE)).toBeInTheDocument();
    expect(screen.getAllByText(SENTENCE)).toHaveLength(1); // no toast beside it

    await userEvent.click(within(dialog).getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("a token minted inside a company goes back for one that is not, before reading anything", async () => {
    setAuth(TOKEN, "e1", "Olive Shop");
    show();

    await waitFor(() => expect(navigate).toHaveBeenCalledTimes(1));
    const target = new URL(navigate.mock.calls[0][0]);
    expect(target.pathname).toBe("/handoff/minty-web");
    expect(target.searchParams.get("next")).toBe("/entities");
    expect(target.searchParams.has("entity_id")).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("the header bar: the mark and the title; the initials (My Profile) and the side menu without Settings", async () => {
    _setViewerLoaderForTests(() => Promise.resolve({ name: "Olive Vine", initials: "OV" }));
    serve(LIST);
    show();

    const header = within(screen.getByRole("banner"));
    expect(header.getByRole("heading", { level: 1, name: "Select Entity" })).toBeInTheDocument();
    expect(screen.getByRole("banner").querySelector('img[src="/minty-mark.png"]')).not.toBeNull();
    // no sidebar around a screen rendered on its own: the initials are just the person - there is
    // no /profile page (@minty/shared v0.60)
    const badge = await header.findByRole("img", { name: "Olive Vine" });
    expect(badge).toHaveAttribute("title", "Olive Vine");
    expect(badge).toHaveTextContent("OV");

    await userEvent.click(screen.getByRole("button", { name: "Open navigation menu" }));
    const menu = within(screen.getByRole("navigation", { name: "Main navigation" }));
    // and the menu's person is plain text: no sheet to open it in
    expect(menu.queryByRole("link", { name: /My Profile/ })).toBeNull();
    expect(menu.getByRole("link", { name: "Select Entity" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(menu.queryByRole("link", { name: "Settings" })).toBeNull();
  });

  describe("Archive (superusers only)", () => {
    const [first, second] = LIST.entities;
    const MINE: EntityListAnswer = {
      ...LIST,
      is_superuser: true,
      entities: [{ ...first, role: "superadmin" }, { ...second, role: "cashier" }, ARCHIVED_ROW],
    };

    it("lives in a superuser's manage mode, on every company not archived yet", async () => {
      serve(MINE);
      show();
      await screen.findByRole("list", { name: "Your entities" });

      // browsing: every row is its way in, and no row has Archive
      expect(screen.queryByRole("button", { name: /^Archive entity / })).toBeNull();
      const manage = screen.getByRole("button", { name: "Archive entities" });
      expect(manage).toHaveAttribute("aria-pressed", "false");

      await userEvent.click(manage);
      expect(manage).toHaveAttribute("aria-pressed", "true");
      expect(
        screen.getByRole("button", { name: `Archive entity ${first.name}` }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: `Archive entity ${second.name}` }),
      ).toBeInTheDocument();
      // an archived company is restored, never archived again
      expect(
        screen.queryByRole("button", { name: `Archive entity ${ARCHIVED_ROW.name}` }),
      ).toBeNull();
      // managing, a row is not a way in
      expect(list().queryAllByRole("link")).toHaveLength(0);
      // ...but it keeps its badges (owner, 2026-11-19), the same as browsing
      expect(list().getAllByRole("img", { name: / module$/ }).length).toBeGreaterThan(0);
      expect(list().getByText("Setup in progress")).toBeInTheDocument();

      // the open tab again closes manage mode (no "Done", owner 2026-11-20)
      await userEvent.click(manage);
      expect(manage).toHaveAttribute("aria-pressed", "false");
      expect(screen.queryByRole("button", { name: /^Archive entity / })).toBeNull();
      expect(list().getByRole("link", { name: new RegExp(`^${first.name}`) })).toBeInTheDocument();
    });

    it("is not offered to an admin who is not a superuser", async () => {
      serve({ ...LIST, entities: LIST.entities.map((e) => ({ ...e, role: "admin" })) });
      show();
      await screen.findByRole("list", { name: "Your entities" });

      expect(screen.queryByRole("button", { name: "Archive entities" })).toBeNull();
    });

    it("asks first, then archives, says so and reads the list again", async () => {
      serve(MINE);
      show();
      await screen.findByRole("list", { name: "Your entities" });

      await userEvent.click(screen.getByRole("button", { name: "Archive entities" }));
      await userEvent.click(screen.getByRole("button", { name: `Archive entity ${first.name}` }));
      const dialog = within(screen.getByRole("dialog"));
      expect(dialog.getByRole("heading", { name: `Archive ${first.name}?` })).toBeInTheDocument();
      expect(
        dialog.getByText("It disappears for everyone. Only Minty support can bring it back."),
      ).toBeInTheDocument();
      expect(fetchMock).toHaveBeenCalledTimes(1);

      serve({ message: `"${first.name}" is archived.` } as unknown as EntityListAnswer);
      serve({ ...MINE, entities: [MINE.entities[1]] });
      await userEvent.click(dialog.getByRole("button", { name: "Archive entity" }));

      expect(await screen.findByText(`"${first.name}" is archived.`)).toBeInTheDocument();
      expect(screen.queryByRole("dialog")).toBeNull();
      const archive = new URL(String(fetchMock.mock.calls[1][0]));
      expect(archive.pathname).toBe(`/api/me/entities/${first.id}/archive`);
      expect((fetchMock.mock.calls[1][1] as RequestInit).method).toBe("POST");
      await waitFor(() => expect(list().queryByText(first.name)).toBeNull());
    });

    it("a refusal (a paid subscription left) stays in the dialog and archives nothing", async () => {
      serve(MINE);
      show();
      await screen.findByRole("list", { name: "Your entities" });

      await userEvent.click(screen.getByRole("button", { name: "Archive entities" }));
      await userEvent.click(screen.getByRole("button", { name: `Archive entity ${first.name}` }));
      const sentence =
        "This entity still has a paid subscription. Cancel its subscription first, then archive it.";
      serve({ error: sentence }, 409);
      const dialog = within(screen.getByRole("dialog"));
      await userEvent.click(dialog.getByRole("button", { name: "Archive entity" }));

      expect(await dialog.findByRole("alert")).toHaveTextContent(sentence);
      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(list().getByText(first.name)).toBeInTheDocument();
    });
  });

  it("a person who is not a superuser gets no archive filter", async () => {
    serve(LIST);
    show();
    await screen.findByRole("list", { name: "Your entities" });

    expect(screen.queryByRole("group", { name: "Show entities" })).toBeNull();
  });

  // Refresh (2026-11-20): a superuser reads the list again without reloading the page - companies
  // made, archived or changed elsewhere since it was read. The rows stay while it loads.
  describe("Refresh (superusers)", () => {
    it("reads the list again, keeps the rows while it loads, then shows the new list", async () => {
      serve(SUPERUSER);
      show();
      await screen.findByRole("list", { name: "Your entities" });
      const before = list().getAllByRole("listitem").length;

      let answer: (r: Response) => void = () => undefined;
      fetchMock.mockReturnValueOnce(new Promise<Response>((r) => (answer = r)));
      await userEvent.click(screen.getByRole("button", { name: "Refresh" }));
      expect(screen.getByRole("button", { name: "Refreshing…" })).toBeDisabled();
      expect(list().getAllByRole("listitem")).toHaveLength(before);

      const added = { ...SUPERUSER.entities[0], id: "e-new", name: "Brand New Bakery" };
      answer(
        new Response(JSON.stringify({ ...SUPERUSER, entities: [...SUPERUSER.entities, added] }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      );
      expect(await list().findByText("Brand New Bakery")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Refresh" })).toBeEnabled();
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it("is not offered to someone who is not a superuser", async () => {
      serve(LIST);
      show();
      await screen.findByRole("list", { name: "Your entities" });
      expect(screen.queryByRole("button", { name: "Refresh" })).toBeNull();
    });
  });

  describe("a superuser", () => {
    it("an archived company still in onboarding says so beside Archived (2026-11-19)", async () => {
      serve({ ...SUPERUSER, entities: [{ ...ARCHIVED_ROW, status: "onboarding" }] });
      show();
      const row = within(await screen.findByRole("listitem"));
      expect(row.getByText("Archived")).toBeInTheDocument();
      expect(row.getByText("Setup in progress")).toBeInTheDocument();
    });

    it("sees archived companies last, with a pill and Restore instead of a way in", async () => {
      serve(SUPERUSER);
      show();
      await screen.findByRole("list", { name: "Your entities" });

      const filter = within(screen.getByRole("group", { name: "Show entities" }));
      expect(filter.getByRole("button", { name: "All" })).toHaveAttribute("aria-pressed", "true");
      // never a link into it, and last in the list
      expect(list().queryByRole("link", { name: /Gold Moon/ })).toBeNull();
      const items = list().getAllByRole("listitem");
      const last = within(items[items.length - 1]);
      expect(last.getByText("Gold Moon Company")).toBeInTheDocument();
      expect(last.getByText("Archived")).toBeInTheDocument();
      expect(last.getByRole("button", { name: "Restore Gold Moon Company" })).toBeInTheDocument();
    });

    it("filters by asking the API, and Archived with none says nothing matched", async () => {
      serve(SUPERUSER);
      show();
      await screen.findByRole("list", { name: "Your entities" });

      serve({ entities: [], notices: [], is_superuser: true });
      await userEvent.click(screen.getByRole("button", { name: "Archived" }));

      expect(await screen.findByText("No entities found.")).toBeInTheDocument();
      expect(screen.queryByRole("heading", { name: "No Entity Found" })).toBeNull();
      expect(screen.getByRole("button", { name: "Archived" })).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      const asked = new URL(String(fetchMock.mock.calls[1][0]));
      expect(asked.pathname).toBe("/api/me/entities");
      expect(asked.searchParams.get("archived")).toBe("archived");
      // the first read asked nothing extra: "All" is the API's own default
      expect(new URL(String(fetchMock.mock.calls[0][0])).searchParams.has("archived")).toBe(false);
    });

    it("Restore asks first, then reads the list again and says so", async () => {
      serve(SUPERUSER);
      show();
      await screen.findByRole("list", { name: "Your entities" });

      await userEvent.click(screen.getByRole("button", { name: "Restore Gold Moon Company" }));
      const dialog = within(screen.getByRole("dialog"));
      expect(
        dialog.getByRole("heading", { name: "Restore Gold Moon Company?" }),
      ).toBeInTheDocument();
      expect(dialog.getByText("It comes back for everyone who belongs to it.")).toBeInTheDocument();
      expect(fetchMock).toHaveBeenCalledTimes(1);

      serve({ message: "Gold Moon Company is back." } as unknown as EntityListAnswer);
      serve({
        ...SUPERUSER,
        entities: [...LIST.entities, { ...ARCHIVED_ROW, archived_at: null }],
      });
      await userEvent.click(dialog.getByRole("button", { name: "Restore" }));

      expect(await screen.findByText("Gold Moon Company is back.")).toBeInTheDocument();
      expect(screen.queryByRole("dialog")).toBeNull();
      const restore = fetchMock.mock.calls[1];
      expect(new URL(String(restore[0])).pathname).toBe("/api/me/entities/e-archived/restore");
      expect((restore[1] as RequestInit).method).toBe("POST");
      expect(await list().findByRole("link", { name: /Gold Moon Company/ })).toBeInTheDocument();
    });

    it("a refused Restore stays in the dialog", async () => {
      serve(SUPERUSER);
      show();
      await screen.findByRole("list", { name: "Your entities" });

      await userEvent.click(screen.getByRole("button", { name: "Restore Gold Moon Company" }));
      serve({ error: "You don't have access to that entity." }, 403);
      const dialog = within(screen.getByRole("dialog"));
      await userEvent.click(dialog.getByRole("button", { name: "Restore" }));

      expect(await dialog.findByRole("alert")).toHaveTextContent(
        "You don't have access to that entity.",
      );
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });
  });
});
