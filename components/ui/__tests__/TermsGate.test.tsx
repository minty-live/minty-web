// The Terms & Conditions gate over every page: owed, the page is inert behind a panel that
// cannot be dismissed - Accept records the version on screen and the page comes back, Cancel logs
// out; the tick box waits for the end of the document; a 409 reads the Terms again. Asked once
// per token, never on the open pages, and again whenever a call is refused for the Terms. It
// FAILS CLOSED (the T&C rework, 2026-12-02): a check that cannot be made says so - Try again or
// Sign out - and the page is not drawn.
//
// TWO READS since the documents moved here (2026-10-12): Flask names the owed version and its
// fingerprint, then this app reads that version's text from its own route handler. The panel is
// only drawn when the two agree - the mismatch cases at the foot of this file are the point.

import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const nav = vi.hoisted(() => ({ pathname: "/entities" }));
vi.mock("next/navigation", () => ({ usePathname: () => nav.pathname }));

import { TERMS_CHECK_COPY, TermsGate } from "@/components/ui/TermsGate";
import { mintyFetch } from "@/lib/apiClient";
import { TERMS_COPY } from "@/components/ui/TermsModal";
import { getAuth, setAuth } from "@/lib/auth";
import { env } from "@/lib/env";
import { _resetHandoffForTests } from "@/lib/handoff";
import type { LegalDocumentBody } from "@/lib/legal/document";
import { _resetTermsForTests, type OwedTerms } from "@/lib/terms";

const TOKEN = "h.eyJ1c2VyX2lkIjoidTEifQ.s";
const fetchMock = vi.fn<typeof fetch>();
const navigate = vi.fn<(url: string) => void>();

const HASH = "c90a335ed1b5b8cf5d8f5dc6702117418878594053ef3c0720b7816182c7c438";

/** What Flask answers: the version owed and the fingerprint it will record. No wording. */
const OWED: OwedTerms = {
  owed: true,
  document: {
    version: "beta-1",
    effective_date: "18 September 2026",
    sha256: HASH,
    show_draft_notice: true,
  },
  is_update: false,
  previous_version: null,
};

/** What this app holds: the wording, under that same fingerprint. */
const DOCUMENT: LegalDocumentBody = {
  kind: "terms",
  version: "beta-1",
  html: "<h2>1. Who we are</h2><p>Olive &amp; Vine runs Minty.</p>",
  sha256: HASH,
  effective_date: "18 September 2026",
  is_pinned: false,
  is_current: true,
  show_draft_notice: true,
};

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

async function owed(terms: OwedTerms = OWED, document: LegalDocumentBody = DOCUMENT) {
  serve(terms);
  serve(document);
  const view = render(page());
  const dialog = await screen.findByRole("dialog", { name: TERMS_COPY.title });
  return { ...view, panel: within(dialog), dialog };
}

const tickBox = () => screen.getByRole("checkbox");
const acceptButton = () => screen.getByRole("button", { name: TERMS_COPY.accept });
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

  it("owed: the panel over the page, and the page behind out of reach", async () => {
    const { panel, container } = await owed();

    // Flask for the version (bearer), then this app for that version's text (same origin).
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toBe(`${env.ACCOUNTS_API_URL}/api/me/terms`);
    expect(new Headers(init?.headers).get("Authorization")).toBe(`Bearer ${TOKEN}`);
    const [docUrl, docInit] = fetchMock.mock.calls[1];
    expect(String(docUrl)).toBe("/api/legal/terms/beta-1");
    expect(new Headers(docInit?.headers).get("Authorization")).toBeNull();

    expect(panel.getByText(TERMS_COPY.lead)).toBeInTheDocument();
    expect(panel.getByText(/This wording is not final/)).toBeInTheDocument();
    expect(panel.getByText("Last updated: 18 September 2026")).toBeInTheDocument();
    const doc = panel.getByRole("region", { name: "The Terms & Conditions" });
    expect(within(doc).getByRole("heading", { name: "1. Who we are" })).toBeInTheDocument();
    expect(within(doc).getByText("Olive & Vine runs Minty.")).toBeInTheDocument();

    // Every legal link opens the Legal centre on www.dailyminty.com, never a page of this app
    // (the user, 2026-12-01).
    for (const [name, path] of [
      ["Terms & Conditions", "https://www.dailyminty.com/legal/terms"],
      ["Privacy Policy", "https://www.dailyminty.com/legal/privacy"],
    ]) {
      const link = panel.getByRole("link", { name });
      expect(link).toHaveAttribute("href", path);
      expect(link).toHaveAttribute("target", "_blank");
    }
    expect(tickBox()).not.toBeChecked();
    expect(acceptButton()).toBeDisabled();

    // the page behind is not drawn at all (2026-12-02): its calls are refused until they accept
    expect(screen.queryByText("Olive Shop")).toBeNull();
    expect(container.querySelector("main")).toBeNull();
  });

  it("not dismissible: Escape does nothing, and focus stays inside it", async () => {
    const { dialog } = await owed();
    await waitFor(() => expect(dialog).toHaveFocus());
    await userEvent.keyboard("{Escape}");
    expect(screen.getByRole("dialog", { name: TERMS_COPY.title })).toBeInTheDocument();

    // backwards from the start comes round to the last control, forwards from it to the first
    await userEvent.tab({ shift: true });
    expect(screen.getByRole("button", { name: TERMS_COPY.cancel })).toHaveFocus();
    await userEvent.tab();
    expect(screen.getByRole("region", { name: "The Terms & Conditions" })).toHaveFocus();
  });

  it("Accept & Continue: once ticked, it records the version AND the fingerprint on screen", async () => {
    await owed();
    await waitFor(() => expect(tickBox()).toBeEnabled()); // jsdom's document does not scroll
    await userEvent.click(tickBox());
    expect(acceptButton()).toBeEnabled();

    serve({ ok: true, terms_version: "beta-1" });
    await userEvent.click(acceptButton());

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    const [url, init] = fetchMock.mock.calls[2];
    expect(String(url)).toBe(`${env.ACCOUNTS_API_URL}/api/me/terms/accept`);
    expect(init?.method).toBe("POST");
    // The hash of what was shown rides along: Flask compares it to its manifest and refuses a
    // mismatch. It is never the hash Flask stores.
    expect(JSON.parse(String(init?.body))).toEqual({
      accepted: true,
      terms_version: "beta-1",
      document_hash: HASH,
    });
    expect(screen.getByRole("heading", { name: "Select Company" })).toBeInTheDocument();
    expect(navigate).not.toHaveBeenCalled(); // they stay on the page they are on

    // and this token is not asked again on the next page
    nav.pathname = "/subscription";
    render(page());
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("the tick box waits until the document has been read to its end", async () => {
    let top = 0;
    const onDoc = (el: Element, doc: number, other: number) =>
      el.getAttribute("role") === "region" ? doc : other;
    vi.spyOn(Element.prototype, "scrollHeight", "get").mockImplementation(function (this: Element) {
      return onDoc(this, 1000, 0);
    });
    vi.spyOn(Element.prototype, "clientHeight", "get").mockImplementation(function (this: Element) {
      return onDoc(this, 400, 0);
    });
    vi.spyOn(Element.prototype, "scrollTop", "get").mockImplementation(() => top);

    await owed();
    const doc = screen.getByRole("region", { name: "The Terms & Conditions" });
    // locked, and a screen reader is told why
    await new Promise((r) => setTimeout(r, 20));
    expect(tickBox()).toBeDisabled();
    expect(tickBox()).toHaveAccessibleDescription(TERMS_COPY.scrollHint);

    top = 300;
    fireEvent.scroll(doc);
    expect(tickBox()).toBeDisabled();

    top = 597; // within the 4 px of the end
    fireEvent.scroll(doc);
    await waitFor(() => expect(tickBox()).toBeEnabled());
    expect(tickBox()).not.toHaveAccessibleDescription(TERMS_COPY.scrollHint);
  });

  it("409 - the Terms changed while it sat open: they are read again, unticked", async () => {
    await owed();
    await waitFor(() => expect(tickBox()).toBeEnabled());
    await userEvent.click(tickBox());

    const beta2 = "b".repeat(64);
    serve({ error: "version_changed", terms_version: "beta-2" }, 409);
    serve({ ...OWED, document: { ...OWED.document, version: "beta-2", sha256: beta2 } });
    serve({ ...DOCUMENT, version: "beta-2", sha256: beta2, html: "<p>New wording.</p>" });
    await userEvent.click(acceptButton());

    expect(await screen.findByText("New wording.")).toBeInTheDocument();
    expect(tickBox()).not.toBeChecked();
    expect(calledUrls().slice(3)).toEqual([
      `${env.ACCOUNTS_API_URL}/api/me/terms`,
      "/api/legal/terms/beta-2",
    ]);
  });

  it("a refusal is said in the panel, and Accept can be tried again", async () => {
    await owed();
    await waitFor(() => expect(tickBox()).toBeEnabled());
    await userEvent.click(tickBox());

    serve({ error: "Could not record your agreement. Please try again." }, 500);
    await userEvent.click(acceptButton());
    expect(
      await screen.findByText("Could not record your agreement. Please try again."),
    ).toBeInTheDocument();
    expect(acceptButton()).toBeEnabled();

    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    await userEvent.click(acceptButton());
    expect(await screen.findByText(TERMS_COPY.unreachable)).toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: TERMS_COPY.title })).toBeInTheDocument();
  });

  it("Cancel logs out - someone who will not agree has nowhere else to go", async () => {
    await owed();
    const submit = vi.spyOn(HTMLFormElement.prototype, "submit").mockImplementation(() => {});
    await userEvent.click(screen.getByRole("button", { name: TERMS_COPY.cancel }));
    // a POST (Minty's /logout answers a GET with 405), never a navigation
    expect(submit).toHaveBeenCalledTimes(1);
    const form = submit.mock.contexts[0] as HTMLFormElement;
    expect(form.getAttribute("method")).toBe("POST");
    expect(form.getAttribute("action")).toBe(`${env.ACCOUNTS_API_URL}/logout`);
    expect(navigate).not.toHaveBeenCalled();
    expect(getAuth()).toBeNull();
  });

  it("an update says the Terms changed, and shows only the latest version", async () => {
    const { panel } = await owed({ ...OWED, is_update: true, previous_version: "beta-0" });
    expect(panel.getByText(TERMS_COPY.updateLead)).toBeInTheDocument();
    // No "you agreed to version X" note, and no way to open an older version (2026-12-01).
    expect(panel.queryByText(/beta-0/)).toBeNull();
    expect(panel.queryByText(/previously agreed/)).toBeNull();
    expect(panel.queryByRole("link", { name: "here" })).toBeNull();
    // The only links are the Legal centre's.
    for (const link of panel.getAllByRole("link")) {
      expect(link.getAttribute("href")).toMatch(/^https:\/\/www\.dailyminty\.com\/legal\//);
    }
  });

  it("nothing owed: the page as it is, one call, and this token is not asked again", async () => {
    serve({ owed: false });
    render(page());
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole("dialog")).toBeNull();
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
    serve(DOCUMENT);
    rerender(page());
    expect(await screen.findByRole("dialog", { name: TERMS_COPY.title })).toBeInTheDocument();
  });

  it.each([
    [
      "the check cannot reach Flask",
      () => fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch")),
    ],
    ["Flask fails", () => serve({ error: "The Terms didn't load. Mind trying again?" }, 500)],
    ["the answer makes no sense", () => serve({ status: "ok" })],
    [
      "Flask names a version this app does not hold",
      () => {
        serve({ ...OWED, document: { ...OWED.document, version: "beta-99" } });
        serve({ error: "No such document." }, 404);
      },
    ],
    [
      "the fingerprints disagree - the two are deployed out of step",
      () => {
        serve(OWED);
        serve({ ...DOCUMENT, sha256: "f".repeat(64) });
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
    const form = submit.mock.contexts[0] as HTMLFormElement;
    expect(form.getAttribute("action")).toBe(`${env.ACCOUNTS_API_URL}/logout`);
    expect(getAuth()).toBeNull();
  });

  it("a call refused for the Terms asks again, even after nothing was owed", async () => {
    serve({ owed: false });
    render(page());
    expect(await screen.findByText("Olive Shop")).toBeInTheDocument();

    // e.g. a new version went live while the page sat open: any hub call now answers 403
    serve({ error: "Accept Minty's terms to continue.", code: "terms_acceptance_required" }, 403);
    serve(OWED);
    serve(DOCUMENT);
    await expect(mintyFetch("/api/me/profile")).rejects.toMatchObject({ status: 403 });
    expect(await screen.findByRole("dialog", { name: TERMS_COPY.title })).toBeInTheDocument();
    expect(screen.queryByText("Olive Shop")).toBeNull();
    expect(navigate).not.toHaveBeenCalled(); // the panel, not a hand-off
  });
});
