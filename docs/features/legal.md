# The legal documents — Terms and Conditions, Privacy Policy, Cookie Policy

**This app owns them since 2026-10-12.** The `.md` files, the renderer, the public pages and the
fingerprints all live here; Minty (Flask) keeps the consent **record** and still names the live
version. The invariant the split turns on:

> **Flask names the version. This app supplies the text.**

Minty's half is `Minty/docs/features/legal-terms.md`. What moved, and why: Flask had the
documents, a Markdown renderer, `/legal/terms` + `/legal/privacy` pages and a second acceptance
screen at `/legal/accept` built from `templates/legal/` — a parallel copy of the panel this app
had drawn since 2026-09-29. All of that is gone from Flask.

## Where everything is

```
lib/legal/documents/terms/beta-1.md      the beta Terms of Use (Olive and Vine; pinned, archived)
lib/legal/documents/terms/2026-11-28.md  the Terms and Conditions (Daily Minty Limited) - live
lib/legal/documents/privacy/beta-1.md    the old Privacy placeholder (unpinned, archived)
lib/legal/documents/privacy/2026-11-28.md the Privacy Policy - live
lib/legal/documents/cookies/2026-11-28.md the Cookie Policy - live; read only, never agreed to
lib/legal/documents/beta-transition/2026-11-28.md the Beta Transition Terms - held, nobody asked yet
lib/legal/registry.server.ts             versions, effective dates, pinned fingerprints. SERVER ONLY
lib/legal/render.ts                      the four-construct Markdown -> HTML renderer (escapes first)
lib/legal/document.ts                    the types - client-safe
lib/legal/paths.ts                       LEGAL_PATHS - every link to a document
lib/legal/client.ts                      reading one from a client component
app/api/legal/[kind]/[version]/route.ts  the document as JSON, STATIC (built from the .md)
components/ui/LegalDocumentPage.tsx      what those six pages render
```

## The rules

- **A published version is never edited.** A change of any kind — even a typo — is a new file
  (`beta-2.md`), never an edit, or every `terms_consent` row pointing at it looks tampered with.
  Old versions are never deleted: a person's consent names the version they read, and its file
  must still hold those words. No page shows an old version (2026-12-01): only the latest is shown.
- **The normalised text is what is hashed and shown**: CRLF → LF, stripped, one trailing newline.
  That is part of the fingerprint's definition, so a Windows checkout still produces the pinned
  hash. `.prettierignore` excludes `lib/legal/documents` — a reformat would change the hash.
- **Pinning asserts the wording is final.** `terms/beta-1` has been pinned since 2026-09-18 to
  `c90a335e…`; `privacy/beta-1` is deliberately unpinned and shows the draft notice. The 28 Nov
  2026 Terms, Privacy and Cookie Policies (Daily Minty Limited) were converted from the owner's
  Word files on 2026-12-01, every character checked against them, and pinned the same day.
  Nobody has agreed to them yet, so until a consent row names one, a correction may still replace
  the file and its pin together. `terms/2026-11-28` was corrected that way on 2026-12-08 (owner,
  dev period): the owner's final draft added the Subscriber (its definition in 1, four paragraphs
  in 4), re-pinned `e2d5e260…` in both registries. Test acceptances recorded before then keep the
  old fingerprint and are not asked again (owed = by version).
- **The renderer escapes before applying markup**, and understands only `# `, `## `, `- ` and
  `**bold**`. That is the whole reason `LegalViewer` (`components/ui/legal/`) may use
  `dangerouslySetInnerHTML`. Do not reorder the two steps and do not reach for a Markdown
  library, which would pass raw HTML through. Its output is byte-identical to the markup Flask
  served until the move.
- **`registry.server.ts` must never reach a client component** — it opens files.
  `lib/legal/__tests__/serverOnly.test.ts` holds that line; a client component reads a document
  through `lib/legal/client.ts`.

## The pages

**This app shows no legal pages, and only the latest version is ever shown (the user,
2026-12-01).** There is no `/terms`, `/privacy`, `/cookies` and no `/<kind>/<version>` page (all
404, no redirects); Flask's `/legal/terms` and `/legal/privacy` are gone too. The documents are read
only in the Legal centre on www.dailyminty.com, which reads this app's text from
`/api/legal/<kind>/current` - one copy of every word - and prints the fingerprint at the foot.

**Every legal link opens the Legal centre ("all links should be in dailyminty.com. remove the
my.dailyminty links").** `LEGAL_PATHS.terms`, `.privacy` and `.cookies` are
`https://www.dailyminty.com/legal/terms`, `/legal/privacy` and `/legal/cookies` (`lib/legal/paths.ts`,
`LEGAL_CENTRE`). The sign-up tick box and the Terms gate panel link there. On an update the panel
says the Terms changed (`TERMS_COPY.updateLead`) but no longer names the version agreed before or
links to it. Old versions stay as files and in the JSON route: a consent row names a version and
its fingerprint.

**Everyone is asked for the 28 Nov 2026 documents (2026-12-01).** This app's and accounts-api's
`CURRENT_*_VERSION` defaults are both `2026-11-28`, so `current` (what the Legal centre shows) and
the version the gate and sign-up ask for, and record, are the same; whoever agreed to beta-1 is
asked again, as an update (the user's call: this app is still in development and the data is
reloaded from live at cutover). The panel shows the asked version's own text, fetched **by
name**; keep the two settings in step when a version changes, because the links open the Legal
centre's current version.

## Who reads a document, and how

| Reader                                                          | Asks Flask                                                                               | Asks this app                                  |
| --------------------------------------------------------------- | ---------------------------------------------------------------------------------------- | ---------------------------------------------- |
| The Terms gate (`components/ui/TermsGate.tsx`)                  | `GET /api/me/terms` — which version is owed, its `sha256`, whether it is a re-acceptance | `GET /api/legal/terms/<version>` — the wording |
| Sign-up's tick box (`features/auth/api/signIn.ts::signUpTerms`) | `GET /legal/current` — the live version                                                  | `GET /api/legal/terms/<version>`               |
| The pages                                                       | nothing                                                                                  | the registry directly                          |

**The two must agree.** Before drawing anything, the gate compares Flask's version and
fingerprint with the document it just read. A mismatch, or a version this app does not hold,
means the two services are deployed out of step: it logs loudly and **fails closed** (since
2026-12-02) — showing nobody a document that would be misrecorded, and nothing behind it: "We
can't check your terms just now", with Try again and Sign out.

Accepting posts `{accepted: true, terms_version, document_hash}`. The hash is a **canary**, never
what Flask stores: Flask compares it to its own manifest and refuses a mismatch (409
`document_mismatch`), so a stale bundle cannot file a consent row against wording nobody saw.

## Drift between the two repos

Flask holds the same version/hash table without the text (`Minty/legal/registry.py`), because it
stamps `terms_consent.document_hash` server-side and must never take a hash from a client. **The
two tables must be changed together.** What catches a divergence, earliest first:

1. `lib/legal/__tests__/registry.test.ts` — an edited `.md` here (it re-hashes every file and
   holds `c90a335e…` as a frozen literal).
2. Minty's `tests/test_legal_manifest.py` — the manifest's invariants there.
3. The stack e2e job — the two **running** services compared.
4. `TermsGate`'s pre-check — fails closed, loudly.
5. `POST /api/me/terms/accept`'s 409 `document_mismatch` — should be unreachable.

## Tests

**The Beta Transition Terms (2026-12-02, T&C rework slice 5).** What a beta account - one loaded
from the live system at the cutover - accepts with the Terms and the Privacy Policy at its first
sign-in on Daily Minty. Converted from the owner's "Beta conversion term (28 Nov 2026)" Word file,
every line checked against it, and pinned (`29c84922…`). The Word file's "Effective date: [INSERT
EFFECTIVE DATE]" line is left out and the registry records no date: the effective date and the
deadline are settings (the plan's g.5), never written into the text. The kind is spelled
`beta-transition`, as the Legal centre's address; `/api/legal/beta-transition/current` names
`CURRENT_BETA_TRANSITION_VERSION` (default `2026-11-28`). Nobody is asked for it yet - accounts-api
learns that in slice 3, and its manifest gains the same pin then - and the Legal centre lists it
only once the owner says to publish (minty-www's `enabled` flag).

`lib/legal/__tests__/registry.test.ts` (fingerprints, normalisation, the pin, 23 sections and 106
bullets), `render.test.ts` (escaping, the four constructs, Python-identical output),
`serverOnly.test.ts`, `app/api/legal/[kind]/[version]/route.test.ts` (the JSON route serves every
kind by name and as `current`, and 404s anything else),
`components/ui/__tests__/TermsGate.test.tsx` (the two reads, the hash pre-check, failing closed on a
mismatch, both links opening the Legal centre, no previous-version note). The registry test also pins the
28 Nov documents (sections and bullets per document, no old operator name; the Beta Transition
Terms' 8 sections and 26 bullets, no date written in) and holds every Terms
version to a Privacy twin. In the browser `e2e/09_terms.spec.ts` shows the **real** document in the panel and
asserts the real fingerprint is posted back; `features/auth/e2e/10_login.spec.ts` covers sign-up's
panel.
