// The Terms gate over every page (the T&C rework, slice 3, 2026-12-03): owed, the acceptance page
// stands alone - the page behind is not drawn. The owner's brief: Agree / Terms and Privacy
// (required) / Marketing (optional) - the last two indented under Agree (the user, 2026-12-08) - the document names in the sentence opening each document full
// screen (closing keeps the ticks; a name never ticks the box);
// Accept and continue stays disabled until Terms and Privacy is ticked and records every owed
// document and the marketing choice together; Cancel logs out; a 409 reads them again. A beta
// account reads "moving from beta" and owes the Beta Transition Terms too. Asked once per token,
// never on the open pages, and again whenever a call is refused for the Terms. It FAILS CLOSED: a
// check that cannot be made says so - Try again or Sign out - and the page is not drawn.
//
// TWO READS per document: accounts-api names the owed versions and their fingerprints, then this
// app reads each version's text from its own route handler. The page is only drawn when they agree.

import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const nav = vi.hoisted(() => ({ pathname: "/entities" }));
vi.mock("next/navigation", () => ({ usePathname: () => nav.pathname }));

import { TERMS_CHECK_COPY, TermsGate } from "@/components/ui/TermsGate";
import { ACCEPTANCE_COPY } from "@/components/ui/legal/AcceptancePage";
import { CONSENT_COPY, DOCUMENT_NAMES } from "@/components/ui/legal/consent";
import { VIEWER_COPY } from "@/components/ui/legal/LegalViewer";
import { mintyFetch } from "@/lib/apiClient";
import { getAuth, setAuth } from "@/lib/auth";
import { env } from "@/lib/env";
import { _resetHandoffForTests } from "@/lib/handoff";
import type { DocumentKind, LegalDocumentBody } from "@minty/shared/legal";
import { LEGAL_PATHS } from "@/lib/legal/paths";
import { _resetTermsForTests, type OwedTerms, type TermsDocument } from "@/lib/terms";

const TOKEN = "h.eyJ1c2VyX2lkIjoidTEifQ.s";
const fetchMock = vi.fn<typeof fetch>();
const navigate = vi.fn<(url: string) => void>();

const HASH: Record<string, string> = {
  terms: "a".repeat(64),
  privacy: "b".repeat(64),
  "beta-transition": "c".repeat(64),
};

const owedDoc = (kind: DocumentKind): TermsDocument => ({
  kind,
  version: "2026-11-28",
  effective_date: kind === "beta-transition" ? null : "28 November 2026",
  sha256: HASH[kind],
  show_draft_notice: false,
});

/** What accounts-api answers: the documents owed and their fingerprints. No wording. */
const OWED: OwedTerms = {
  owed: true,
  documents: [owedDoc("terms"), owedDoc("privacy")],
  is_beta: false,
  deadline: null,
  marketing: null,
  is_update: true,
  previous_version: "beta-1",
};
const BETA: OwedTerms = {
  ...OWED,
  documents: [owedDoc("beta-transition"), owedDoc("terms"), owedDoc("privacy")],
  is_beta: true,
  deadline: "31 January 2027",
  is_update: false,
  previous_version: null,
};

/** What this app holds: the wording, under the same fingerprint. */
const text = (kind: DocumentKind): LegalDocumentBody => ({
  kind,
  version: "2026-11-28",
  html: `<h1>${kind.toUpperCase()}</h1><h2>1. About this ${kind}</h2><p>The ${kind} text.</p>`,
  sha256: HASH[kind],
  effective_date: "28 November 2026",
  is_pinned: true,
  is_current: true,
  show_draft_notice: false,
});

function serve(body: unknown, status = 200) {
  fetchMock.mockResolvedValueOnce(
    new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } }),
  );
}

function page() {
  return (
    <TermsGate>
      <main>
        <h1>Select Company</h1>
        <a href="/elsewhere">Olive Shop</a>
      </main>
    </TermsGate>
  );
}

async function owe(status: OwedTerms = OWED) {
  serve(status);
  for (const d of status.documents) serve(text(d.kind));
  render(page());
  await screen.findByRole("heading", {
    name: status.is_beta ? ACCEPTANCE_COPY.betaTitle : ACCEPTANCE_COPY.updateTitle,
  });
}

const box = (name: string) => screen.getByRole("checkbox", { name: new RegExp(`^${name}`) });
const acceptButton = () => screen.getByRole("button", { name: ACCEPTANCE_COPY.accept });
/** The chevron that opens or closes a box's description (closed by default, the user 2026-12-08). */
const details = (name: string) => screen.getByRole("button", { name: `${name} details` });
/** The document names in the Terms and Privacy sentence, in order: links to the Legal centre on
 *  www (the user, 2026-12-09), and the Beta Transition Terms - not on www yet - a button. */
const documentLinks = () =>
  Array.from(document.querySelectorAll("a, button"))
    .map((el) => (el.textContent ?? "").replace(CONSENT_COPY.newTab, ""))
    .filter((name) => (Object.values(DOCUMENT_NAMES) as string[]).includes(name));
const sentBody = (i: number) =>
  JSON.parse(String(fetchMock.mock.calls[i][1]?.body)) as Record<string, unknown>;
const calledUrls = () => fetchMock.mock.calls.map(([url]) => String(url));

describe("TermsGate", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
    _resetHandoffForTests(navigate);
    _resetTermsForTests();
    setAuth(TOKEN, "", "");
    nav.pathname = "/entities";
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    _resetHandoffForTests();
  });

  it("owed: the acceptance page alone - the cat, the boxes, the names as links, Accept disabled", async () => {
    await owe();
    expect(screen.queryByText("Olive Shop")).toBeNull(); // the page behind is not drawn
    // The cat holding the Terms above the heading (the user, 2026-12-08); decorative.
    expect(document.querySelector('img[src*="minty-terms"]')).toHaveAttribute("alt", "");
    // Both descriptions start closed (the user, 2026-12-08): no sentence, no links, until the
    // chevron is clicked - and the chevron never ticks the box.
    expect(details("Terms and Privacy")).toHaveAttribute("aria-expanded", "false");
    expect(details("Marketing communications")).toHaveAttribute("aria-expanded", "false");
    expect(documentLinks()).toEqual([]);
    expect(screen.queryByText(/I agree to Minty using my name/)).toBeNull();
    await userEvent.click(details("Terms and Privacy"));
    expect(details("Terms and Privacy")).toHaveAttribute("aria-expanded", "true");
    expect(box("Terms and Privacy")).not.toBeChecked();
    expect(documentLinks()).toEqual(["Minty Terms and Conditions", "Minty Privacy Policy"]);
    await userEvent.click(details("Marketing communications"));
    expect(screen.getByText(/I agree to Minty using my name/)).toBeInTheDocument();
    expect(box("Marketing communications")).not.toBeChecked();
    await userEvent.click(details("Terms and Privacy"));
    expect(documentLinks()).toEqual([]);
    // Agree All is the tick alone, with no sentence (the user, 2026-12-08; "All" 2026-12-11).
    expect(box("Agree All")).toHaveAccessibleName("Agree All");
    // Terms and Privacy is mandatory: "(required)" to see and hear - no red * (the user,
    // 2026-12-08) - and aria-required.
    expect(screen.queryByText("*")).toBeNull();
    expect(screen.getByText("(required)")).toBeInTheDocument();
    expect(box("Terms and Privacy")).toHaveAccessibleName(/^Terms and Privacy ?\(required\)/); // jsdom drops the space
    expect(box("Terms and Privacy")).toHaveAttribute("aria-required", "true");
    expect(box("Marketing communications")).not.toHaveAttribute("aria-required");
    expect(acceptButton()).toBeDisabled();
    // No "Tick Terms and Privacy to continue." line under it (the user, 2026-12-08).
    expect(screen.queryByText(/to continue\./)).toBeNull();
    expect(box("Marketing communications")).not.toBeChecked();
    expect(calledUrls()).toEqual([
      expect.stringContaining("/api/me/terms"),
      "/api/legal/terms/2026-11-28",
      "/api/legal/privacy/2026-11-28",
    ]);
  });

  it("Terms and Privacy alone: every owed document recorded, marketing No, and the page comes back", async () => {
    await owe();
    await userEvent.click(box("Terms and Privacy"));
    expect(acceptButton()).toBeEnabled();
    serve({ ok: true });
    await userEvent.click(acceptButton());
    expect(await screen.findByText("Olive Shop")).toBeInTheDocument();
    expect(sentBody(3)).toEqual({
      accepted: true,
      documents: {
        terms: { version: "2026-11-28", sha256: HASH.terms },
        privacy: { version: "2026-11-28", sha256: HASH.privacy },
      },
      marketing: false,
    });
  });

  it("Agree All ticks both boxes, and sends marketing Yes; unticking it unticks both", async () => {
    await owe();
    await userEvent.click(box("Agree All"));
    expect(box("Terms and Privacy")).toBeChecked();
    expect(box("Marketing communications")).toBeChecked();
    await userEvent.click(box("Agree All"));
    expect(box("Terms and Privacy")).not.toBeChecked();
    expect(acceptButton()).toBeDisabled();
    await userEvent.click(box("Agree All"));
    serve({ ok: true });
    await userEvent.click(acceptButton());
    await screen.findByText("Olive Shop");
    expect(sentBody(3).marketing).toBe(true);
  });

  it("nothing starts ticked, whatever the person chose before (the user, 2026-12-11)", async () => {
    await owe({ ...OWED, marketing: true });
    expect(box("Marketing communications")).not.toBeChecked();
    expect(box("Agree All")).not.toBeChecked();
  });

  it("a beta account: moving from beta, the Beta Transition Terms first, and the deadline line", async () => {
    await owe(BETA);
    await userEvent.click(details("Terms and Privacy"));
    expect(documentLinks()).toEqual([
      "Beta Transition Terms",
      "Minty Terms and Conditions",
      "Minty Privacy Policy",
    ]);
    expect(screen.getByText(ACCEPTANCE_COPY.deadline("31 January 2027"))).toBeInTheDocument();
    // The sentence reads whole around its links.
    // (Each www link also carries "(opens in a new tab)" for screen readers.)
    expect(
      (box("Terms and Privacy").closest("label")?.textContent ?? "").replaceAll(
        CONSENT_COPY.newTab,
        "",
      ),
    ).toMatch(/I accept the Beta Transition Terms and Minty Terms and Conditions, and acknowledge/);
    await userEvent.click(box("Terms and Privacy"));
    serve({ ok: true });
    await userEvent.click(acceptButton());
    await screen.findByText("Olive Shop");
    expect(Object.keys(sentBody(4).documents as object)).toEqual([
      "beta-transition",
      "terms",
      "privacy",
    ]);
  });

  it("no deadline set: no deadline line", async () => {
    await owe({ ...BETA, deadline: null });
    expect(screen.queryByText(/Please complete your transition/)).toBeNull();
  });

  it("the Terms and the Privacy Policy open the Legal centre on www in a new tab, never ticking", async () => {
    // minty-web has no T&C page of its own (the user, 2026-12-09).
    await owe();
    await userEvent.click(details("Terms and Privacy"));
    const terms = screen.getByRole("link", { name: /^Minty Terms and Conditions/ });
    const privacy = screen.getByRole("link", { name: /^Minty Privacy Policy/ });
    expect(terms).toHaveAttribute("href", LEGAL_PATHS.terms);
    expect(privacy).toHaveAttribute("href", LEGAL_PATHS.privacy);
    for (const link of [terms, privacy]) {
      expect(link).toHaveAttribute("target", "_blank");
      expect(link.getAttribute("rel")).toContain("noopener");
      expect(link).toHaveAccessibleName(expect.stringContaining("opens in a new tab"));
    }
    terms.addEventListener("click", (e) => e.preventDefault()); // jsdom cannot open a tab
    await userEvent.click(terms);
    expect(box("Terms and Privacy")).not.toBeChecked(); // a link never ticks the box
    expect(screen.queryByRole("dialog")).toBeNull(); // and minty-web shows no copy of its own
  });

  it("the Beta Transition Terms, not on www yet, open the in-app viewer without ticking; closing keeps the ticks", async () => {
    await owe(BETA);
    await userEvent.click(details("Terms and Privacy"));
    await userEvent.click(screen.getByRole("button", { name: "Beta Transition Terms" }));
    await screen.findByRole("dialog", { name: "Beta Transition Terms" });
    expect(box("Terms and Privacy")).not.toBeChecked(); // the name never ticks the box
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await userEvent.click(box("Terms and Privacy"));
    await userEvent.click(screen.getByRole("button", { name: "Beta Transition Terms" }));
    const viewer = await screen.findByRole("dialog", { name: "Beta Transition Terms" });
    expect(within(viewer).getByText("The beta-transition text.")).toBeInTheDocument();
    expect(within(viewer).getByText(/2026-11-28/)).toBeInTheDocument();
    expect(within(viewer).getByText(new RegExp(HASH["beta-transition"]))).toBeInTheDocument();
    await userEvent.click(
      within(viewer).getByRole("button", { name: new RegExp(VIEWER_COPY.close) }),
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(box("Terms and Privacy")).toBeChecked();
  });

  it("409 - a document changed while it sat open: they are read again, unticked", async () => {
    await owe();
    await userEvent.click(box("Terms and Privacy"));
    serve({ error: "version_changed" }, 409);
    // a new Privacy Policy went live meanwhile
    serve({
      ...OWED,
      documents: [owedDoc("terms"), { ...owedDoc("privacy"), version: "2026-12-15" }],
    });
    serve(text("terms"));
    serve({ ...text("privacy"), version: "2026-12-15" });
    await userEvent.click(acceptButton());
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(7));
    expect(calledUrls()[6]).toBe("/api/legal/privacy/2026-12-15");
    await waitFor(() => expect(box("Terms and Privacy")).not.toBeChecked());
  });

  it("a failed save says so, grants nothing, and Accept can be tried again", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    await owe();
    await userEvent.click(box("Terms and Privacy"));
    serve({ error: "Could not record your agreement. Please try again." }, 500);
    await userEvent.click(acceptButton());
    expect(await screen.findByRole("alert")).toHaveTextContent(ACCEPTANCE_COPY.failed);
    expect(screen.queryByText("Olive Shop")).toBeNull();
    expect(acceptButton()).toBeEnabled();
  });

  it("Cancel logs out - nothing is recorded", async () => {
    await owe();
    const submit = vi.spyOn(HTMLFormElement.prototype, "submit").mockImplementation(() => {});
    // "Cancel", the user's word (2026-12-08; was "Not now").
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(submit).toHaveBeenCalledTimes(1);
    expect((submit.mock.contexts[0] as HTMLFormElement).getAttribute("action")).toBe(
      `${env.ACCOUNTS_API_URL}/logout`,
    );
    expect(calledUrls().some((u) => u.includes("/accept"))).toBe(false);
  });

  it("nothing owed: the page as it is, one call, and this token is not asked again", async () => {
    serve({ owed: false });
    render(page());
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(screen.getByRole("heading", { name: "Select Company" })).toBeInTheDocument();

    render(page());
    await new Promise((r) => setTimeout(r, 20));
    expect(fetchMock).toHaveBeenCalledTimes(1); // no document fetched when none is owed
  });

  it.each(["/landing", "/maintenance", "/terms", "/privacy/2026-11-28", "/cookies"])(
    "asks nothing on %s",
    async (path) => {
      nav.pathname = path;
      render(page());
      await new Promise((r) => setTimeout(r, 20));
      expect(fetchMock).not.toHaveBeenCalled();
    },
  );

  it("asks once the landing has stored a token and moved on without a reload", async () => {
    document.cookie = "minty_token=;path=/;max-age=0";
    nav.pathname = "/landing";
    const { rerender } = render(page());
    await new Promise((r) => setTimeout(r, 20));
    expect(fetchMock).not.toHaveBeenCalled();

    setAuth(TOKEN, "", "");
    nav.pathname = "/entities";
    serve(OWED);
    serve(text("terms"));
    serve(text("privacy"));
    rerender(page());
    expect(
      await screen.findByRole("heading", { name: ACCEPTANCE_COPY.updateTitle }),
    ).toBeInTheDocument();
  });

  it.each([
    [
      "the check cannot reach accounts-api",
      () => fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch")),
    ],
    [
      "accounts-api fails",
      () => serve({ error: "The Terms didn't load. Mind trying again?" }, 500),
    ],
    ["the answer makes no sense", () => serve({ status: "ok" })],
    [
      "an answer from before the rework, with no list of documents",
      () => serve({ owed: true, document: owedDoc("terms") }),
    ],
    [
      "accounts-api names a version this app does not hold",
      () => {
        serve({ ...OWED, documents: [{ ...owedDoc("terms"), version: "beta-99" }] });
        serve({ error: "No such document." }, 404);
      },
    ],
    [
      "the fingerprints disagree - the two are deployed out of step",
      () => {
        serve(OWED);
        serve(text("terms"));
        serve({ ...text("privacy"), sha256: "f".repeat(64) });
      },
    ],
  ])("fails closed, loudly, when %s", async (_why, answer) => {
    const loud = vi.spyOn(console, "error").mockImplementation(() => {});
    answer();
    render(page());
    const dialog = await screen.findByRole("dialog", { name: TERMS_CHECK_COPY.title });
    expect(loud).toHaveBeenCalled();
    expect(String(loud.mock.calls[0][0])).toContain("NOT drawn");
    expect(within(dialog).getByText(TERMS_CHECK_COPY.text)).toBeInTheDocument();
    expect(screen.queryByText("Olive Shop")).toBeNull();
  });

  it("Try again asks again, and the page comes back once nothing is owed", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    render(page());
    await screen.findByRole("dialog", { name: TERMS_CHECK_COPY.title });
    serve({ owed: false });
    await userEvent.click(screen.getByRole("button", { name: TERMS_CHECK_COPY.retry }));
    expect(await screen.findByText("Olive Shop")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("Sign out from the failed check logs out", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    render(page());
    await screen.findByRole("dialog", { name: TERMS_CHECK_COPY.title });
    const submit = vi.spyOn(HTMLFormElement.prototype, "submit").mockImplementation(() => {});
    await userEvent.click(screen.getByRole("button", { name: TERMS_CHECK_COPY.signOut }));
    expect(submit).toHaveBeenCalledTimes(1);
    expect((submit.mock.contexts[0] as HTMLFormElement).getAttribute("action")).toBe(
      `${env.ACCOUNTS_API_URL}/logout`,
    );
    expect(getAuth()).toBeNull();
  });

  it("a call refused for the Terms asks again, even after nothing was owed", async () => {
    serve({ owed: false });
    render(page());
    expect(await screen.findByText("Olive Shop")).toBeInTheDocument();

    // e.g. a new version went live while the page sat open: any hub call now answers 403
    serve({ error: "Accept Minty's terms to continue.", code: "terms_acceptance_required" }, 403);
    serve(OWED);
    serve(text("terms"));
    serve(text("privacy"));
    await expect(mintyFetch("/api/me/profile")).rejects.toMatchObject({ status: 403 });
    expect(
      await screen.findByRole("heading", { name: ACCEPTANCE_COPY.updateTitle }),
    ).toBeInTheDocument();
    expect(screen.queryByText("Olive Shop")).toBeNull();
    expect(navigate).not.toHaveBeenCalled(); // the page, not a hand-off
  });
});
