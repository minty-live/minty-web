/**
 * The documents and their fingerprints - a port of Minty's `tests/test_legal_documents.py`, which
 * came here with the documents (2026-10-12).
 *
 * The fingerprint tests are the point of this file. A `terms_consent` row stores the SHA-256 of
 * the wording the person saw, and Flask now holds that hash in a text-free manifest
 * (`Minty/legal/registry.py`) because it has no copy of the file. So THIS suite is the only thing
 * that notices a published document being edited in place - after which every consent row
 * pointing at it is unverifiable. If `c90a335e…` below ever has to change to make this pass,
 * something is wrong: a wording change is a NEW file (`beta-2.md`), never an edit.
 *
 * The frozen literal must stay equal to Flask's `MANIFEST` entry for `terms/beta-1`. The stack
 * e2e job compares the two running services; this is the earlier, cheaper half of that check.
 */

import { afterEach, describe, expect, it, vi } from "vitest";

import { BETA_TRANSITION, COOKIES, PRIVACY, TERMS } from "@/lib/legal/document";
import {
  allVersions,
  currentVersion,
  fingerprint,
  getCurrent,
  getDocument,
  getSource,
  normalise,
  verifyPinnedHashes,
} from "@/lib/legal/registry.server";

/** Flask's `MANIFEST[(TERMS, "beta-1")]["sha256"]`. Pinned 2026-09-18. */
const TERMS_BETA_1_SHA256 = "c90a335ed1b5b8cf5d8f5dc6702117418878594053ef3c0720b7816182c7c438";

/** The 28 Nov 2026 documents (Daily Minty Limited), pinned 2026-12-01. */
const PINNED_2026_11_28 = {
  [TERMS]: "e2d5e2606a42e3aba2e7f9c2aac9c8da2ac342e712039ec70cf305dec9de0cf7",
  [PRIVACY]: "7cbb14ef7bc71e70aad7fd45af40cde50298939a1b0be8b5835cdf5c3fbad034",
  [COOKIES]: "c9c9df5c9afb0a48c11973ae782d999727c524440757ee1e70cf3d626d6f1b09",
} as const;

/** The Beta Transition Terms of 28 Nov 2026, converted from the owner's Word file and pinned
 *  2026-12-02 (T&C rework slice 5). Nobody is asked for them yet. */
const BETA_TRANSITION_2026_11_28 =
  "29c84922fc9a87d1c2b0427d550e27c02483ec25399b8a486984fa2705e648fe";

describe("the registry", () => {
  it("has a file behind the version the app advertises (terms)", () => {
    // Without this `/terms` 404s and the gate panel has nothing to show - the lock-out the
    // runbook describes.
    expect(getCurrent(TERMS)).not.toBeNull();
  });

  it("has a file behind the version the app advertises (privacy)", () => {
    expect(getCurrent(PRIVACY)).not.toBeNull();
  });

  it("has a file behind the version the app advertises (cookies)", () => {
    expect(getCurrent(COOKIES)).not.toBeNull();
  });

  it("shows the 28 Nov 2026 documents as current (T&C rework, phase 1)", () => {
    for (const kind of [TERMS, PRIVACY, COOKIES] as const) {
      expect(currentVersion(kind)).toBe("2026-11-28");
      const document = getCurrent(kind)!;
      expect(document.is_current).toBe(true);
      expect(document.effective_date).toBe("28 November 2026");
      expect(document.sha256).toBe(PINNED_2026_11_28[kind]);
      expect(document.is_pinned).toBe(true);
      // Operated by Daily Minty Limited - never the old operator or address.
      const source = getSource(kind, "2026-11-28")!;
      expect(source).toContain("Daily Minty Limited");
      expect(source).not.toMatch(/Olive|K11|728 King/i);
    }
    // beta-1 stays readable, archived: accounts-api still asks people to agree to it.
    expect(getDocument(TERMS, "beta-1")!.is_current).toBe(false);
  });

  it("holds the Beta Transition Terms of 28 Nov 2026, pinned, with no date written in", () => {
    expect(currentVersion(BETA_TRANSITION)).toBe("2026-11-28");
    const document = getCurrent(BETA_TRANSITION)!;
    expect(document.kind).toBe(BETA_TRANSITION);
    expect(document.sha256).toBe(BETA_TRANSITION_2026_11_28);
    expect(document.is_pinned).toBe(true);
    expect(document.show_draft_notice).toBe(false);
    // The effective date is a setting, never written into the text (the plan's g.5): the Word
    // file's "[INSERT EFFECTIVE DATE]" line is left out, and the registry records no date.
    expect(document.effective_date).toBeNull();
    const source = getSource(BETA_TRANSITION, "2026-11-28")!;
    expect(source).not.toMatch(/\[INSERT|Effective date/i);
    expect(source).toContain("Daily Minty Limited");
    expect(source).toContain("hello@dailyminty.com");
    expect(source).not.toMatch(/Olive|K11|728 King/i);
  });

  it("fingerprints to 64 hex characters - the width of terms_consent.document_hash", () => {
    const sha256 = getCurrent(TERMS)!.sha256;
    expect(sha256).toMatch(/^[0-9a-f]{64}$/);
  });

  it("hashes CRLF and LF identically", () => {
    // Without this, a Windows checkout with core.autocrlf writes consent rows that look
    // tampered with when read on the Linux host, and vice versa.
    expect(fingerprint(normalise("# Title\n\nA line.\n"))).toBe(
      fingerprint(normalise("# Title\r\n\r\nA line.\r\n")),
    );
  });

  it("changes the fingerprint when one letter changes", () => {
    // The whole point of storing a hash - it proves the wording, not just the name.
    expect(fingerprint(normalise("The cap is HKD100."))).not.toBe(
      fingerprint(normalise("The cap is HKD200.")),
    );
  });

  it("reports only the unpinned privacy draft as a problem", () => {
    // A mismatch or a missing live file would appear here too. Privacy is a placeholder on
    // purpose (runbook open decision #1), so it is the one expected line.
    expect(verifyPinnedHashes()).toEqual([
      "privacy/beta-1: UNPINNED (draft) - pin it before anyone agrees to it in production",
    ]);
  });

  describe("the draft banner follows APP_ENV alone (owner, 2026-11-20)", () => {
    afterEach(() => {
      vi.unstubAllEnvs();
      vi.resetModules();
    });

    async function privacyDraftWith(appEnv: string | undefined, legacySwitch: string) {
      vi.resetModules();
      vi.stubEnv("APP_ENV", appEnv);
      vi.stubEnv("LEGAL_SHOW_DRAFT_BANNER", legacySwitch); // the old switch: ignored
      const registry = await import("@/lib/legal/registry.server");
      return registry.getDocument(PRIVACY, "beta-1")!;
    }

    it.each([
      ["development", "0", true],
      [" Development ", "0", true],
      ["production", "1", false],
      ["", "1", false],
      [undefined, "1", false],
    ])("APP_ENV=%j shows the unpinned draft's banner: %s", async (appEnv, legacy, shown) => {
      const draft = await privacyDraftWith(appEnv, legacy);
      expect(draft.is_pinned).toBe(false);
      expect(draft.show_draft_notice).toBe(shown);
    });
  });

  it("keeps terms/beta-1 pinned, final and byte-for-byte what Minty pinned", () => {
    const document = getDocument(TERMS, "beta-1")!;
    expect(document.sha256).toBe(TERMS_BETA_1_SHA256);
    expect(document.is_pinned).toBe(true);
    expect(document.show_draft_notice).toBe(false);
    expect(document.effective_date).toBe("18 September 2026");
    const source = getSource(TERMS, "beta-1")!;
    for (const blank of ["[DATE]", "[INSERT EMAIL]", "[INSERT ADDRESS]"]) {
      expect(source).not.toContain(blank);
    }
    expect(source).toContain("hello@dailyminty.com");
  });

  it.each([
    // Guards the docx -> markdown conversion, and the renderer: a conversion that silently drops
    // clauses is the failure mode worth catching. beta-1 has 23 numbered sections and 106
    // bullets; the 28 Nov documents' counts equal their Word files' last clause number and list
    // paragraphs (checked at conversion, 2026-12-01).
    [TERMS, "beta-1", 23, 106],
    [TERMS, "2026-11-28", 29, 88],
    [PRIVACY, "2026-11-28", 21, 159],
    [COOKIES, "2026-11-28", 9, 39],
    [BETA_TRANSITION, "2026-11-28", 8, 26],
  ] as const)("renders every section and bullet of %s %s", (kind, version, sections, bullets) => {
    const html = getDocument(kind, version)!.html;
    expect((html.match(/<h2>/g) ?? []).length).toBe(sections);
    expect((html.match(/<li>/g) ?? []).length).toBe(bullets);
  });

  it("lists every version of a kind", () => {
    expect(allVersions(TERMS)).toEqual(["2026-11-28", "beta-1"]);
    expect(allVersions(PRIVACY)).toEqual(["2026-11-28", "beta-1"]);
    expect(allVersions(COOKIES)).toEqual(["2026-11-28"]);
    expect(allVersions(BETA_TRANSITION)).toEqual(["2026-11-28"]);
  });

  it("publishes the Terms and the Privacy Policy in pairs", () => {
    // Each Terms version has a Privacy Policy of the same name: they are published, and asked
    // for, together.
    for (const version of allVersions(TERMS)) {
      expect(getDocument(PRIVACY, version)).not.toBeNull();
    }
  });

  it("marks an unknown version as missing rather than inventing one", () => {
    expect(getDocument(TERMS, "beta-99")).toBeNull();
  });
});
