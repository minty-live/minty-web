# Manual QA checklist — minty-web

A manual walkthrough checklist for the hub (`minty-web`), to run alongside the automated suites
named in each feature doc's own `## Tests` section (`authentication.md`, `entities.md`,
`profile.md`, `company-settings.md`, `subscriptions.md`). This is not a replacement for those —
it exists for exercising the app by hand in a browser before a release, and for checking the
sharp edges the docs call out explicitly. Tick each box against a disposable test entity and a
disposable payer/billing account — **never a real one** (see "Billing Accounts is not a dry
run" below).

## Auth and the gate (`authentication.md`)

- [ ] No `minty_token` cookie on any page but `/login`, `/landing`, `/maintenance` → `307` to
      Flask's `/handoff/minty-web?next=<page>`.
- [ ] An expired token (cookie `max-age` = the token's `exp`) is caught by `proxy.ts` before the
      page renders — not by a failed API call.
- [ ] `/landing?token=x&next=/%5Cevil.com` (or `/%09/evil.com`) is refused, not followed — the
      pre-2026-10-05 open-redirect bug (backslash / control char before the origin check).
- [ ] `/landing?token=x&next=//evil.com` is refused the same way.
- [ ] Entering a company (a card, or a module choice) scopes the token; the side menu's _Select
      Entity_ and a result screen's _Back to Manage Subscriptions_ each trade it back for an
      unscoped one through Flask's re-handoff — confirm the header/menu no longer names a company
      afterward.
- [ ] A 401 from `SUBSCRIPTION_API_URL` clears the cookies and redirects through the re-handoff
      **once** — several requests failing together must not cause several navigations.
- [ ] Sign-in, log-in mode: an email with no account is refused (Flask's own words).
- [ ] Sign-up / an invitation: Continue opens the terms popup; _Agree and send code_ stays disabled
      until Terms and Privacy is ticked; a document's name in the sentence opens it full screen
      (never ticking the box) and closing keeps the ticks; the Terms and Privacy versions and the marketing choice ride with `verify-code`.
- [ ] Owing a document: the acceptance page alone (no menu); a beta account sees the Beta Transition
      Terms first and the deadline line (only when set); _Cancel_ signs out.
- [ ] Xero sign-in navigates to Flask's `/xero_auth`, not an in-app form.
- [ ] A flash from Flask (e.g. "you don't have permission to look there") arrives signed in
      `?flash=` and shows once as a toast; reloading the same URL does not show it again.
- [ ] A forged or >5-minute-old `?flash=` shows nothing (check Flask's own log, not the UI).
- [ ] Terms gate owed: the page behind is inert (no focus, no close button, no Escape, no
      click-outside); _Cancel_ logs out.
- [ ] Accepting with the current version posts and lifts the gate on the same page (no
      navigation); a **409** (version changed while it sat open) re-reads a new, unticked,
      locked panel.
- [ ] Simulate a Terms-check failure (accounts-api down) — the page is **not** drawn: "We can't
      check your terms just now" with Try again and Sign out (fails closed, 2026-12-02), and the
      console warning is logged.
- [ ] `/terms`, `/terms/beta-1`, `/privacy` and `/cookies` are a 404 for everyone (no legal pages
      here since 2026-12-01); the panel's links open www.dailyminty.com/legal/….
- [ ] Every Terms link in the app — the gate panel's two, the sign-up tick box's two, "the version
      you agreed to ... here" — stays on this app's address. None may go to the Flask host.
- [ ] Terms gate asks only once per token — navigating client-side within the same token does not
      re-ask after "nothing owed" or an acceptance.

## The entity list — "Select Entity" (`entities.md`)

- [ ] Arriving from Flask's `/entity` always lands on `/entities` with an unscoped token,
      regardless of whether Terms are owed.
- [ ] Search matches case-insensitively, anywhere in the name (not just the start).
- [ ] Every card shows both module icons, grey when the module is not activated; no Xero mark or
      last-opened clock. A trial shows "Trial ending in N days" after the name; for an admin,
      accountant or payer it opens Manage subscriptions on that company, for others it is text.
- [ ] "Sort by" at the right of Create entity's row, above the search: Last viewed (your own visits) by default, then Created date, A - Z, Z - A; the pick survives a reload; "Setup in progress" sorts with the rest.
- [ ] "+ Create entity" (left of the row above the search) / empty-state _Create Entity_ goes to Minty's onboarding wizard, not an in-app form.
- [ ] The Minty cat (bottom right, every signed-in page): tucked to a round tab on its spot (where the entity list's "+" was) in a fresh browser, and it cannot be dragged; the tab brings it back with its pop-up open; its pop-up opens and closes (Escape, a click outside); "Talk to Minty" walks topic → message → Send and the message arrives at `CONTACT_EMAIL`; the paperclip attaches up to 5 files (10 MB together; photos, PDF, XLSX/XLS/CSV, DOCX) - removable chips, a Files row in the review - and they arrive as the mail's attachments; nothing moves under reduced motion; at 360 / 768 / 1440 it covers no control.
- [ ] A company still onboarding resumes the wizard on click; one module on goes straight into
      it; two modules land on "Choose Module Type".
- [ ] On "Choose Module Type", the two doors reflect the company's actual modules
      (`GET /api/me/entities`) — never the token's stale claims.
- [ ] The header initials open the sidebar on **My Profile**; the ≡ opens it on **the menu** —
      same sidebar, two views; neither navigates away from the current page.
- [ ] The side menu shows Petty Cash / Payment Request sections and Settings only while inside a
      company, never on the entity list itself.

## My Profile (`profile.md`)

- [ ] Opened inside a company: shows the company name, its plan color (Petty Cash amber
      `#ea9713`, Payment Request blue, SuperMinty teal with the caped cat) and the person's role.
- [ ] Opened from the entity list (no company in the cookie): none of the company/plan/role trio
      shows.
- [ ] _Edit_ → change only the email → _Save_ sends only the changed field (check the network
      call's body).
- [ ] Clearing the email entirely is refused client-side first: "We'll need an email here."
- [ ] A malformed or already-taken email is refused in Flask's own wording, shown under the
      field with what was typed.
- [ ] There is no PASSWORD row (Minty holds no password - since 2026-10-20).
- [ ] After Save, the header's initials and the side menu's name update immediately — no need to
      reload or wait for a new token.
- [ ] The "Subscriptions Overview" card's figures match the portal landing's for the same payer.
- [ ] Force that card's read to fail (e.g. offline) — it shows its own refusal with _Try again_,
      the rest of the profile still renders.
- [ ] My Profile opens only as the sidebar's sheet (the header's initials, the menu's name), on
      every page; `/profile` answers a plain 404 with no redirect (no page since 2026-11-03).
- [ ] **DB:** `SELECT email, first_name, last_name, username FROM pettycashv3.user WHERE id =
'<id>';` — Save writes only the changed field(s) to `email`/`first_name`/`last_name`;
      `username` only moves too when it currently mirrors the old email (sign-in/OTP reads
      `username`, password reset reads `email` — a stale mismatch between the two is the bug to
      watch for).

## Settings — Users tab (`company-settings.md`)

- [ ] The role `<select>` on any row only offers ranks below the viewer's own rank; an admin also sees Admin (and can change or remove another admin, but not the only admin or the payer).
- [ ] Attempting to remove the payer, the last admin, or a pending handover's nominee is refused
      in Flask's own words — try each of the three.
- [ ] The "Subscriber" tag appears only on the one person whose card actually pays.
- [ ] View page source / inspect a member's address field — it must render as plain text, never
      as `innerHTML` (the Jinja-tab bug that let an invited address run script).
- [ ] Invite with a non-English-character email is refused (`lib/emailInput.ts`); first name,
      last name and a role are all required.
- [ ] Invite, then press Resend immediately — Flask's `retry_after` cooldown counts down and
      blocks a second send until it expires.
- [ ] Cancelling a pending invitation asks for confirmation first.
- [ ] **DB:** `SELECT status, role, invited_by FROM pettycashv3.invitation WHERE entity_id =
'<id>' ORDER BY created_at DESC;` — a new invite inserts `status = 'pending'`; cancelling
      updates `status` on the same row (never deletes it); Resend rotates `token`, same row.
- [ ] **DB:** `SELECT role FROM pettycashv3.user_entity WHERE user_id = '<id>' AND entity_id =
'<entity_id>';` — a role change updates this row in place; Remove deletes it outright
      (composite key `user_id, entity_id` — confirm the row is actually gone, not just hidden).

## Settings — the page, General and Integration (`company-settings.md`)

- [ ] Six tabs in Figma 353:999's order (Users · General · Integration · Petty Cash Settings ·
      Payment Settings · Module & Subscription); a module's tab shows only when it is on; the
      open tab is underlined teal and bold. At 360 the row scrolls inside itself, starting with the
      open tab in view, and the page never scrolls sideways.
- [ ] The menu's Settings opens General.

- [ ] The company name field is editable only as an admin; country/currency only as an
      accountant or above — confirm a lower role sees them read-only with the reason stated.
- [ ] General: Save changes is grey with "No changes to save yet" until something changes; a save
      sends only the fields that changed; a refusal stays under the form, not a toast.
- [ ] Integration: the card shows one of Not connected (SET-1, with the service-team line) /
      Connected (SET-2) / Disconnected / Reconnect needed, with Last connected ("Never" when it
      never was) and the organisation ("None yet").
- [ ] Connect / Reconnect navigate out to accounts-api's OAuth flow and land back on Integration.
- [ ] Disconnect from Xero asks first (SET-2b: Cancel / Disconnect) and then reads Disconnected,
      the organisation and date kept.
- [ ] On General, change the country, then click another tab or the header's Back - the
      in-app "Leave without saving?" (A-11) appears every time; _Go Back_ stays on the tab with
      the change intact, _Discard changes_ puts the saved value back and then goes.
- [ ] Change the country, then press the browser's Back - it asks too (nothing was clicked, so
      this is the history sentinel); _Discard changes_ then lands where Back was going, once.
- [ ] Change the country, wait 3 seconds, then reload - no dialog at all (no browser "Leave
      site?"); the page shows the changed country again at once (the auto-saved draft), with no
      notice and no Restore / Discard (the user, 2026-11-24).
- [ ] Save, then leave - nothing is asked. A REFUSED save still asks (the values are still there).
- [ ] As a viewer (read-only), leaving never asks.
- [ ] Change something, then Logout from the menu - it asks (a button, so the guard is explicit
      there); _Go Back_ must leave you signed IN, still on the page.
- [ ] **Auto-saved drafts** (General's details and its add / edit account form, Petty Cash
      Settings' Account mapping, Account Code and sales accounts cards, Payment Settings' codes;
      the owner's decisions doc L1): change something, wait 3 seconds, reload - each changed card
      shows the changed values again at once, with no notice (the user, 2026-11-24), and the leave
      guard is armed. Nothing reaches the API until Save (Network tab: no write on reload). A
      card's own Save, _Discard changes_ on leaving, and the account form's Cancel remove the
      draft (reload: the saved values).
- [ ] **Petty Cash Settings - Sales accounts and methods hold everything until Save changes**
      (2026-11-20), at 360, 768 and 1440: add a method from the picker and by name, rename your
      own, drag one, take one off with x - each shows at once, the counter reads "N changes not
      saved yet", and the Network tab shows NO write. x asks nothing. A method taken off is offered
      back in the picker. Save changes with nothing taken off or turned off asks nothing and sends
      ONE `PUT /settings/sales`; with something taken off or an account turned off it first asks in
      the ConfirmDialog ("Remove Foodpanda?", "Turn off Sales - Delivery and remove 2 methods?"),
      listing each one (own: "is deleted"; Minty's: "comes off your list"). _Go back_ sends
      nothing. A refused save keeps every change with the API's sentence. With changes held,
      leaving asks; _Discard changes_ puts the saved lists back.
- [ ] **Account mapping - a new contact waits for Save Changes** (2026-11-20): "+ Add '<name>' as a
      new contact", Create - the picker shows it with "<name> is new. It's created when you save
      your changes.", the other contact pickers offer it, and no request goes out. Save Changes
      sends `POST /api/me/company/contacts` then `PUT /settings/xero/mapping` with the new id.
      Refuse the creation (a cashier's token, or offline) - its sentence shows, no mapping save,
      the card stays changed. Leaving asks; _Discard changes_ drops the new contact.
- [ ] **DB** after a sales save: the company's `pettycashv3.entity_sale_setting` rows joined to
      `sale_info`, by `display_order` - the order as saved; a Minty method taken off reads
      `is_active = false`; the company's own is gone (or its `sale_info.enabled = false` when a
      report used it).
- [ ] Draft gone stale: keep a draft, change and save the same card in another tab, reload the
      first - the other tab's saved values, no notice; the draft is gone (DevTools > Local
      Storage: no `minty:draft:…` key for that card).
- [ ] Drafts are per person and company: a draft on company A never shows on company B, nor to
      another person signing in on the same browser. Logout from the menu or My Profile removes
      this person's drafts; letting the session expire (60 minutes) keeps them.
- [ ] **DB:** `SELECT name, country_code, currency_id, status, xero_org_id,
connected_by_user_id FROM pettycashv3.entities WHERE id = '<id>';` — a details save
      touches only `name`/`country_code`/`currency_id` (plus `currency_format`, derived);
      Disconnect sets `status = 'disconnected'` and nulls `connected_by_user_id`, KEEPING
      `xero_org_id` and the synced accounts/contacts (2026-11-10)
      — and clears that user's Xero token columns on `pettycashv3.user` too, but only when no
      other entity still uses the same connector.

## Module settings page (`subscriptions.md` §9)

- [ ] Each of the seven card states shows its documented CTA: past_due → Reactivate Subscription;
      pending_cancel → Resume Subscription; trialing → Manage Subscription (label turns red at
      ≤7 days remaining); active → Manage Subscription; trial_eligible → Start Free Trial;
      terminated (paid once, now ended) → "Subscription Suspended" with Reactivate
      Subscription, never "Trial Expired"; expired → Activate Subscription.
- [ ] A module's settings pill and drawer section appear only while that module is actually on —
      confirm they don't flash in/out while the page model is still loading.
- [ ] _Start Free Trial_ always opens `StartTrialDialog` first; only _Confirm_ posts
      `start-trial`; _Go back_/Escape/backdrop post nothing.
- [ ] A refused trial start shows a toast and leaves the dialog open (don't lose the state).
- [ ] Confirming a trial lands on its **Congratulations result in the cards' place**
      (2026-10-08) — "<Module> free trial has started — 30 days, free." — with the Settings
      chrome and tabs still there, and **Back to Entity** leaving for `/entity/<shortid>/<name>`.
      It must NOT navigate to the Manage Subscriptions list any more, and must not just refresh
      the cards.
- [ ] Clicking Resume / Reactivate / the failed-module's Activate lands on the Manage
      Subscriptions list with that company's row open and the module **ticked but nothing
      posted yet** — no modal should appear immediately.
- [ ] The "Payment failed" banner's link opens the company's **billing account** page, not a
      per-company payment screen.
- [ ] Confirm there is no `?session_id=` / `?checkout_error=` handling left — nothing on this
      page should ever hand the browser to a Stripe-hosted page.
- [ ] As a non-admin, or an admin who isn't the payer, the cards render with no CTA and a line
      naming who the payer is (or that only admins can change modules).
- [ ] **DB:** `SELECT function_code, phase, trial_end, payer_user_id, app_access_until FROM
pettycashv3.entity_module_subscription WHERE entity_id = '<id>';` — a confirmed trial
      start inserts/updates the row for that `function_code` and projects into
      `pettycashv3.entity_function_map` (`is_enabled`, `enabled_at`) — that second table is
      what actually gates app access, so check both, not just the subscription row. Since
      2026-10-08 `payer_user_id` must be **NULL** after a trial start - whoever pressed the
      button is not the subscriber.
- [ ] Manage Subscriptions: the CLOSED row of a company with no subscriber carries no extra
      button. Open it with nothing ticked and the panel shows "No pending changes" and **no
      button at all** — neither Activate nor Confirm.
- [ ] Tick a module on that company: the teal button appears and reads **Activate Subscription**
      (not Confirm), in _Confirm Subscription Change_'s place.
- [ ] Pressing it opens Billing Accounts FIRST — no modal before it — and posts nothing. Its
      Confirm posts **two** requests in order — `activate-subscription` with `{account}` and
      **no `codes`**, then the ticked change's own action. Then the SAME section-06 modal a
      change shows ("You have unlocked Super Minty" etc.) names the company and the modules
      chosen, with ONE button (no Go back); its Confirm (or Escape) lands the row on its 05·C
      result, whose button still reads _Back to Manage Subscriptions_.
- [ ] **It charges when the tick does.** Tick a LAPSED module and activate: the card is charged
      (`restart-billing`), which is what the modal said. Tick a running trial instead and
      nothing is charged (`authorize-billing`).
- [ ] **DB:** after activating with a lapsed tick there is **exactly one** new
      `pettycashv3.subscription_invoice` row for that module, not two — the activation sends no
      `codes`, so only the apply pass buys it back.
- [ ] Force a decline on the apply pass (Stripe test card): the company is left **with** its
      subscriber and the ticks still pending, and 06·B's _Try again now_ posts only the charging
      action — never `activate-subscription` a second time.
- [ ] Make the activation itself fail (402): **nothing** else is posted, no result appears, and
      the ticks are untouched.
- [ ] Module settings: activating lands on the **Congratulations result in the cards' place**,
      not a toast — one line per confirmed module, the money line — with the Settings chrome and
      tabs still there. Its button reads **Back to Entity** and leaves for
      `/entity/<shortid>/<name>` (which itself redirects on into the app when the company has
      only one module enabled — expected).
- [ ] On a company where **both** trials are unconfirmed the page draws **one** Activate
      Subscription button, centred between the cards, and pressing it **activates** — it must
      not navigate to the Manage Subscriptions list.
- [ ] On a company whose trial is unconfirmed, the card's button reads **Activate Subscription**
      (the trial line itself unchanged) while a module with no trial still offers **Start Free
      Trial**; a SECOND admin sees the same buttons, because nobody is being billed yet.
- [ ] Pressing it opens Billing Accounts over the page; an account with no card cannot be
      picked. Confirm posts `activate-subscription` with `{account}` and nothing else - no
      `codes`, so nothing is charged.
- [ ] **DB after confirming:** one `pettycashv3.entity_billing_group` row for the company, one
      `pettycashv3.entity_billing_consent` row, and EVERY `entity_module_subscription` row of the
      company stamped with that admin. No `subscription_invoice` row.
- [ ] Cancel out of the sheet instead, or hit the 402: `payer_user_id` is still NULL and there
      is no consent row, so the picker can be answered again.
- [ ] **DB:** confirm each state change also appends a `pettycashv3.subscription_audit_log` row
      — a CTA that changed `phase` with no matching audit row is a silent write to report.

## Manage Subscriptions list (`subscriptions.md` §10-§13)

- [ ] A company with every module past due appears under "Suspended Subscriptions"; a company
      with one suspended module and one active/trialing module, or whose paid modules have ended,
      stays in the main list. An ended paid module's cell reads "Suspended" over an _Activate_
      button, which opens its row with that module ticked ("Restoring"); an expired trial's reads
      "Trial Expired" over the same button. No cell says "Subscribe" (the user, 2026-12-12).
- [ ] The ⋮ menu shows exactly: _Request transfer_ unless a module is cancelling; _Cancel
      subscription_ only when a module is ACTIVE; _Revert cancellation_ only while a module is
      cancelling. Never _Reactivate_, in any state (the user, 2026-12-11).
- [ ] Clicking a row's name or the empty space opens it; clicking the ⋮, a cell's own
      Start Trial/Subscribe link, or the chevron does ONLY that control's job.
- [ ] With a row open and a module card ticked, clicking inside a module card that is NOT the
      checkbox (but is part of its click target) does not collapse the row.
- [ ] Tick a module, then press the same box again — the change undoes in place (no network
      call either way until Confirm).
- [ ] Tick a module, then close the row (or open another company, or reload) — the pending tick
      is dropped; reloading shows no dialog at all - never the browser's own "Leave site?"
      (owner, 2026-11-16).
- [ ] Type a reason in "Cancel Subscription?" / "Remove …?", wait 3 seconds, Go back, open it
      again - the words are back at once, with no notice; a cancellation that goes through
      removes the draft, a refused one keeps it.
- [ ] Tick a module, then try to close the row via its chevron — the in-app "Leave without
      saving?" (A-11) appears; _Discard changes_ drops the tick and closes; _Go Back_ keeps it
      open with the tick intact.
- [ ] Tick a module, then press another company's (or this row's) _Start Free Trial_ — "Leave
      without saving?" comes first; _Go Back_ keeps the tick and starts nothing; _Discard
      changes_ drops the tick and only then opens the trial's own dialog. With nothing ticked,
      _Start Free Trial_ opens the trial's dialog straight away (2026-11-20).
- [ ] A change that ONLY cancels (no billing involved) applies directly on Confirm — no "Billing
      Accounts" step.
- [ ] A change that bills anything (a trial confirmed, an expired trial reactivated, a
      cancellation resumed) opens "Billing Accounts" FIRST, before anything is charged; once
      paid, the change's own modal ("You have unlocked Super Minty" etc.) shows with one button,
      and its Confirm lands the row on its result. A decline shows 06·B and no modal. A change
      that only cancels still asks in its modal first and opens no sheet.
- [ ] While the "Billing Accounts" sheet is open for a pending change, Escape and the backdrop do
      nothing, and the rows/New billing account/X controls are all disabled until the result
      comes back.
- [ ] Force a card decline during a change that bills — the "Payment could not be processed"
      dialog names the card; "We'll automatically retry" text appears ONLY for a suspension's
      scheduled dunning retry, never for a fresh purchase's decline.
- [ ] Verify the four result-screen routings: removing the only module → full cancellation page;
      removing one module while another paid one survives → module cancellation page; one
      removed + one added in the same change → in-row "Subscription updated"; anything
      added/restored/started → "Congratulations!" row.
- [ ] From any result screen, _Back to Manage Subscriptions_ stays on the list with that
      company's row open and in view, with an **unscoped** token — confirm the header reads
      "Subscriptions", not a company name.
- [ ] At 375px width, no element scrolls sideways; a row's name+chevron/⋮ sit on one line and
      each module cell sits on its own full line.
- [ ] **DB:** moving a company to a different account (the account picker inside this flow)
      upserts `pettycashv3.entity_billing_group` (`entity_id`, `billing_group_id`,
      `source = 'moved'`) — confirm it is the SAME row updated, not a second one left behind
      for the entity.
- [ ] **DB:** a Confirm that bills anything inserts one `pettycashv3.subscription_invoice` row
      plus a `pettycashv3.subscription_invoice_line` row per affected company/kind
      (full/remaining/unused/extension) — a cancel-only Confirm must create neither.

## Handing a subscription over (`subscriptions.md` §14)

- [ ] On the payer's side, the current payer's own name in the picker is disabled and tagged
      "Current" — it cannot be selected.
- [ ] A candidate the API flags with a blocker is shown in amber and disables _Request transfer_
      for that pick.
- [ ] Under _Send request_ (Invite someone new) the line "They'll get one email to accept the
      transfer and join this entity as an admin." shows at 360 and 1440 without clipping; an
      address lands on "Transfer requested"; the invitee gets ONE email, whose button signs them
      in with that address and lands on Subscription requests; accepting makes them admin and
      subscriber (the owner, 2026-12-12).
- [ ] Every member is in the picker; a member below admin reads "<Role> · becomes admin on
      accepting", and is admin after accepting (unchanged after declining).
- [ ] A recipient whose own payment is being collected can still be sent the request (no red
      line on the payer's side); on their 07-D the reason shows and Confirm is disabled until
      it is settled; the request stays pending.
- [ ] A request waiting on an invitee shows their address once (07-C), at 360 too.
- [ ] With a request already pending, _Withdraw request_ fires with **no confirmation dialog**
      (there's nothing to lose), shows "Transfer request has been withdrawn", then returns to the
      picker.
- [ ] On the recipient's review screen, every module the company holds starts **ticked**;
      unticking one marks it to be cancelled as part of accepting.
- [ ] With only one module ticked, attempt to untick it — the checkbox and its card must go
      inert (the last ticked module cannot be removed).
- [ ] Confirming the transfer charges **nothing at that moment** — no money line appears on this
      screen at all.
- [ ] With no billing account yet, _New billing account_ opens the account sheet **over the
      offer** (the offer is not lost) rather than navigating away.
- [ ] Open each of the four outcome dialogs (withdrawn / accepted / declined / expired) and
      dismiss one via Escape or the backdrop, then reload — it reappears (not marked seen);
      dismiss one via _Done_, then reload — it does not reappear.
- [ ] **DB:** `SELECT status, from_user_id, to_user_id, responded_at, outcome_seen_at FROM
pettycashv3.subscription_transfer WHERE entity_id = '<id>' ORDER BY created_at DESC;` —
      one row per offer throughout: Request inserts `status='pending'`; Withdraw/Decline/Accept
      all UPDATE that same row's `status`/`responded_at`, never insert a second one; _Done_ on
      an outcome dialog is what sets `outcome_seen_at`.
- [ ] **DB:** an Accept that charges also nominates `pettycashv3.entity_billing_group` onto the
      new payer's account (`source = 'transfer'`) — confirm the OLD payer's row for that
      entity is gone/replaced, not left as a second nomination.

## Billing accounts, cards and invoices (`subscriptions.md` §15)

- [ ] The landing's "Next Billing Date" is identical no matter which billing account is shown
      (every account shares the payer's one anchor).
- [ ] Picking a different account in the landing's picker only rewrites `?account=` in the URL —
      no network call, nothing about billing changes.
- [ ] "Change billing account" (clicking the account's name) walks two steps — company, then
      account; a past-due company is shown disabled in step 1; an account in dunning or with no
      card is disabled with its reason in step 2.
- [ ] _Set as default_ on a card changes what the **account** charges for every company on it —
      confirm the payer-wide Stripe default is unaffected (check another account's default card
      separately).
- [ ] Attempt to remove the card an account currently charges — refused in-page (08-R) with one
      way out stated: make another card the default first.
- [ ] Remove a non-default card — asks for confirmation first, then removes it from every
      account that held it.
- [ ] Add a card (08-Y) to a specific account via its SetupIntent — the number never appears
      outside Stripe's iframe; retrying after a failed confirm does not double-confirm the
      intent.
- [ ] **DB:** _Set as default_ updates `is_default` on `pettycashv3.billing_account_payment_method`
      (demotes the old row, promotes the chosen one — never two `is_default = true` rows for
      the same `billing_group_id`, which is also DB-enforced by `uq_bapm_one_default`) AND
      mirrors the card onto `pettycashv3.payer_billing_group.stripe_payment_method_id` — check
      both columns moved together.
- [ ] **DB:** adding a card inserts a `pettycashv3.billing_account_payment_method` row
      (`billing_group_id`, `stripe_payment_method_id`, `is_default`); a brand-new billing
      account's first card insert carries `is_default = true` plus a new
      `pettycashv3.payer_billing_group` row (`billing_email`, `billing_company`).
- [ ] **DB — known gap, confirm before relying on it:** remove a card today only detaches it at
      Stripe (`payment_methods.remove`) — no code path was found that deletes or updates the
      matching `pettycashv3.billing_account_payment_method` row. After removing a non-default
      card, check `SELECT * FROM pettycashv3.billing_account_payment_method WHERE
stripe_payment_method_id = '<pm_id>';` — if the row still reads back, that's a stale
      local row pointing at a card Stripe no longer holds; flag it rather than treat it as
      expected.
- [ ] Open "New billing account" — try Save with either Billing Email or Billing Company blank;
      both are required and checked before Stripe is asked for anything.
- [ ] While the new-account sheet is mid-save, confirm nothing (Escape, backdrop, X) closes it.
- [ ] On the billing-details form (08-C), change only the billing email — confirm only that
      field is sent, not the whole form.
- [ ] A company name already set on the account cannot be blanked via this form.
- [ ] **DB:** renaming an account (08-C) updates only `billing_email`/`billing_company` on
      `pettycashv3.payer_billing_group` — the address/cardholder name typed there is Stripe-only
      and has no local column; "Change billing account" (moving a company) upserts
      `pettycashv3.entity_billing_group` the same way as the Manage Subscriptions picker above,
      and carries the elapsed days of the current cycle across to the new
      `payer_billing_group` row rather than losing them.
- [ ] _Retry payment_ appears only on an invoice flagged `retryable`; an older declined/abandoned
      invoice shows red with no action button.
- [ ] Download an Invoice PDF — saved as `INV-<ACCOUNT>-YYYYMM-NNNN.pdf` (an invoice from before numbers: `Inv-<reference>.pdf`).
- [ ] Click the Inv# itself (not the download column) — opens a view-only preview dialog with no
      Download/Print/Open control and nothing saved to disk; only invoices the processor still
      has (paid/open/uncollectible) have one at all (`has_pdf`).
- [ ] Download the Billing Breakdown CSV for an older invoice — the rate/days shown are what was
      RECORDED at issue time, not recomputed against today's pricing.
- [ ] **DB:** _Retry payment_, on success, flips `pettycashv3.subscription_invoice.status` to
      `paid` and sets `paid_at`, and ends dunning on `entity_module_subscription`
      (`phase`/`app_access_until`) for the module(s) that invoice covers — a retry that is
      declined again must leave `status` exactly as it was, not move it sideways.
- [ ] Across the whole billing area, confirm there is no route that hands the browser to a
      Stripe-hosted Checkout or customer-portal page — every card action happens through a
      billing account inside this app.

## Toasts and modals — design conformance

- [ ] Every confirm/leave dialog in this app renders through the shared `ConfirmDialog`/
      `ModalFrame` shell — compare visually against minty-payment-request-web's and Flask's
      copies of the same dialog family; a visible drift here is a drift in all three.
- [ ] **Mandatory fields show a red `*` on open**, and nothing is red until a submit is
      refused. Check Invite someone, Company details, sign-in/sign-up and a new billing
      account. A screen reader says "Email, required", not "Email star".
- [ ] Editing a card: an expiry of `13`/`99` is **refused with a message** and the pair turns
      red. It must not report success and navigate away (it used to, dropping the expiry).
      Leaving both boxes blank still saves the name and keeps the card's current expiry.
- [ ] Toasts render as plain white cards with no colour or icon, matching the system-wide rule.
- [ ] In a company-named modal (e.g. a change confirmation), the entity name renders teal while
      the "Entity" label above it stays the default grey — a specific, easy-to-miss distinction.

## Billing Accounts is not a dry run (read before testing any of the above by hand)

**Never walk the tick → Confirm Subscription Change → "Billing Accounts" → Confirm path against
a real payer's billing account.** Once a company's row is on the account picked, _Confirm_
immediately moves the company (`POST /billing/accounts/move`) and then applies the change — a
trial confirmation, an expired-trial reactivation or a suspension reactivation **charges that
account's card** in the same step, with no further confirmation afterward. There is no "undo"
screen for either action from this app.

Use the dev fixture switches instead wherever they cover the state you need, against the real
app or in isolation:

- `?fixture=A` … `F` on the Manage Subscriptions list and the module page (every Figma state,
  no API calls).
- `?summary=M11` … `N21a` for a specific open-row state, `?result=RU22` … `RNX21a` for a result
  screen.
- `?fixture=A|B|H|I|J|N` on the billing page, `?fixture=A|C|BLOCKED|D|TRIAL|F` on the transfer
  screens.

If a real billing account must be exercised (e.g. before a release that touches §15), use a
disposable payer and a Stripe test-mode card, and confirm the account held nothing of value
before the walk — never the production payer's account.

## Out of scope for this checklist

- **Stripe's own hosted fields and iframes** (`js.stripe.com`) — deliberately kept out of
  Playwright per the docs; their behaviour is covered by unit tests with Stripe stubbed, not by
  a manual click-through here.
- **The email OTP sign-in's inbox step** — ends at a real inbox; not testable in this app alone.
- **Petty Cash Settings and Payment Settings** are this app's tabs since 2026-11-10; their cards'
  items are in [petty-cash-settings.md](petty-cash-settings.md) and
  [payment-settings.md](payment-settings.md) (and their e2e specs).

## See also

- [legal.md](legal.md) — the documents themselves, their fingerprints and the public pages
- [authentication.md](authentication.md) — the gate, the Terms modal, the token rules behind
  the first section.
- [entities.md](entities.md) — the entity list and the module choice screen.
- [profile.md](profile.md) — My Profile, the sidebar's sheet.
- [company-settings.md](company-settings.md) — the settings page, Users, General and Integration.
- [subscriptions.md](subscriptions.md) — the module settings page, Manage Subscriptions,
  transfers and billing accounts; §7 names every automated test these items are derived from.
- `minty-subscription-api/docs/features/subscriptions-api.md` — the API contract behind the
  module settings, list, transfer and billing sections.
