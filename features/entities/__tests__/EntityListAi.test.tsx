// "AI allowances" on Select Company (owner, 2026-11-18; a list mode like "Archive companies" since
// 2026-11-19): a superuser turns it on, each row shows the company's AI allowance, Manage opens the
// company, and a given grant shows on the row at once. Nobody else gets the button.

import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SidebarProvider } from "@/components/ui/Sidebar";
import { ToastProvider } from "@/components/ui/Toast";
import { setAuth } from "@/lib/auth";
import { _resetHandoffForTests } from "@/lib/handoff";
import { _setViewerLoaderForTests } from "@/lib/viewer";

import { LIST, SUPERUSER } from "@/features/entities/__fixtures__/entities";
import type { AiCompany, AiCompanyRow } from "@/features/entities/api/aiAllowances";
import type { EntityListAnswer } from "@/features/entities/api/entities";
import { EntityListScreen } from "@/features/entities/routes/EntityListScreen";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => "/entities",
}));

const TOKEN = "h.eyJ1c2VyX2lkIjoidTEifQ.s";
const fetchMock = vi.fn<typeof fetch>();
const FIVE = SUPERUSER.entities.find((e) => e.id === "e-scenario-5")!;

const aiRow = (id: string, over: Partial<AiCompanyRow> = {}): AiCompanyRow => ({
  id,
  name: id,
  percent_left: 100,
  blocked: false,
  why: null,
  hkd_used: null,
  hkd_given: null,
  tokens_used: 0,
  tokens_given: 20000,
  has_grant: false,
  reads: 0,
  last_read_at: null,
  ...over,
});

const COMPANY: AiCompany = {
  company: { id: FIVE.id, name: FIVE.name },
  allowance: {
    percent_left: 0,
    blocked: true,
    resumes_at: null,
    reads_left: null,
    reads_limit: null,
    hkd_left: null,
    why: "used_up",
  },
  cycle_hkd: "20.00",
  hkd_per_usd: "7.8455",
  grants: [
    {
      id: "g1",
      source: "default",
      hkd_total: null,
      hkd_used: "0",
      tokens_total: 20000,
      tokens_used: 21000,
      reads_total: null,
      reads_used: 4,
      expires_at: null,
      open: false,
      granted_by: "ai_policy",
      note: null,
      created_at: "2026-11-10T08:00:00Z",
    },
  ],
  reads: [
    {
      id: "r1",
      created_at: "2026-11-18T08:00:00Z",
      module: "payment_request",
      status: "ok",
      model: "gemini-3.8-flash",
      attempts: "gemini-3.8-flash:ok",
      tokens: 5200,
      cost_hkd: "0.010400",
    },
  ],
  reads_more: false,
};

/** Older reads, for "Show more reads" (owner, 2026-11-19). */
const OLDER = {
  reads: [
    {
      id: "r0",
      created_at: "2026-11-17T08:00:00Z",
      module: "petty_cash",
      status: "failed",
      model: null,
      attempts: "gemini-3.8-flash:timeout",
      tokens: 0,
      cost_hkd: null,
    },
  ],
  more: false,
};

/** After "End grant" (owner, 2026-11-20): the default grant ended by support. */
const ENDED: AiCompany = {
  ...COMPANY,
  grants: [
    {
      ...COMPANY.grants[0],
      expires_at: "2026-11-20T09:00:00Z",
      ended_at: "2026-11-20T09:00:00Z",
      ended_by: "boss@test.com",
    },
  ],
  message: "Grant ended.",
};

const GIVEN: AiCompany = {
  ...COMPANY,
  allowance: { ...COMPANY.allowance, percent_left: 100, blocked: false },
  grants: [
    {
      ...COMPANY.grants[0],
      id: "g2",
      source: "manual",
      tokens_total: 50000,
      tokens_used: 0,
      reads_used: 0,
      open: true,
      granted_by: "boss@test.com",
      note: "pilot",
      created_at: "2026-11-18T09:00:00Z",
    },
    COMPANY.grants[0],
  ],
  message: `Grant given to ${FIVE.name}.`,
};

/** After "Give credits" (the user, 2026-12-02): HKD 50 of credits, no end date. */
const CREDITED: AiCompany = {
  ...COMPANY,
  allowance: { ...COMPANY.allowance, percent_left: 100, blocked: false, hkd_left: "50.00" },
  grants: [
    {
      ...COMPANY.grants[0],
      id: "g3",
      source: "credit",
      hkd_total: "50.00",
      hkd_used: "0",
      tokens_total: null,
      tokens_used: 0,
      reads_used: 0,
      open: true,
      granted_by: "boss@test.com",
      created_at: "2026-12-02T09:00:00Z",
    },
    COMPANY.grants[0],
  ],
  message: `Credits given to ${FIVE.name}.`,
};

/** Money is "HKD 20.00" with a non-breaking space; Testing Library reads the DOM's as a space. */
const NB = " ";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

function serve(
  list: EntityListAnswer,
  give?: () => Response,
  company: AiCompany = COMPANY,
  fiveWhy: AiCompanyRow["why"] = "used_up",
) {
  const asked = {
    ids: [] as string[],
    posts: [] as unknown[],
    before: [] as string[],
    ends: [] as string[],
  };
  fetchMock.mockImplementation(async (input, init) => {
    const url = new URL(String(input));
    if (url.pathname.endsWith("/api/me/entities")) return json(list);
    if (url.pathname.endsWith("/end")) {
      asked.ends.push(url.pathname);
      return json(ENDED);
    }
    if (url.pathname.endsWith("/grants")) {
      asked.posts.push(JSON.parse(String(init?.body)));
      return give ? give() : json(GIVEN, 201);
    }
    if (url.pathname.endsWith("/api/me/ai/companies")) {
      const ids = (url.searchParams.get("ids") ?? "").split(",");
      asked.ids = ids;
      const companies = ids.map((id) =>
        id === FIVE.id
          ? aiRow(id, {
              percent_left: 0,
              blocked: true,
              why: fiveWhy,
              tokens_used: null,
              tokens_given: null,
              has_grant: true,
              reads: 4,
              last_read_at: "2026-11-18T08:00:00Z",
            })
          : aiRow(id),
      );
      return json({ companies, page: 1, page_size: companies.length, total: companies.length });
    }
    if (url.pathname.endsWith("/reads")) {
      asked.before.push(url.searchParams.get("before") ?? "");
      return json(OLDER);
    }
    if (url.pathname.includes("/api/me/ai/companies/")) return json(company);
    return json({});
  });
  return asked;
}

function show() {
  render(
    <ToastProvider>
      <SidebarProvider look="classic">
        <EntityListScreen />
      </SidebarProvider>
    </ToastProvider>,
  );
}

const list = () => within(screen.getByRole("list", { name: "Your companies" }));
const rowOf = (name: string) =>
  within(
    list()
      .getAllByRole("listitem")
      .find((li) => li.textContent?.includes(name)) as HTMLElement,
  );
const dialog = () => within(screen.getByRole("dialog"));

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  _resetHandoffForTests(vi.fn());
  setAuth(TOKEN, "", "");
  window.history.replaceState({}, "", "/entities");
  _setViewerLoaderForTests(() => Promise.resolve({ name: "Boss", initials: "BS" }));
});
afterEach(() => {
  vi.unstubAllGlobals();
  fetchMock.mockReset();
  _resetHandoffForTests();
  _setViewerLoaderForTests(null);
});

async function aiMode() {
  await userEvent.click(await screen.findByRole("button", { name: "AI allowances" }));
  await screen.findByText(/^4 reads · last 18 Nov 2026$/);
}

describe("AI allowances on Select Company", () => {
  // Tabs (owner, 2026-11-20): AI allowances, Archive companies, Refresh - no "Done". The open
  // mode's tab looks selected; clicking it again closes it, the other tab switches to that mode.
  it("is a superuser's tab beside Archive companies: again closes it, the other switches", async () => {
    serve(SUPERUSER);
    show();
    const ai = await screen.findByRole("button", { name: "AI allowances" });
    const archive = screen.getByRole("button", { name: "Archive companies" });
    expect(screen.queryByRole("button", { name: "Done" })).toBeNull();
    expect(ai).toHaveAttribute("aria-pressed", "false");

    await userEvent.click(ai);
    expect(ai).toHaveAttribute("aria-pressed", "true");
    expect(ai.className).toMatch(/bg-state-selected/);
    expect(archive).toHaveAttribute("aria-pressed", "false");
    expect(screen.queryByRole("button", { name: "Done" })).toBeNull();

    // the other tab moves there
    await userEvent.click(archive);
    expect(archive).toHaveAttribute("aria-pressed", "true");
    expect(ai).toHaveAttribute("aria-pressed", "false");
    expect(screen.getAllByRole("button", { name: /^Archive company / }).length).toBeGreaterThan(0);

    // the open tab again closes it
    await userEvent.click(archive);
    expect(archive).toHaveAttribute("aria-pressed", "false");
    expect(screen.queryByRole("button", { name: /^Archive company / })).toBeNull();
  });

  it("nobody else gets it", async () => {
    serve(LIST);
    show();
    await screen.findByRole("list", { name: "Your companies" });
    expect(screen.queryByRole("button", { name: "AI allowances" })).toBeNull();
  });

  it("a company whose subscription brings nothing reads No subscription, not Used up", async () => {
    // the user, 2026-12-03: its first trial ended unpaid (or it has no module, out of onboarding)
    serve(SUPERUSER, undefined, COMPANY, "no_subscription");
    show();
    await aiMode();

    const five = rowOf(FIVE.name);
    expect(five.getByText("No subscription")).toBeInTheDocument();
    expect(five.queryByText("Used up")).toBeNull();
  });

  it("asks for exactly the companies listed, not archived ones, and shows each one's allowance", async () => {
    const asked = serve(SUPERUSER);
    show();
    await aiMode();

    expect(asked.ids).toContain(FIVE.id);
    expect(asked.ids).not.toContain("e-archived");
    const five = rowOf(FIVE.name);
    expect(five.getByText("Used up")).toBeInTheDocument();
    expect(five.getByText("0% left")).toBeInTheDocument();
    // the row keeps its badges (owner, 2026-11-19), the same as browsing
    expect(five.getByText("Trial ending in 7 days")).toBeInTheDocument();
    expect(five.getByRole("img", { name: "Petty Cash module" })).toBeInTheDocument();
    // as text here: the mode's row is no way out of the mode
    expect(five.queryByRole("link", { name: "Trial ending in 7 days" })).toBeNull();
    expect(list().getByText("Setup in progress")).toBeInTheDocument();
    // no way into the company while the mode is on: Manage instead
    expect(list().queryByRole("link", { name: /Scenario 5/ })).toBeNull();
    expect(
      five.getByRole("button", { name: `Manage the AI allowance of ${FIVE.name}` }),
    ).toBeInTheDocument();
    // an archived company keeps its archived row
    expect(rowOf("Gold Moon Company").getByText("Archived")).toBeInTheDocument();
  });

  it("names the subscription's allowance, credits and an old AI trial, with what is left in HKD", async () => {
    // the user, 2026-12-02: HKD 20 with the subscription; credits by support; the 27 Nov AI trials stay
    const open = {
      ...COMPANY.grants[0],
      open: true,
      tokens_used: 1000,
      expires_at: "2026-12-27T00:00:00Z",
    };
    serve(SUPERUSER, undefined, {
      ...COMPANY,
      allowance: { ...COMPANY.allowance, percent_left: 99, blocked: false, hkd_left: "24.750000" },
      grants: [
        {
          ...open,
          id: "g-cycle",
          source: "cycle",
          hkd_total: "20.00",
          hkd_used: "0.250000",
          tokens_total: null,
        },
        {
          ...open,
          id: "g-credit",
          source: "credit",
          hkd_total: "5.00",
          expires_at: null,
          tokens_total: null,
        },
        { ...open, id: "g-trial", source: "trial", tokens_total: 280000 },
      ],
    });
    show();
    await aiMode();
    await userEvent.click(
      rowOf(FIVE.name).getByRole("button", { name: `Manage the AI allowance of ${FIVE.name}` }),
    );

    const grants = within(await dialog().findByRole("list", { name: "Grants" }));
    expect(grants.getByText("Subscription allowance")).toBeInTheDocument();
    expect(grants.getByText(`HKD${NB}0.25 of HKD${NB}20.00 used`)).toBeInTheDocument();
    expect(grants.getByText("Credits")).toBeInTheDocument();
    expect(grants.getByText(`HKD${NB}0.00 of HKD${NB}5.00 used`)).toBeInTheDocument();
    expect(grants.getByText("AI trial")).toBeInTheDocument();
    expect(dialog().getByText(`HKD${NB}24.75 of its AI allowance left (99%).`)).toBeInTheDocument();
  });

  it("a company with no grant yet is told the HKD that comes with its subscription", async () => {
    serve(SUPERUSER, undefined, { ...COMPANY, grants: [] });
    show();
    await aiMode();
    await userEvent.click(
      rowOf(FIVE.name).getByRole("button", { name: `Manage the AI allowance of ${FIVE.name}` }),
    );

    expect(
      await dialog().findByText(
        `None yet. It gets HKD${NB}20.00 with its subscription: for its module trial, then each billing period.`,
      ),
    ).toBeInTheDocument();
  });

  it("Manage opens the company: its grants and its last reads", async () => {
    serve(SUPERUSER);
    show();
    await aiMode();
    await userEvent.click(
      rowOf(FIVE.name).getByRole("button", { name: `Manage the AI allowance of ${FIVE.name}` }),
    );

    expect(
      await dialog().findByText("Used up: it can't read until it is given credits or a grant."),
    ).toBeInTheDocument();
    // only open grants are listed; a used-up one waits behind Show past grants (owner, 2026-11-20)
    expect(
      dialog().getByText("No open grants. Give it credits or a grant to let it read."),
    ).toBeInTheDocument();
    expect(dialog().queryByRole("list", { name: "Past grants" })).toBeNull();
    // Show past grants takes over the dialog; Back returns to the company
    await userEvent.click(dialog().getByRole("button", { name: "Show past grants (1)" }));
    const grants = within(dialog().getByRole("list", { name: "Past grants" }));
    expect(grants.getByText("Default grant")).toBeInTheDocument();
    expect(grants.getByText("21,000 of 20,000 tokens used")).toBeInTheDocument();
    expect(dialog().getByRole("heading", { name: "Past grants" })).toHaveFocus();
    expect(dialog().queryByRole("button", { name: /^Give (grant|credits)$/ })).toBeNull(); // the form is gone
    expect(dialog().queryByRole("list", { name: "Last reads" })).toBeNull();
    await userEvent.click(dialog().getByRole("button", { name: "Back" }));
    expect(dialog().queryByRole("list", { name: "Past grants" })).toBeNull();
    expect(dialog().getByRole("button", { name: "Show past grants (1)" })).toHaveFocus();
    expect(
      dialog().getByText("18 Nov 2026 · Payment Request · Read · 5,200 tokens"),
    ).toBeInTheDocument();
  });

  it("Show more reads takes over the dialog; Load older reads adds the next page and goes when there are no more", async () => {
    const asked = serve(SUPERUSER, undefined, { ...COMPANY, reads_more: true });
    show();
    await aiMode();
    await userEvent.click(
      rowOf(FIVE.name).getByRole("button", { name: `Manage the AI allowance of ${FIVE.name}` }),
    );
    const more = await dialog().findByRole("button", { name: "Show more reads" });
    await userEvent.click(more);
    expect(dialog().getByRole("heading", { name: "All reads" })).toHaveFocus();
    expect(dialog().queryByRole("button", { name: /^Give (grant|credits)$/ })).toBeNull(); // the form is gone
    await userEvent.click(dialog().getByRole("button", { name: "Load older reads" }));

    const older = await dialog().findByText("17 Nov 2026 · Petty Cash · Failed · 0 tokens");
    expect(asked.before).toEqual(["r1"]);
    const reads = within(dialog().getByRole("list", { name: "All reads" }));
    expect(reads.getAllByRole("listitem").map((li) => li.textContent)).toEqual([
      "18 Nov 2026 · Payment Request · Read · 5,200 tokens",
      "17 Nov 2026 · Petty Cash · Failed · 0 tokens",
    ]);
    expect(dialog().queryByRole("button", { name: "Load older reads" })).toBeNull();
    // the button went: focus lands on the first read it brought
    expect(older.closest("li")).toHaveFocus();
    await userEvent.click(dialog().getByRole("button", { name: "Back" }));
    // both reads now fit the three: no Show more reads, and focus is on the dialog's title
    expect(
      within(dialog().getByRole("list", { name: "Last reads" })).getAllByRole("listitem"),
    ).toHaveLength(2);
    expect(dialog().queryByRole("button", { name: "Show more reads" })).toBeNull();
    await waitFor(() => expect(dialog().getByRole("heading", { level: 2 })).toHaveFocus());
  });

  it("no older reads: no Show more", async () => {
    serve(SUPERUSER);
    show();
    await aiMode();
    await userEvent.click(
      rowOf(FIVE.name).getByRole("button", { name: `Manage the AI allowance of ${FIVE.name}` }),
    );
    await dialog().findByText("18 Nov 2026 · Payment Request · Read · 5,200 tokens");
    expect(dialog().queryByRole("button", { name: "Show more reads" })).toBeNull();
  });

  it("shows the 3 newest reads; Show more reads shows every read it has on its own view, Back returns", async () => {
    // owner, 2026-11-20: three rows, then Show more takes over the dialog
    const seven = Array.from({ length: 7 }, (_, i) => ({
      ...COMPANY.reads[0],
      id: `r${7 - i}`,
      created_at: `2026-11-${17 - i}T08:00:00Z`,
      tokens: 1000 + i,
    }));
    const asked = serve(SUPERUSER, undefined, { ...COMPANY, reads: seven, reads_more: false });
    show();
    await aiMode();
    await userEvent.click(
      rowOf(FIVE.name).getByRole("button", { name: `Manage the AI allowance of ${FIVE.name}` }),
    );
    const list = await dialog().findByRole("list", { name: "Last reads" });
    expect(within(list).getAllByRole("listitem")).toHaveLength(3);
    expect(within(list).getAllByRole("listitem")[0]).toHaveTextContent("1,000 tokens"); // newest first

    await userEvent.click(dialog().getByRole("button", { name: "Show more reads" }));
    const all = within(dialog().getByRole("list", { name: "All reads" }));
    expect(all.getAllByRole("listitem")).toHaveLength(7);
    expect(asked.before).toEqual([]); // the rest was already here: nothing asked
    expect(dialog().queryByRole("button", { name: "Load older reads" })).toBeNull();
    await userEvent.click(dialog().getByRole("button", { name: "Back" }));
    const back = within(dialog().getByRole("list", { name: "Last reads" }));
    expect(back.getAllByRole("listitem")).toHaveLength(3);
  });

  it("opens on credits: the amount is checked as it is typed, and only a submit says it is empty", async () => {
    const asked = serve(SUPERUSER);
    show();
    await aiMode();
    await userEvent.click(
      rowOf(FIVE.name).getByRole("button", { name: `Manage the AI allowance of ${FIVE.name}` }),
    );
    const credits = await dialog().findByRole("textbox", { name: /^Credits \(HKD\)/ });
    expect(dialog().getByRole("radio", { name: "Credits (HKD)" })).toBeChecked();
    expect(credits).toHaveAttribute("aria-required", "true");
    expect(credits).toHaveAttribute("inputmode", "decimal");
    expect(dialog().queryByRole("textbox", { name: "Tokens" })).toBeNull();

    await userEvent.type(credits, "1.005");
    expect(credits).toHaveAccessibleDescription(
      "Enter the credits in HKD from 0.01 to 100,000.00, to the cent.",
    );
    await userEvent.clear(credits);
    expect(credits).not.toHaveAccessibleDescription();
    await userEvent.click(dialog().getByRole("button", { name: "Give credits" }));
    expect(credits).toHaveAccessibleDescription(
      "The credits are still empty. Add an amount in HKD to continue.",
    );
    expect(credits).toHaveFocus();
    expect(asked.posts).toHaveLength(0);
  });

  it("gives credits: HKD alone, no end date, shown on the dialog and the row at once", async () => {
    const asked = serve(SUPERUSER, () => json(CREDITED, 201));
    show();
    await aiMode();
    await userEvent.click(
      rowOf(FIVE.name).getByRole("button", { name: `Manage the AI allowance of ${FIVE.name}` }),
    );
    await userEvent.type(await dialog().findByRole("textbox", { name: /^Credits \(HKD\)/ }), "50");
    await userEvent.click(dialog().getByRole("button", { name: "Give credits" }));

    expect(await screen.findByText(`Credits given to ${FIVE.name}.`)).toBeInTheDocument();
    expect(asked.posts).toEqual([{ hkd: "50", note: "" }]);
    expect(
      dialog().getByText(`HKD${NB}50.00 of its AI allowance left (100%).`),
    ).toBeInTheDocument();
    await userEvent.click(dialog().getByRole("button", { name: "Close" }));
    await waitFor(() => expect(rowOf(FIVE.name).queryByText("Used up")).toBeNull());
    expect(
      rowOf(FIVE.name).getByText(`100% left · HKD${NB}0.00 of HKD${NB}50.00 used`),
    ).toBeInTheDocument();
  });

  it("tokens or reads: each field is checked as it is typed, and only a submit says the grant gives nothing", async () => {
    const asked = serve(SUPERUSER);
    show();
    await aiMode();
    await userEvent.click(
      rowOf(FIVE.name).getByRole("button", { name: `Manage the AI allowance of ${FIVE.name}` }),
    );
    await userEvent.click(await dialog().findByRole("radio", { name: "Tokens or reads" }));
    const tokens = dialog().getByRole("textbox", { name: "Tokens" });

    await userEvent.type(tokens, "lots");
    expect(tokens).toHaveAccessibleDescription(
      "Enter the tokens as a whole number from 1 to 10,000,000.",
    );
    await userEvent.clear(tokens);
    expect(tokens).not.toHaveAccessibleDescription();
    await userEvent.click(dialog().getByRole("button", { name: "Give grant" }));
    expect(tokens).toHaveAccessibleDescription(
      "The grant gives nothing yet. Add tokens, reads or both to continue.",
    );
    expect(tokens).toHaveFocus();
    expect(asked.posts).toHaveLength(0);
  });

  it("two problems: each says so under its field, no summary, focus on the first", async () => {
    // owner, 2026-12-04: no summary box at the top - it repeated the lines under the fields
    const asked = serve(SUPERUSER);
    show();
    await aiMode();
    await userEvent.click(
      rowOf(FIVE.name).getByRole("button", { name: `Manage the AI allowance of ${FIVE.name}` }),
    );
    await userEvent.click(await dialog().findByRole("radio", { name: "Tokens or reads" }));
    const tokens = dialog().getByRole("textbox", { name: "Tokens" });
    const days = dialog().getByRole("textbox", { name: "Ends after days (optional)" });
    await userEvent.type(tokens, "lots");
    await userEvent.type(days, "abc");
    await userEvent.click(dialog().getByRole("button", { name: "Give grant" }));

    expect(tokens).toHaveAccessibleDescription(
      "Enter the tokens as a whole number from 1 to 10,000,000.",
    );
    expect(days).toHaveAccessibleDescription(
      "Enter the days as a whole number from 1 to 3,650, or leave it empty for no end date.",
    );
    expect(dialog().queryByText(/details need a look/)).toBeNull();
    await waitFor(() => expect(tokens).toHaveFocus());
    expect(asked.posts).toHaveLength(0);
  });

  it("gives a grant: the dialog and the company's row show it at once", async () => {
    const asked = serve(SUPERUSER);
    show();
    await aiMode();
    await userEvent.click(
      rowOf(FIVE.name).getByRole("button", { name: `Manage the AI allowance of ${FIVE.name}` }),
    );
    await userEvent.click(await dialog().findByRole("radio", { name: "Tokens or reads" }));
    await userEvent.type(dialog().getByRole("textbox", { name: "Tokens" }), "50,000");
    await userEvent.type(dialog().getByRole("textbox", { name: "Note (optional)" }), "pilot");
    await userEvent.click(dialog().getByRole("button", { name: "Give grant" }));

    expect(await screen.findByText(`Grant given to ${FIVE.name}.`)).toBeInTheDocument();
    expect(asked.posts).toEqual([{ tokens: "50,000", reads: "", days: "", note: "pilot" }]);
    expect(dialog().getByText("100% of its AI allowance left.")).toBeInTheDocument();
    await userEvent.click(dialog().getByRole("button", { name: "Close" }));
    await waitFor(() => expect(rowOf(FIVE.name).queryByText("Used up")).toBeNull());
    expect(rowOf(FIVE.name).getByText("100% left · 0 of 50,000 tokens used")).toBeInTheDocument();
  });

  it("shows the API's refusal on the field it names", async () => {
    serve(SUPERUSER, () =>
      json(
        {
          error: "The grant wasn't given. Fix the fields below and try again.",
          fields: {
            days: "Enter the days as a whole number from 1 to 3,650, or leave it empty for no end date.",
          },
        },
        422,
      ),
    );
    show();
    await aiMode();
    await userEvent.click(
      rowOf(FIVE.name).getByRole("button", { name: `Manage the AI allowance of ${FIVE.name}` }),
    );
    await userEvent.click(await dialog().findByRole("radio", { name: "Tokens or reads" }));
    await userEvent.type(dialog().getByRole("textbox", { name: "Tokens" }), "5000");
    await userEvent.click(dialog().getByRole("button", { name: "Give grant" }));

    expect(await dialog().findByText(/Enter the days as a whole number/)).toBeInTheDocument();
  });
});

describe("ending a grant (owner, 2026-11-20)", () => {
  /** Scenario 5 with its default grant still open. */
  const RUNNING: AiCompany = {
    ...COMPANY,
    allowance: { ...COMPANY.allowance, percent_left: 75, blocked: false },
    grants: [{ ...COMPANY.grants[0], tokens_used: 5000, open: true }],
  };

  async function openFive() {
    show();
    await aiMode();
    await userEvent.click(
      rowOf(FIVE.name).getByRole("button", { name: `Manage the AI allowance of ${FIVE.name}` }),
    );
    return within(await dialog().findByRole("list", { name: "Grants" }));
  }

  it("asks first; Go back sends nothing", async () => {
    const asked = serve(SUPERUSER, undefined, RUNNING);
    const grants = await openFive();
    await userEvent.click(grants.getByRole("button", { name: "End this grant" }));
    expect(await screen.findByText("End this grant?")).toBeInTheDocument();
    expect(
      screen.getByText("What is left of it can't be used anymore. This can't be undone."),
    ).toBeInTheDocument();
    // the visible button (the backdrop carries the same name for a screen reader)
    await userEvent.click(screen.getByText("Go back", { selector: "button" }));
    expect(screen.queryByText("End this grant?")).toBeNull();
    expect(asked.ends).toEqual([]);
    // the company dialog is still open
    expect(dialog().getByRole("list", { name: "Grants" })).toBeInTheDocument();
  });

  it("End grant ends it once; it leaves the open list and says when and who under past grants", async () => {
    const asked = serve(SUPERUSER, undefined, RUNNING);
    const grants = await openFive();
    await userEvent.click(grants.getByRole("button", { name: "End this grant" }));
    await userEvent.click(await screen.findByRole("button", { name: "End grant" }));

    expect(
      await dialog().findByText("No open grants. Give it credits or a grant to let it read."),
    ).toBeInTheDocument();
    expect(asked.ends).toEqual([`/api/me/ai/companies/${FIVE.id}/grants/g1/end`]);
    await userEvent.click(dialog().getByRole("button", { name: "Show past grants (1)" }));
    const list = within(dialog().getByRole("list", { name: "Past grants" }));
    expect(list.getByText("Ended")).toBeInTheDocument();
    expect(list.getByText("Ended 20 Nov 2026 by boss@test.com")).toBeInTheDocument();
    expect(list.queryByRole("button", { name: "End this grant" })).toBeNull();
    expect(await screen.findByText("Grant ended.")).toBeInTheDocument(); // the toast
  });
});
