# The legal documents — Terms and Conditions, Privacy Policy, Cookie Policy, Beta Transition Terms

**The documents live in `@minty/shared` since v0.57 (the user, 2026-12-09).** This app held them
from 2026-10-12 (when they left Flask) until then. The `.md` files, the renderer and the registry
(versions, effective dates, pinned fingerprints) are minty-shared-ts's `src/legal/` - see its
README, "The legal documents". This app and minty-www both read them from the package, so there is
one copy of every word. accounts-api keeps the consent **record** and names the version a person
is asked to agree to. The invariant the split turns on:

> **accounts-api names the version. `@minty/shared/legal` supplies the text.**

**This app has no T&C page of its own (the user, 2026-12-09).** The documents are read in the Legal
centre on www.dailyminty.com (minty-www). The one exception, until www publishes them: the Beta
Transition Terms open in this app's viewer.

## Where everything is

```
@minty/shared/legal                      kinds, types, renderMarkdown - client-safe
@minty/shared/legal/server               the registry: getDocument, getCurrent, ... SERVER ONLY
lib/legal/paths.ts                       LEGAL_PATHS + legalCentreUrl - every link to a document
lib/legal/client.ts                      reading one from a client component
app/api/legal/[kind]/[version]/route.ts  the document as JSON, STATIC (built at build time)
components/ui/legal/ConsentBoxes.tsx     the tick boxes; the names in the sentence are the links
components/ui/legal/LegalViewer.tsx      the Beta Transition Terms, full screen (not on www yet)
```

## The rules

The document rules - a published version is never edited (a change is a new file), the normalised
text is what is hashed, pinning asserts the wording is final, the renderer escapes before applying
markup - are the package's and are written there (`src/legal/registry.ts`, `render.ts`). Two stay
here:

- **The registry must never reach a client component** - it hashes with `node:crypto`.
  `lib/legal/__tests__/serverOnly.test.ts` holds that line (no `"use client"` file imports
  `@minty/shared/legal/server`); a client component reads a document through `lib/legal/client.ts`.
- **A document is released by a package release.** A new version is a new `.md` in minty-shared-ts,
  its pin there and in accounts-api's `hub/registry.py`, a tag, and this app's pin bump.

## The links (the user, 2026-12-09)

In the tick boxes of the acceptance page (`AcceptancePage`) and the sign-up popup
(`SignUpTermsPopup`), the document names in the Terms and Privacy sentence are the links. "Minty
Terms and Conditions" and "Minty Privacy Policy" open `LEGAL_PATHS.terms` / `.privacy`
(`https://www.dailyminty.com/legal/terms`, `/privacy`) **in a new tab** (`target="_blank"`,
`rel="noopener noreferrer"`, "(opens in a new tab)" for screen readers), so the ticks and the name and
email typed so far stay. "Beta Transition Terms" (beta accounts only) is a button that opens
`LegalViewer` over the page; `legalCentreUrl(kind)` returns null for it until minty-www publishes
`/legal/beta-transition`. A name never ticks its box.

There is no `/terms`, `/privacy`, `/cookies` and no `/<kind>/<version>` page here (all 404, no
redirects). Old versions stay in the package and in the JSON route: a consent row names a version
and its fingerprint.

**Everyone is asked for the 28 Nov 2026 documents (2026-12-01).** The package's and accounts-api's
`CURRENT_*_VERSION` defaults are both `2026-11-28`, so `current` (what the Legal centre shows) and
the version the gate and sign-up ask for, and record, are the same. Keep the two settings in step
when a version changes, because the links open the Legal centre's current version.

## Who reads a document, and how

| Reader                                                          | Asks accounts-api                                                | Asks this app                                |
| --------------------------------------------------------------- | ---------------------------------------------------------------- | -------------------------------------------- |
| The Terms gate (`components/ui/TermsGate.tsx`)                  | `GET /api/me/terms` — which versions are owed and their `sha256` | `GET /api/legal/<kind>/<version>` — the text |
| Sign-up's tick box (`features/auth/api/signIn.ts::signUpTerms`) | `GET /legal/current` — the live versions                         | `GET /api/legal/<kind>/<version>`            |

**The two must agree.** Before drawing anything, the gate compares accounts-api's versions and
fingerprints with the documents it just read. A mismatch, or a version the package does not hold,
means the two are deployed out of step: it logs loudly and **fails closed** (since 2026-12-02) —
"We can't check your terms just now", with Try again and Sign out.

Accepting posts each owed document's version and `sha256`. The hash is a **canary**, never what
accounts-api stores: it compares it to its own manifest and refuses a mismatch (409), so a stale
bundle cannot file a consent row against wording nobody saw.

## Drift between the repos

accounts-api holds the same version/hash table without the text (`hub/registry.py`), because it
stamps `terms_consent.document_hash` server-side and must never take a hash from a client. **The
two tables must be changed together.** What catches a divergence, earliest first:

1. minty-shared-ts `src/legal/__tests__/registry.test.ts` and `texts.test.ts` — an edited `.md`
   (they re-hash every document and hold the pins as frozen literals).
2. accounts-api's own registry tests — the manifest there.
3. `e2e/09_terms.spec.ts`'s "the two repos agree" — the two **running** services compared.
4. `TermsGate`'s pre-check — fails closed, loudly.
5. The accept route's 409 — should be unreachable.

## Tests

`lib/legal/__tests__/serverOnly.test.ts`, `app/api/legal/[kind]/[version]/route.test.ts` (the JSON
route serves every kind by name and as `current`, and 404s anything else),
`components/ui/__tests__/TermsGate.test.tsx` (the reads, the hash pre-check, failing closed, the
Terms and Privacy as new-tab links to the Legal centre that never tick, the Beta Transition Terms in
the viewer) and `features/auth/__tests__/LoginScreen.test.tsx` (the popup's links). The documents'
own tests (fingerprints, normalisation, sections and bullets per document, the renderer) moved to
minty-shared-ts with them. In the browser `e2e/09_terms.spec.ts` shows the **real** document and
asserts the real fingerprint is posted back; `features/auth/e2e/10_login.spec.ts` covers sign-up's
panel.
