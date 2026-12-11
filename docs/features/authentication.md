# Authentication — minty-web's half

This app **stores and forwards a token; it never mints or refreshes one.** Minty (Flask) signs
the person in — email OTP or Xero, on THIS app's sign-in page since phase 2 (below) — mints the module JWT (`_generate_module_token`, 30 minutes)
and hands it over in the launch URL; the system-wide picture is `minty-accounts-api/docs/features/authentication.md`,
the verifying half `minty-subscription-api/docs/features/authentication.md`.

## The sign-in page (`/login` + `/signup`, `features/auth`, phase 2 - 2026-10-05)

Log in and invitations (`?invite=&email=&fn=&ln=`) on `/login`, sign up on **`/signup`** (its own
route since 2026-10-09, like log in; `/login?mode=signup` 307s there in `proxy.ts`), the code
on `/login/confirm` - Flask's `/` + `/register` and minty-onboarding-web's `/auth` pages until
2026-10-05; those forward here (Flask's `hub_login_url`, onboarding's `next.config.ts`).
`/login/confirm` shows the code's countdown ("Code expires in 2:59") and offers Resend 60 s after each
send; a resend makes accounts-api replace the earlier code at once and starts both clocks again
(codes live 3 minutes - the user, 2026-12-08; the screen mirrors accounts-api's constants). The page
is a client of Flask's identity, nothing more: `POST /auth/email/request-code` (log-in mode asks
Flask to refuse an address with no account), `POST /auth/email/verify-code` (a new address's
account is made there, with the names and the Terms version agreed), and the verify's answer is
a one-shot hand-off URL on Flask's origin - followed only there - that sets Flask's session and
goes on to `next` (kept from Flask's `login_required` redirect, a path on Flask only) or the
list. Xero is a navigation to Flask's `/xero_auth`. `/signup` is the same screen, told by its
address that it is making an account (`readArrival`'s `signup` option) - the one difference.
**"You haven't signed up yet" (2026-11-26):** an address with no account, in log-in mode, is a
question, not an error. accounts-api answers 404 with `action: "signup"` (`isNotSignedUp`), and
the page opens `ConfirmDialog` with the address. Continue goes to `/signup?email=` (+ `next`),
whose sign-up runs as usual: names, Terms, a new code. Cancel stays on log in. A Xero login with no
account comes back as `/login?xero_signup=<key>` (a secret, cleared from the address bar like
`invite`). The page reads it (`xeroSignupDetails`) and asks the same question. Continue turns the
page into the sign-up: Xero's names, its address fixed, the Terms, then **Create account**
(`createXeroAccount`, no code), which follows accounts-api's hand-off. Cancel drops it
(`cancelXeroSignup`). Detail: accounts-api's `docs/features/authentication.md` §2.2.
**"You already have an account" (2026-12-10):** sign-up is for a new address only. `/signup` asks
in sign-up mode (`mode: "signup"` on request-code and verify-code; an invitation sends no mode),
and an address that has an account (its `email`, `xero_email` or `username`) is refused before a
code is sent: 409 with `action: "login"` (`isAlreadySignedUp`). After Agree, the terms popup closes
and `ConfirmDialog` asks with the address: **Log in** goes to `/login?email=` (+ `next`), Cancel
stays on the sign-up with the form kept. Nothing is handed to `/login/confirm`. A Xero sign-up whose
address got an account in the meantime gets the same question.
Flask's flashes from the way here arrive signed in `?flash=` and are read back from
`GET /auth/notices`, shown as toasts. **Sign-up's terms popup (the T&C rework, 2026-12-03):** the
form asks for the name and email only; Continue opens `features/auth/components/SignUpTermsPopup`
(the owner's brief, with the user's markup of 2026-12-08: the cat holding the Terms
(`public/legal/minty-terms.png`, `TermsPicture`) above the heading; **Agree All** ("All" the user,
2026-12-11) - a tick with no sentence, ticking both boxes below - then Terms and Privacy _(required)_
(written out, no red `*`; still `aria-required`) and Marketing communications _(optional)_ indented
under it with no border of their own (2026-12-11), nothing ticked at first, each
description - with the document names in the Terms and Privacy sentence as the links - closed
until its chevron is clicked (a button beside the tick's label, `aria-expanded`; it never ticks)). Its agree button stays disabled until Terms
and Privacy is ticked, with no hint line under it; it sends the code (_Agree and send code_) or, for a held Xero
login, makes the account (_Agree and create account_), with both versions and the marketing choice
riding along (`terms_version`, `privacy_version`, `marketing`). Back saves nothing. A new invitee
gets the same popup. The documents are `@minty/shared/legal`'s (v0.57; [legal.md](legal.md)) - accounts-api
names the live versions over `GET /legal/current`; a document's name opens the Legal centre on
www.dailyminty.com in a new tab (the user, 2026-12-09), so the popup stays as it was. `/login` and `/signup` are open paths: no cookie, no Terms gate. The invite token leaves the address bar on arrival; the handover to the code's page
is sessionStorage (`features/auth/lib/handover.ts`). Recipe: `features/auth/README.md`.

**The look (owner, 2026-11-18):** the heading and its line are centred; the fields stay
left-aligned and have floating labels (`AuthShell`'s `AUTH_FIELD`/`AUTH_INPUT`/`AUTH_LABEL`) - an
empty field shows its label inside, and clicked or filled the label sits on the box's top border
at its upper left. No placeholders ("Jane", "Doe", "jane@example.com" are gone).

## The landing

`/landing?code=<one-time code>&next=<path>&entity_id=<id>&entity_name=<name>`
(`app/landing/page.tsx`, the shared `@minty/shared/landing` hook since v0.16). **Gap 4
(2026-11-09):** accounts-api hands over a one-time code, never the token; the page swaps it at
accounts-api's `POST /api/handoff/redeem` (once, 2 minutes, from this origin only). Since
`@minty/shared` v0.43 (2026-12-01) the code leaves the address as soon as the page reads it (a
reload or Back takes the re-handoff), and a code used or run out (400) takes the re-handoff by
itself, once a minute per tab; a second within the minute, or any other refusal, says so with a
Continue that takes it. A `?token=` in the address is never stored (it goes the way of no code).
Then it stores the three values in cookies (`lib/auth.ts`: `minty_token`, `minty_entity_id`,
`minty_entity_name`; `SameSite=Lax`, `Secure` on https, **max-age = the token's `exp`**, so an
expired session is caught by proxy.ts before a page renders) and `router.replace`s to
`next` — a path on this origin (`lib/safeNext.ts`, through `lib/handoff.ts::safeNext`), else the
entity list (`lib/hubPaths.ts::HUB_HOME`). Reached with no token it goes to Flask's re-handoff for `next`.
The rule refuses `//host`, any backslash and any control character before checking the
origin: until 2026-10-05 `/landing?token=x&next=/%5Cevil.com` (or `/%09/evil.com`) passed a
`startsWith("/")` check and landed on another site. minty-payment-request-web carries a copy of
the file - change both. Stripe.js is imported from `@stripe/stripe-js/pure`
(`features/subscription/lib/stripe.ts`), so it loads only when a card or address form needs
it - not on `/landing` while the token is still in the URL. Every response carries
`Referrer-Policy: same-origin`, `X-Content-Type-Options`, `frame-ancestors 'self'` and (in
production) HSTS (`next.config.ts`).

Two tokens arrive here: the **unscoped** one (`entity_id: ""`) from Minty's entity list for the
portal, and the **scoped** one from inside a company for its module settings page. Both are
stored the same way; the difference matters at the API (below) and in the portal's chrome (the
company's name, its modules in the drawer, the way out to its modules). The module settings
page's CTAs carry the scoped one into the portal's list; a result's _Back to Manage
Subscriptions_ **trades it for an unscoped one** (2026-09-29): `lib/auth.ts::isEntityScoped`
says the stored token names a company, and `lib/handoff.ts::redirectToHandoff(next)` - the
same re-handoff a lapsed token takes, asked with no `entity_id` - clears the cookies and has
Flask mint the payer's token, back through `/landing`. This app still mints nothing.

## The gate (`proxy.ts`)

**The cookie.** Every page but `/landing`, `/login`, `/signup`, `/maintenance` and the old legal addresses `/terms`, `/privacy`, `/cookies` (which only 404, page not found, to everyone; `OPEN_PATHS`, `lib/hubPaths.ts`)
needs `minty_token`. Without it: `307` to `ACCOUNTS_API_URL/handoff/minty-web?next=<page>` —
Flask's login-gated route (Minty's `/handoff/minty-web`, landed 2026-09-21) that mints the same token and comes back to
`/landing`. Silent while the Minty session (accounts-api; signed out after 60 minutes without
activity since Phase 9) is alive; when it is not, Flask's
`login_required` sends the browser to this app's `/login` with that route as `next`.

**"Your session has expired" (owner, 2026-11-19).** A 401 whose body carries `"reason": "session_expired"` - every API adds it when the Minty sign-in behind the token has ENDED (signed out, or 60 minutes without activity; minty-accounts-api `docs/features/authentication.md` 3.3) - is not renewed quietly: `lib/sessionExpired.ts` reads it (`isSessionExpired(body)`) and calls ONE local `showSessionExpired(loginUrl)`, once however many calls fail together, and the quiet hand-off then stays put. Today that call only goes to the sign-in page; the pop-up ("Your session has expired", one OK) is to come from `@minty/shared` as one component for every app and will sit behind the same call. `loginUrl` = accounts-api's front door `/?next=` the re-hand-off (`lib/handoff.ts::sessionExpiredLoginUrl`,
a path on accounts-api), which sends the person on to this app's `/login` - or, signed in again meanwhile in another tab, straight back (2026-12-11: going to `/login` directly made them sign in again, which ended the other tab's sign-in, and the tabs took turns showing the pop-up) for the page the person was on and the cookie's company; the cookie is
cleared first. Every call goes through it (`lib/apiClient.ts`, `onUnauthorized: "reject"` too).
Tests: `lib/__tests__/sessionExpired.test.ts`. accounts-api also sends `/login?expired=1` when a
hand-off finds the hub sign-in ended (the token's cookie gone with it); the page does not show the
pop-up for it yet (it waits for the shared component).

**`return_origin` (branch preview sets, 2026-10-13).** Every trip to Flask - the re-handoff
(`lib/handoff.ts::handoffUrl`, the request's origin in the proxy), the code sign-in's hand-off and
Xero sign-in (`features/auth/api/signIn.ts`) - names this app's origin through `withReturnOrigin`.
Flask uses it only where `PREVIEW_ORIGIN_REGEX` admits it, to hand back into
`pr-<branch>-my.dailyminty.com` (minty-accounts-api `docs/features/authentication.md` 6.1); a normal host's
origin leaves any set. The sidebar's Bills link stays in the set through `lib/previewSibling.ts`.
Both helpers are COPIES of `@minty/shared/previewSibling` while this app stays on `v0.1` (owner,
2026-10-13); delete them when it moves to the Part 13 design and `v0.2`+. The copy already knows
Petty Cash's preview label as **`pettycash`** (`pr-<branch>-pettycash.dailyminty.com`; it was
`petty-cash` until Step 5, 2026-10-19), as `@minty/shared` v0.5 will.

**Into the Petty Cash app (Step 5, 2026-10-19).** Every Petty Cash link here - the sidebar's
Dashboard and Reports, the module choice's Petty Cash door, the Petty Cash Settings pill and the
settings page's Back fallback - is `lib/mintyEntry.ts::pettyCashWebUrl`: Minty's `/entity/<id>/enter`
(rebuilding the Flask session from the cookie token), on to Flask's login-gated
`/handoff/petty-cash-web?entity_id=<id>&next=<path on that app>&return_origin=<this origin>`,
which mints minty-petty-cash-web's token for that company. Flask, not this app, knows that app's
address, so there is no `PETTY_CASH_WEB_URL` here; `ACCOUNTS_API_URL` is the accounts service (minty-accounts-api, which replaced Flask).

There is no second gate. The subscription feature's dark switch (`NEXT_PUBLIC_SUBSCRIPTION_ENABLED`
and its `/not-available` page) was removed on 2026-10-01: subscriptions are simply on.

## Talking to Flask (`lib/apiClient.ts::mintyFetch`)

The entity list and My Profile read Flask's bearer routes (`GET /api/me/entities`, `GET` /
`PATCH /api/me/profile` - Minty's `blueprints/shared/hub_api.py`): the same bearer, the base
`ACCOUNTS_API_URL`, and never `X-Entity-Id` (Flask's CORS allows only `Authorization` and
`Content-Type`; a company travels as `?entity=`). A 401 re-authenticates keeping the cookie's
company - except for the header's initials (`lib/viewer.ts`, `onUnauthorized: "reject"`),
which are decoration and must never move the page. Flask refuses a token for a deactivated
account like a bad one.

## The Terms gate (`components/ui/TermsGate.tsx`)

Every page but the open ones (`lib/hubPaths.ts::isOpenPath`) asks Flask, once per token,
whether the person owes a Terms & Conditions acceptance: `GET /api/me/terms` (`lib/terms.ts`,
Minty's `blueprints/legal/routes/hub.py`). Since 2026-09-29 Flask's `/entity` hands the browser
here whether or not one is owed, so this is where most people meet the Terms. Owed, the
**acceptance page** (`components/ui/legal/AcceptancePage`, the T&C rework slice 3, 2026-12-03;
the owner's brief) stands alone - the page behind is not drawn (2026-12-02). What is owed is a list: the
Terms and the Privacy Policy, and the Beta Transition Terms for a beta account (title "Minty is
moving from beta to the full service", and the deadline line when accounts-api names one); anyone
else reads "We've updated our terms". The cat holding the Terms sits above the heading; the
boxes are Agree All (no sentence; ticks both), then Terms and Privacy (required) and Marketing
communications (optional) indented under it without borders, nothing ticked at first whatever the
person chose before (the user, 2026-12-11), as on the
sign-up popup (the user's markup, 2026-12-08: no red `*`, no hint line, each description closed
until its chevron is clicked); the owed documents' names in the Terms and Privacy sentence are the
links - the Terms and the Privacy Policy open the Legal centre on www in a new tab (the user,
2026-12-09), the Beta Transition Terms (not on www yet) open full screen in `LegalViewer`, closing
keeps the ticks, and a name never ticks the box. _Accept and continue_
stays disabled until Terms and Privacy is ticked and records every owed document and the marketing
choice in one call (`lib/terms.ts::acceptDocuments`); a failed save says so and grants nothing;
_Cancel_ (was _Not now_; the user, 2026-12-08) signs out. The owner's words are in `components/ui/legal/consent.ts`.

**Two reads since 2026-10-12** ([legal.md](legal.md)): Flask says WHICH version is owed and what
its fingerprint is; this app then reads that version's text from its own registry
(`GET /api/legal/terms/<version>`). The panel is drawn only when the two agree - a version this
app does not hold, or a fingerprint that differs, means the two services are deployed out of step
and the gate fails closed rather than show a document that would be misrecorded.

- **A gate, not a dialog.** No close button, no click-outside, no Escape; focus stays inside.
  _Cancel_ is Log Out (`lib/logout.ts`) - someone who will not agree has nowhere else to go.
- **Accepting** posts `{accepted: true, terms_version, document_hash}` - the version and
  fingerprint on screen - to `POST /api/me/terms/accept`. Flask runs its checks
  (`consent.accept_current_terms`), compares that hash to its own manifest (a canary against a
  stale bundle; 409 `document_mismatch`) and records the row with **its own** fingerprint and
  `source = "hub"` - never the one sent from here. The gate lifts and
  the person stays on the page they are on. A **409** (the Terms changed while it sat open)
  reads them again: a new version is a new reading, unticked and locked. Any other refusal is
  said in the panel, and Accept can be tried again.
- **It fails closed (the T&C rework, 2026-12-02; it failed open before, as Flask's gate did).** A
  check that errors - accounts-api down, a 500, an answer it cannot read, a version or fingerprint
  mismatch - logs `Terms check failed: the page is NOT drawn` to the console and shows minty-web's
  question modal: "We can't check your terms just now" with _Try again_ (asks again) and _Sign
  out_ (`lib/logout.ts`); Escape and the backdrop do nothing.
- **The page behind is not drawn** while the Terms are owed or unchecked: every API refuses a
  person who owes them (403 `terms_acceptance_required`), so the page could only show refusals.
- **A call refused for the Terms asks again** (`lib/apiClient.ts` -> `lib/termsRefused.ts`): a new
  version gone live while the page sat open, or a token handed out before they agreed, opens the
  panel at once - even on a token already answered "nothing owed".
- **The legal documents are not this app's pages** (2026-12-01): every legal link opens the Legal
  centre on www.dailyminty.com, so the panel never covers the document it asks someone to read.
- **Once per token.** An answer of "nothing owed", or an acceptance, is remembered for the token
  (`termsSettled`); a revamp reaches everyone within one token (30 minutes) of going live. The
  gate re-asks after a client-side move, because the landing stores the token and then moves on
  without a reload.

## Talking to the API (`lib/apiClient.ts`)

`Authorization: Bearer <cookie token>` on every call to `SUBSCRIPTION_API_URL`.
`X-Entity-Id` is **opt-in per call**: the payer portal (`/api/me/*`) is person-scoped and sends
none; the module settings page (`/api/entities/{id}/*`) names its company, because the token may
be the unscoped one when the page is reached from the portal — the same convention minty-payment-request-web
uses with minty-payment-request-api. A **401** clears the cookies and sends the browser to the re-handoff
for the current page, once (several requests fail together; one navigation). Nothing retries.

## What this app never does

- **Mint or refresh a token.** `jwt` is not a dependency; the only signing in the repo is
  `e2e/helpers.ts`, which mints the token Flask would, with the shared secret, for the browser
  tests. minty-payment-request-web's `refreshToken` was deliberately not ported.
- **Verify a token.** `lib/auth.ts::decodeJwtPayload` reads `exp` to size the cookie; the
  signature is the API's to check on every request.
- **Hold a company's data outside the cookie.** No local storage, no session; the three cookies
  are the whole client state, and clearing them is signing out of this app (Minty's session is
  untouched — signing out of Minty is done in Minty).

## Configuration

`ACCOUNTS_API_URL` (the re-handoff, sign-in's calls and "Back to Minty"), `SUBSCRIPTION_API_URL`,
`PAYMENT_REQUEST_WEB_URL` — all inlined at build time (`next.config.ts` `env`, read in `lib/env.ts`).
`ACCOUNTS_API_URL` was named `PETTY_CASH_URL` until 2026-11-06.

## Tests

`features/subscription/__tests__/apiClient.test.ts` (bearer, opt-in header, the 401 → one
redirect, the error sentence with its status), `components/ui/__tests__/TermsGate.test.tsx` (the
two reads, the panel, the lock, accept with its fingerprint, 409, refusals, Cancel, once per
token, the open pages, failing closed - including on a version or fingerprint mismatch - with Try
again and Sign out, and asking again after a refusal for the Terms); in
the browser `e2e/01_landing.spec.ts` (no token → re-handoff; no cookie → re-handoff for that page;
the handoff stores a cookie that lives as long as the token; an unsafe `next` is ignored) and `e2e/09_terms.spec.ts` (the gate over the list in a real layout). Every other
spec arrives with the Terms answered "nothing owed" (`e2e/helpers.ts::handoff`). Flask's side:
Minty's `tests/test_hub_terms.py`. Sign-in: `features/auth/__tests__/{LoginScreen,ConfirmScreen}.test.tsx`
(log-in mode, sign-up's terms popup, the invitation, Xero, the flashes; the code,
the lockout, the hand-off refused off Flask's origin, the code's 3-minute countdown and the 60 s resend clock) and `features/auth/e2e/10_login.spec.ts`;
Flask's side `tests/test_hub_sign_in.py` and `tests/test_otp_identity_gate.py`.
