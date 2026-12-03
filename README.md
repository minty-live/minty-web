# minty-web

Minty's Next.js hub — port **3000**. Born in Part 2 of `Minty/docs/modernisation/modernisation_plan.md`
with one feature, **subscriptions** (the payer portal from minty-payment-request-web and the module
settings page from Flask's Jinja), talking to `minty-subscription-api` (:8001). Since 2026-09-29 it
also has the **entity list** ("Select Company", its first page, from Flask's Jinja) and **My
Profile** (from minty-payment-request-web, redrawn to Figma 10-A/10-B), over Flask's bearer routes -
Part 3 step 4, pulled forward; since phase 2 (2026-10-05) also **sign-in** (`/login`, from Flask
and minty-onboarding-web); the dashboard follows in Part 3. Each feature
is a bounded folder that can be lifted into its own app (`features/*/README.md`).

**Status: the shell (Part 2 step 1).** Landing, the cookie gate, the plumbing, the UI seed, the
bounded feature folder with its three typed API clients and a skeletal index. Step 4 ports the
portal screens and builds the module settings page. Verified 2026-09-21 on this workstation (Node
22.21): `npm run typecheck`, `lint` (a planted feature→app import and an outside→deep import both
fail the boundary rules), `test` (29 passed, 00:34), `build` (00:09) green; `test:e2e` against
`next dev` — 5 passed live (00:07) and 3 passed dark (00:06), the rest skipped by mode (the
dark mode was removed on 2026-10-01 - see below).

**Skeletal by decision** (2026-09-21): functional screens, minimal styling; a new frontend design
is created later. Data (`api/`, `hooks/`) and presentation (`components/`) are kept apart so the
design pass swaps the second without touching the first, and tests locate by role and text,
never by class.

## How a person gets in

Only through Minty. Flask mints a 30-minute module JWT and sends the browser to
`/landing?token=…&next=…&entity_id=…&entity_name=…`; the landing stores it in the `minty_token`
cookie (lifetime = the token's `exp`) and forwards to `next`. No cookie → `proxy.ts` sends
the browser to Flask's login-gated `GET /handoff/minty-web?next=<page>` (Minty, Part 2 step 5),
which mints a fresh token and comes back. A 401 from the API does the same (`lib/apiClient.ts`).
This app never mints or refreshes a token (cross-cutting rule 1). `docs/features/authentication.md`.

## No switch

Subscriptions are simply on. The dark switch (`NEXT_PUBLIC_SUBSCRIPTION_ENABLED`, its
`/not-available` page and the "service is switched off" sentences) was removed on 2026-10-01:
the app is deployed on a test site, so there is no dark phase left to hide. The side menu always
offers _Manage subscriptions_, My Profile always carries the overview card, and a 404 from the
API is an ordinary error on every screen.

## Layout

```
app/                    shell routes only: layout · globals.css · page (→ /entities) · landing · maintenance
app/subscription/       one-line re-exports from "@/features/subscription"
app/entities/           one-line re-export from "@/features/entities"
app/layout.tsx          the one composition: every page's shell - the sidebar (its My Profile view is the profile
                        feature's panel, the overview card in its slot) over the Terms gate
features/subscription/  a bounded folder — index.ts is its whole public surface; README.md has the extraction recipe
features/entities/      the entity list, bounded the same way
features/profile/       My Profile, bounded the same way
lib/                    env · auth (the cookie) · apiClient (apiFetch / apiFetchBlob → billing API, mintyFetch → Flask) · handoff
                        · hubPaths (where each feature is mounted; the open pages) · viewer (who is looking) · logout · mintyEntry
                        · moduleClaims · terms (what is owed, and agreeing)
components/ui/          AppHeader · Sidebar (one drawer, two views: the menu and My Profile) · SideMenu (the Figma 02 menu)
                        · NavMenu (the ≡) · ViewerBadge (the initials: My Profile) · TermsGate + legal/ (the acceptance page, the viewer)
                        · Toast · Icon · MintySelect · Pagination — Part 3's @minty/shared seed
proxy.ts                the cookie gate (Next 16's name for middleware.ts)
e2e/                    the shell's Playwright specs + helpers (JWT mint); features/*/e2e is picked up by the same config
eslint.config.mjs       next + typescript + the BOUNDARY RULES (eslint-plugin-boundaries)
```

### The boundary (enforced by `npm run lint` and `npm test`)

1. `features/<name>/**` imports only itself, `@/lib/**`, `@/components/ui/**` and packages.
2. Nothing outside imports `@/features/<name>/*` except its own `app/` folder, and only the index
   (and `app/layout.tsx` the profile and subscription indexes, for the sidebar's My Profile).
3. Each `app/<folder>/**` is one-line re-exports - `app/layout.tsx` the one composition -
   asserted by each feature's `__tests__/reexports.test.ts`.

## Run it

```bash
npm ci
copy .env.example .env.local
npm run dev                       # http://localhost:3000 → /entities
```

`next.config.ts` copies pdf.js's worker (the invoice preview's) from `node_modules/pdfjs-dist`
to `public/pdfjs/` whenever `next dev` or `next build` starts - gitignored, never committed. When
it cannot (no `npm ci` yet), it says so with a `console.error` and the server starts anyway; the
preview then cannot draw.

The three variables are `ACCOUNTS_API_URL` (8000, minty-accounts-api), `SUBSCRIPTION_API_URL` (8001) and
`PAYMENT_REQUEST_WEB_URL` (3020) - plain names, inlined at build time through `next.config.ts`'s
`env` and read only in `lib/env.ts`. In the docker stack (`Minty/docker/stack`) this is the
`minty-web` service on host port 3000.

## Test it

```bash
npm run typecheck && npm run lint      # tsc; eslint with the boundary rules on
npm test                               # Vitest: lib/apiClient from the feature's side, paths, the re-export guard
npm run build
npm run test:e2e                       # Playwright, against a RUNNING stack — e2e/README.md
```

Report the run time (mm:ss) of every suite with its result.

## Verifying the shell (done 2026-09-21; rerun after any change)

`npm ci`; `npm run typecheck`, `npm run lint` (a deliberate `import "@/app/page"` inside
`features/subscription` must fail), `npm test`, `npm run build` green; `npm run dev` on 3000 →
`/` redirects to `/entities`, `/landing?token=…` sets the cookie;
`npm run test:e2e` (01_landing) green against it. Two Windows notes: open the dev server as
`localhost` in a browser (`allowedDevOrigins` in `next.config.ts` also admits `127.0.0.1`, which a
Node test runner prefers because `localhost` resolves to `::1` first and stalls); and the lockfile
`package-lock.json` is committed - `npm ci` needs it.

## Cross-cutting rules (from the plan; every repo carries them)

1. Flask is the only minter — this app stores and forwards the token, never mints or refreshes it.
2. Ports: slot N gives `30N0` for the `-web` and `80N0` for its API — the hub is slot 0: this app 3000; its API, minty-subscription-api, is 8001 (8000 was Flask's, retired).
3. One cutover map per app, never inline base URLs — `lib/env.ts` is that map for the three hosts this app calls.
4. `MAINTENANCE_MODE` will be honoured from Part 3 step 2 (the shared packages); `app/maintenance` is its page.
