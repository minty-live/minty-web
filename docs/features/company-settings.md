# A company's settings (`features/company-settings` and the shared chrome)

Every company setting lives in this app since 2026-11-10 (owner), on one page with six tabs
(Figma `LGkVZqcyxSIh6pp5ihDjXw`, section 353:999 - the frames are the visual design; behaviour
follows the rules below):

| Tab                                   | Address (`/entity/<shortid>/<name>/settings/…`) | Feature                                                                           |
| ------------------------------------- | ----------------------------------------------- | --------------------------------------------------------------------------------- |
| Users                                 | `users`                                         | `features/company-settings`                                                       |
| General                               | `general`                                       | `features/company-settings`                                                       |
| Integration                           | `integration`                                   | `features/company-settings`                                                       |
| Petty Cash Settings (Petty Cash on)   | `petty-cash`                                    | `features/petty-cash-settings` ([petty-cash-settings.md](petty-cash-settings.md)) |
| Payment Settings (Payment Request on) | `payment`                                       | `features/payment-settings` ([payment-settings.md](payment-settings.md))          |
| Module & Subscription                 | `modules`                                       | `features/subscription` ([subscriptions.md](subscriptions.md) §9)                 |

Users and the old Entity & Integration came from Flask's Jinja pages in phase 2 (2026-10-05); on
2026-11-10 Entity & Integration split into General and Integration, and Petty Cash Settings and
Payment Settings moved in from minty-petty-cash-web and minty-payment-request-web, whose old
addresses now only redirect. accounts-api is the backend for this feature (`/api/me/company/*`,
`hub/company.py`).

## Getting here

- The side rail, from any tab (`lib/settingsTabs.ts`; a module's tab hides when the module is off -
  the page's own module list once loaded, the token's claims until then). **Users hides below shop
  manager** (owner, 2026-11-12; `seesCompanyUsers`, from the token's `role`): accounts-api refuses
  a cashier the list. A token naming no role keeps it, Minty staff visiting see it, and its own page
  keeps its tab.
- The side menu's Settings opens General (`companySettingsPath`'s default, `lib/hubPaths.ts`); the
  module choice's "no module" link opens Module & Subscription.
- From the other apps and old links: accounts-api's `/entity/<co>/settings/users|general|
integration|petty-cash|payment-request|modules` hand over here with a token scoped to the company
  (`hub/redirects.py` `_to_hub_tab`; `payment-request` lands on the `payment` tab). Whatever it
  flashed on the way travels signed in `?flash=` and is shown once as a toast - how a Xero
  connect's outcome arrives on Integration. `?xero_conflict=` rides along the same way when that
  connect was refused because another company holds the organisation.
- The company comes from the address (`components/ui/CompanyFromAddress`); every accounts-api call
  names it with `?entity=`, and accounts-api checks it is one of the person's.

## The page (`components/ui/SettingsPage.tsx`, `SettingsShell.tsx`, `SettingsRail.tsx`)

The app's bar - "‹ Back" and "Settings" (the h1) on the left; the company (building + name) before
the initials and the menu on the right, as in every app's header (`@minty/shared`'s `HeaderBack`
and `HeaderCompany`, the user 2026-11-27) - then the side rail and the tab's cards. The page draws
no company name or "Settings" heading of its own (removed 2026-11-27: the bar says both).

**The side rail (the user, 2026-11-27; onboarding's sub-step menu's look).** The tabs down the side
(plain links, so the leave guard sees each; the open one bold with a teal bar,
`aria-current="page"`), and under the open tab its cards: every element marked
`data-settings-section` inside the content (`SettingsCard` marks itself by its title, or
`railTitle` when the title is more than words; `XeroCard` and the Modules heading mark
themselves), so a card that comes and goes comes and goes in the rail. A card is a button: it
scrolls to the top under the header (`--settings-offset`, the cards' scroll margin) and takes
focus; the address never changes. The card the person is in is marked (`aria-current="location"`,
teal): the last one whose top has reached the line under the header, the last one on screen once
the page cannot scroll on, the one just picked until the jump's scroll settles.

- **Every tab opens and closes** (its chevron, `aria-expanded`; the open tab starts open), so a topic on
  another tab is one click away: another tab's topics are links to its page with the card's
  address, `…/general#section-contacts` (`SETTINGS_TAB_SECTIONS` and `sectionId` in
  `lib/settingsTabs.ts` - a card's id is `sectionId` of its title, so change a title and the list
  together), and the page goes to that card when it arrives.
- From `lg` (1024) the rail is a 220px column that stays in view beside the cards (the column
  caps at 1200).
- Below `lg` a bar under the header names where the person is ("General · Contacts") and opens the
  same rail as a sheet (the scrim, Escape and × close it, Tab stays inside, a pick closes it).
  Phones get every tab and card the desktop has (mobile-first).
  **Scrolling (owner, 2026-11-12):** the page scrolls with the document under the sticky bar - the
  frame no longer locks the window and scrolls inside `<main>` (that drew a second page scroll bar).
  A long account-code list (Petty Cash Settings' codes, Payment Settings' codes) scrolls in its own
  box, at most `min(24rem, 50vh)`, with Select all pinned on top; search still narrows it.

The pieces every tab is built from (`components/ui/SettingsShell.tsx`): `SettingsCard` (white,
radius 14, the frames' edge; a region named by its title), `ReadOnlyNotice`, `LoadState` and
`SettingsDialog` (the frames' dialog: the #111313 scrim at 48%, radius 16, 460px, Escape and the
scrim close it unless busy, focus starts on its first button and returns to the opener).
Buttons: `components/ui/settingsButtons.ts` - `SETTINGS_PRIMARY` (the Minty Action fill
`#3CBCC3` with its teal shadow; hover `#35B2B9`, pressed `#2FA4AB`; disabled grey),
`SETTINGS_OUTLINE`, `SETTINGS_DANGER` (outlined red) and `SETTINGS_DANGER_FILL`; radius 12, 14px
SemiBold, at least 44px. Fields: `components/ui/settingsFields.ts`. Colours are tokens
(`--set-*`, `--action*` in `app/globals.css`), never a hex in a component. Inter stays the body
face (the frames' Plus Jakarta Sans is the wordmark's only, CLAUDE.md).

The browser tab names the tab and the company ("General - <company>", `SETTINGS_TAB_LABELS`,
`lib/companyTitle.ts`, re-exported as each route's `generateMetadata`).

## Users

The members - initials, name, address, role, "You", and "Subscriber" on the person whose card pays
(only they, and only as an admin, can change the company's modules). Per row Flask says what this
person may do: change the role (a select offering the roles below their own, plus Admin for an admin - accounts-api's rule) and remove
(asks first, `ConfirmDialog`; Flask refuses the payer, the last admin and a pending handover's
nominee in its own words). Names are not edited here - each person keeps their own in My Profile.
Invite (shop manager and up): an address (English only, `lib/emailInput.ts`), a role and the
person's first and last name - both required (a new invitee's account is made from them), in the
modal family's frame; Enter sends. Invitations waiting: Resend counts Flask's
cooldown down (`retry_after`), Cancel asks first. An address is drawn as text - the Jinja tab built
these cards with `innerHTML`, which let an invited address run script.

## General (Figma SET-G)

The **Entity name** card - "The name people see for this entity" - with the country and currency
under it (the frame draws only the name; General = name + country + currency, owner 2026-11-10).
The name is an admin's to change; the country and currency an accountant's and up; saved with
only what changed (`PATCH /api/me/company/integration`; the page model is Integration's,
`hooks/useIntegrationTab.ts`). **This is the one place the country changes after the company is
created** (owner, 2026-11-03). Its list is the active countries only - not where GDPR or a
GDPR-like law applies (the user, 2026-12-09), HK, SG, KR, AU, US first - plus the company's own;
accounts-api refuses another inactive one (422). **The currency is fixed once onboarding ends** (the owner, 2026-12-09;
`currency_fixed` in the read, with `currency_locked`): the picker is disabled with "This entity's
currency can't be changed once setup is finished." under it, the currency is never sent (the API
answers 409 `CURRENCY_FIXED`) and a country goes alone. **A company with no currency may set one here
once** (Petty Cash's Setup Required gate and the bill form's no-currency line link here): the
currency rebuilds the company's notes and coins (`hub/cash_settings.py`). In the wizard (status
`onboarding`) a country sent alone brings its own currency. **While the company is connected to
Xero the currency is locked** (the user, 2026-11-24; `currency_locked` in the read): the picker is
disabled with "This entity is connected to Xero, so its currency stays the same as Xero's. To
change it, disconnect Xero first." under it, a country goes alone without bringing its currency,
the currency is never sent (the API answers 409), and a restored browser draft keeps the saved
currency. Connect and Reconnect are refused at the callback when the organisation's base currency
isn't the company's, naming the currency to look for ("…Connect a Xero organisation that uses HKD."): the hand-over's `dialog` notice opens `NoticeDialog` ("Xero wasn't connected",
one Close button) on this tab or, after a first Connect, on the company list - never a 4 s toast. **Save changes** waits for a
change and says "No changes to save yet" beside it; a refusal stays under the form. An emptied
name is never sent: "The entity name is still empty. Add the entity name to continue." shows
under the field once Save is tried or the field is left, and goes as soon as the user types.
Read-only with the reason said above the card.

### Leaving with changes not saved (General)

An unsaved name, country or currency (and only where the viewer may change them) arms the leave
guard, `@minty/shared/leaveGuard`: every way out asks "Leave without saving?" first
(`components/ui/LeaveDialog.tsx`, Figma A-11) - _Discard changes_ puts the saved values back and
goes on, _Go Back_, Escape and the backdrop stay.

What it holds: the side rail, the header's Back and the sidebar's
links - all anchors, caught on `window` in the capture phase, so before their own handlers run -
and Back / Forward, which are soft navigations (the guard keeps a history sentinel for them). A
reload, a typed address and a closed tab leave WITHOUT asking: the only prompt a browser allows
there is its own "Leave site?", and Minty shows no native browser dialog (owner, 2026-11-16). Logout is a button rather than a link, so `components/ui/SideMenu.tsx` asks through
`guardLeave` instead; it has to, because `logOut` clears the token before it navigates.

A SUCCESSFUL save leaves the page clean, so nothing is asked after it. A refused one
does not: the typed values are still there, and still guarded. The draft and the dirty test live in
`hooks/useDetailsDraft.ts` - the form used to hold them and be remounted by a `key`, which the
guard could not see.

### Auto-saved drafts (General; the owner's decisions doc L1, 2026-11-20)

What is typed is kept IN THIS BROWSER as a separate copy, 2 seconds after the last change
(`@minty/shared/drafts` v0.28, `useAutoSaveDraft`), per person and company (`lib/draftScope.ts`:
the token's `user_id` and the settings page's company) - never the real settings, which only the
person's own Save writes. Coming back puts the draft back at once, with no notice (`DraftRestore`,
v0.33; the user, 2026-11-24 - until then `DraftNotice` asked "You have unsaved changes from
10:42." - Restore / Discard). If the saved values changed since (`basedOn` = the fingerprint of
what the API sent), the draft is stale and dropped silently, never restored.

- **The details** (`settings.details`, record `-`, `hooks/useDetailsDraft.ts`): removed by a save
  that went through and by "Discard changes" (the guard's reset). A refused save keeps it. A restored country or currency no longer on its list stays as saved.
- **The add / edit account form** (`settings.account`, record `new` or the account's id,
  `ChartCards.tsx` `AccountForm`; `basedOn` the account's saved fields, none for a new one): put
  back when Add (or that account's Edit) opens again. Removed by a save that went through and by
  **Cancel** (and Escape).
- Removed too after 7 days, and by an explicit sign-out (`lib/logout.ts`: `clearDraftsForUser`
  before the token goes) - never by the 60-minute session expiry (the 401 path), which drafts exist
  to survive. Another person on the same browser never sees them.

## Integration (Figma SET-1, SET-2, SET-2b)

The Xero card (`components/XeroCard.tsx`): the Xero mark, what the connection means and its pill;
under a hairline, Last connected ("01 Sep 2026", Hong Kong's day - `formatInstantDay`; "Never")
and the Xero organisation ("None yet"); then the one thing to do. Four states - two drawn in the
frames, two filling gaps they leave:

- **Not connected** (SET-1): "Not connected to Xero / Reports stay in Minty until you connect.",
  **Connect to Xero** (Reconnect when it was connected once), and "Prefer some help first? Our
  service team can set up the Xero connection with you." (plain text, as drawn - the Minty cat
  on every page is the way to ask; `@minty/shared` has no call to open its chat from a page).
- **Connected** (SET-2): "Connected to Xero / Reports and petty cash publish to <org> in Xero.",
  **Disconnect from Xero** (outlined red), which asks first (SET-2b): "Disconnect from Xero? /
  Minty carries on as normal — reports, petty cash, all of it. They just stop publishing to Xero.
  Your account matches are kept, so reconnecting later is quicker." Cancel / Disconnect. True since
  2026-11-10: a disconnect keeps the organisation, its chart, contacts and mappings
  (accounts-api `xero/services/disconnect.py`). The old dialog said they were cleared.
- **Disconnected** (filled in): `status` `disconnected` with the organisation kept -
  "Disconnected from Xero / Nothing is published to <org> until you reconnect.", **Reconnect to
  Xero**, nothing left to disconnect.
- **Reconnect needed** (filled in): still connected but Xero no longer accepts Minty's sign-in -
  "Xero needs you to sign in again", the same line, Reconnect and Disconnect.

Connect / Reconnect navigate to accounts-api's `/entity/<id>/enter?…&next=/xero_reconnect?entity_id=<id>`.

### Matching a Minty company's accounts to Xero (Settings Phase 2, 2026-11-11; SET-1b, frames 3-5)

A company that keeps its books in Minty (`setup_mode` `minty`, `own_accounts` > 0 in the read):
**Connect to Xero** goes straight to `/xero_reconnect` like any other company - the SET-1b question
("One step before we connect") was removed (the user, 2026-12-11).
Its connect never mirrors (accounts-api `xero/services/matching.py`): it lands on
`/settings/integration/match` (`routes/MatchingScreen.tsx`, `CompanyMatchingPage`). While it isn't
finished (`matching.accounts`, or after Finish `matching.contacts`) the card is a fifth state,
**Matching isn't finished** / "Your accounts stay in Minty until you finish matching them to Xero.",
pill Matching, **Continue matching**.

The page (frame 3, under "Connect to Xero") has two steps (the user, 2026-11-24).

**Accounts.**

- **Every account needs a Xero account**: used or not (nothing is archived any more). Several accounts
  may share one Xero account, each taking Xero's name and keeping its own Minty code and history
  (owner, 2026-12-09; was one each since 2026-11-24) - but a Xero bank account takes one account only.
  Accounts are never merged. **One Xero account, one row, never split (owner, 2026-12-10):** accounts
  sharing a Xero account are one row (the API's `account_ids`; the oldest's `account_id` picks for them
  all), so after a change that moves "bonus" onto "salary" the next page shows salary once.
- The progress: "N of M matched", "K to go", a bar, and "K accounts still need a Xero account before
  you can go on." or "Every account has its Xero account."
- **The accounts still to match come first**, under "Not matched yet", each with its own group under
  its name. Then the matched ones by group ("Bank · 1 of 2 matched"; "Bank" as the Chart of accounts card says, the user 2026-12-10). A row picked stays where
  it is until the page is read again (opening it, Refresh), so nothing jumps while the person works.
- **Each row** shows its most recent code - Xero's once it has one, else its Minty code (the user,
  2026-12-10; the Minty code is kept, never overwritten) - and: the house red `*` on every name (screen readers hear "(required)") and frame 3b's
  orange select until matched, a same-code other-type conflict under the name, and a tick once
  matched.
- **Its Xero account** is a native select of the accounts that fit (a bank only a bank, else the same
  class; "Choose a Xero account"). A Xero account other accounts have is listed and may be picked
  too - "<code> · <name> - also matched to <accounts>" (the API's `held_by`); a bank account another
  account has (`shareable: false`) is disabled - "<code> · <name> - matched to <account>". **Every row starts filled** (the user, 2026-11-25): a
  same code and type, an account's own link, else Minty's closest Xero account by name (the API's
  `pick.guess`). A guessed row keeps the orange select, shows no tick, and says in orange "Filled in
  by Minty. Check it's right." (no button to accept it - the user, 2026-11-25); choosing an account,
  the same one included, makes it the person's: green, with the tick (the select sits on a hidden
  stand-in option carrying the guess's name, because a native select fires no change for its
  current option). The progress card adds "Minty filled in N accounts by name. Check them before you
  finish." Guesses count as matched and never hold Next or Finish. A row left empty (nothing in Xero
  fits, or the person cleared it) shows a suggestion leading the select in its own "Suggested" group
  (never one another account has). The select is the frames' compact one with its own chevron
  (44px on a phone, 36px for a pointer).
- **Picks**: each saves at once (`PATCH /api/me/company/xero/matching`), so the page can be finished
  later. Petty cash and the bank can't share a Xero account (refused with its sentence).
- **Refresh from Xero** pulls an account made there meanwhile ("Nothing in Xero fits? Add the missing
  account in Xero, then Refresh from Xero pulls it in."). Opening
  the page does the same for someone who may edit (`{"throttle": true}`: at most every 2 minutes;
  production, 2026-11-23 - banks made in Xero after the connect never showed). The contacts step has
  the same button (2026-12-09: "Not in the list? Add the contact in Xero, then Refresh from Xero pulls
  it in.") - the one refresh reads Xero's contacts too, and the page stays on that step. Not on the
  after-Finish Try again card (no matching open there).
- **Xero no longer lets Minty read the organisation** (production, 2026-12-03): a refusal with
  `code: "xero_reconnect"` (accounts-api's 409 for Xero's 403, or no Xero token) is not a toast but a box
  under the heading, **Connect to Xero again** with accounts-api's sentence and **Connect to Xero**
  (`xeroConnectUrl`, the Integration card's reconnect). Any other refusal stays a toast.
- The page scrolls as one document (the header is sticky).
- The list's two column headers say **Current account** (the Minty account) and **New account** (its
  Xero account) (the user, 2026-12-11; were "Minty account" / "Xero account"). Each picker's own label
  stays "Xero account for <account>".

**Contacts** - only when there are contacts to ask, and never for a change of the matches (the API's
`contacts.required`). The accounts step's button is then **Next: contacts** ("Step 1 of 2 · Accounts";
off, its reason beside it, until every account is matched). The step asks:

- **Suppliers**: each supplier not yet in the organisation takes its Xero contact (the one of its name
  is picked for it) or a new Xero contact, offered under the supplier's own name with "Minty adds it to
  Xero the first time it's published." beneath (the user, 2026-12-03; was "New in Xero").
- **Petty Cash contacts**: each daily-closing contact still empty ("The customer for cash sales", "The
  person who pays personally", "The person for the cash difference") takes a Xero contact. Xero's books
  need them (production, 2026-11-23: Publish was refused after Finish). This replaces the "Choose your
  Petty Cash contacts" question that came after Finish.

Each answer is `components/ui/Combo` (the searchable picker, the first 50 matches then "Keep typing to
find more") and saves at once (`PATCH .../xero/matching/contacts`). "Back to accounts" returns.

**Matching never merges (the user, 2026-11-25):**

- A Xero contact another contact already has (the API's `held_by`) is listed in a supplier's picker as
  "<name> - matched to <holder>" and can't be picked.
- A Petty Cash contact may take it.
- The step says "A Xero contact another contact already has can't be picked for a supplier. Merge the two
  in Settings first." with **Open your contacts** (General).

**Finish** stays off, its reason beside it, until every account (and every contact) has its answer. It
asks first: "Finish mapping?" - "Are you sure you want to update account code and contacts?" / "Update in
account code and contact cannot be undone." with **Go back** and **Finish** (the user, 2026-12-11: one wording for every case). Each
account takes Xero's code and name, and its Minty code is still kept. Then "Connecting to Xero…", and it goes
back to Integration ("Connected to Xero."). A company the old rules left disconnected (before
2026-11-19) gets **Try again**. On a phone each row stacks (name over its picker). Tests:
`__tests__/matching.test.tsx`.

**Phase 3 (owner, 2026-11-12).** The card's Matching state names why the matching is open (the
accounts API's `matching.reason`): "Your new Xero organisation needs your accounts matched."
(`new_org`), "Some accounts or contacts were added or changed while Xero was disconnected. Match them to
finish reconnecting." (`new_accounts` - the page then shows every account, the ones already matched filled
in and the new ones first: "Match your accounts again"; a row changed while Xero was off says "Changed while
Xero was off. Once you finish, Xero's name and type are kept." - "Xero's name is kept." on a contact - and
the lead warns that anything deleted or archived meanwhile is still in Xero, so it comes back; the user,
2026-11-27), "Xero's chart of accounts changed while you were disconnected. Match your accounts to finish
reconnecting." (`chart_replaced`, owner 2026-12-09: the same organisation, but Xero no longer has an
account Minty's accounts were matched to - the page: "Match your accounts to Xero's new chart" / "Xero's
chart of accounts changed while this entity was disconnected. Match each account to one in the new chart.
Records already in Xero stay as they are."), or **Changing your matches** with **Continue changing** (`change`; publishing goes
on). A connected company's card offers **Change matches** (`XERO_SETTINGS_UPDATE`): it starts the
change (`POST .../xero/matching/change`) and opens the same page, every account on its current Xero
account, with **Cancel** beside Finish. The page's heading and lead follow the reason (Finish's own
confirm, which also did, was removed 2026-12-11).
Tests: `features/company-settings/__tests__/matching.test.tsx`.

### The organisation is already in use (2026-10-09)

One Xero organisation belongs to one company, so Flask refuses a connect that picks one another
company holds — the person's **own** other company included, which until 2026-10-09 connected
anyway and silently unlinked it (a plain success message, no error, and the other company lost
Xero with nobody told).

The refusal comes back with a toast AND `?xero_conflict=`, signed like `?flash=` and read once;
`/api/me/company/integration` answers it as `xero_conflict` (which company, the organisation's
name, and whether this person may free it). That raises **"That Xero organisation is taken"**
(`XeroConflictDialog`, the `ConfirmDialog` frame) — a dialog, not a toast alone, because the way
on is a real disconnect of another company and that is asked for:

- _**Move it here**_ (orange) → `POST /api/me/company/xero/release` with the **other** company's
  id, which Flask authorizes on that company (`XERO_SETTINGS_UPDATE` there) and leaves
  `disconnected`; then the browser goes back through `/xero_reconnect` for this one. Two steps,
  because the refused attempt's grant was handed back to Xero.
- **No permission there, or not development** → no _Move it here_ (Flask sends `can_move`
  true only when `APP_ENV=development`, and refuses the release elsewhere; owner, 2026-11-03),
  only "disconnect it from <company> first, then connect again" and _Close_.
- _**Go back**_, Escape and the backdrop change nothing, on either company.

A refused release stays **in** the dialog (`role="alert"`) and it stays open to retry — the
success case leaves the page, so a toast would not outlive it.

## Tests

`features/company-settings/__tests__/screens.test.tsx` (the chrome's six tabs; Users: each row's
offers, the address as text, a role change, a refused removal keeping its dialog, the invite, the
cooldown, the flashed notice; General: SET-G's card and "No changes to save yet", a save of only
what changed, the empty name, read-only, the leave guard's cases, the auto-saved draft - kept after
2 s, put back at once with no notice, removed by a save and by Discard changes, kept by a refused
save, stale dropped; Integration: SET-1, SET-2 and
SET-2b, the disconnected and reconnect-needed states, read-only, the refused connect and its
move), `__tests__/reexports.test.ts`, `lib/__tests__/settingsTabs.test.ts`,
`e2e/12_company_settings.spec.ts` (what only a real browser shows: the browser's own Back held by
the sentinel, the header's Back link, Disconnect from Xero, the side rail and its phone menu (a card
jumped to from the menu), and nothing wider than the screen at 360 / 768 / 1440;
`components/ui/__tests__/SettingsRail.test.tsx` holds the rail itself). The guard itself: `@minty/shared`'s `leaveGuard` tests. accounts-api's
side: `hub/tests/test_redirects.py` (the hand-overs), `hub/tests/` for `/api/me/company/*`.

## General: the chart of accounts and contacts (`components/ChartSection.tsx`, `ChartCards.tsx`)

On **General**, under the company's details (owner, 2026-11-12: its own tab first, merged into
General the same day so the tab row fits): the company's chart of accounts and its contacts,
added, edited and deleted in one place. General's view-only line covers it (the same roles).

### Where the work is done

The page calls accounts-api's company door - `GET/POST /api/me/company/accounts`,
`PATCH/DELETE /api/me/company/accounts/<id>`, the same for `contacts`, the company as `?entity=` -
which checks the person and hands the work to minty-onboarding-api, the ONE implementation of a
company's accounts and contacts (the owner's choice that day; its `docs/features/wizard-api.md`).
Each read carries `permissions` (`add`, `edit`, `delete`): the page draws its buttons from them,
never from a role. Viewing is cashier and up; changing is accountant and up.

### The rules the page shows

- **Every row is the company's own copy, to edit and delete** (owner, 2026-11-12): the accounts and
  contacts it made, those from its Xero, and its copies of Minty's starter chart and template
  contacts - marked **Comes with Minty** (`source` `template`), a label of where they came from.
  Minty's own list is never touched. Only the hidden system accounts daily closing needs stay out of
  the list.
- **Live on Xero: no account is added, changed or deleted here** (the user, 2026-11-23). While the
  reads' `xero_live` is true, the Chart of accounts card has no Add button and no row has Edit or
  Delete, and it says "Your entity is connected to Xero, so accounts are added and
  changed in Xero, and Minty follows." The API refuses all three (409, "This company is connected to
  Xero, so accounts are added and changed in Xero. Make the change there, and Minty follows."). It is
  Xero, not the role: the card isn't drawn view-only.
- **Contacts, live or not** (the user, 2026-11-23): Add a contact stays. While live it is made in
  Xero too (C5: Xero's contact of the name linked, else made there as a supplier), so it is then
  linked and changed in Xero only; a contact made in Minty and not in Xero yet keeps Edit and Delete.
- **Xero off** (disconnected, part-way through matching, or never connected): the changes are the
  company's own; a row already linked to Xero waits for Xero (below).
- **Add an account** works as Petty Cash Settings' Add New Method (owner, 2026-11-12): an
  **Account** dropdown of Minty's accounts (`minty_accounts` in the read: the starter chart for the
  company's country, every business type's, one per name, less the hidden system rows and any the
  company has) with "Type an account name to add a new account" on top as it opens. One picked is
  shown with its code, type and description (no other line - owner, 2026-11-12), and added as it
  is - Minty's copy, the company's to change from then on (`POST {template_id}`). A typed name that isn't there offers "+ Add
  '<name>' as a new account", which opens the fields for the company's own: Type, then Code - the
  next free code for the type filled in ("478 is the next free code for Expense. You can change
  it."; it follows the type until the person types a code) - Name (the typed name), Description.
  The Type list has no Bank (the user, 2026-12-09: no bank account is made by hand - the API
  refuses it too); editing a bank account still shows Bank, its type.
  Nothing picked says "Pick one of Minty's accounts, or type a name to add your own." The dropdown
  is `components/ui/Combo` - Petty Cash Settings' picker, shared since that day. **Rename** a
  contact; **Add a contact**.
- **Checked as typed** (`lib/rules.ts`, the API's own words): too long, a bad character, a code or
  name already taken; an empty field says so only after a refused Save. Required fields carry the
  red asterisk and a screen-reader "(required)".
- **Add and Edit open inline** at the top of their card, above the search and the list - no dialog
  (owner, 2026-11-12, as Petty Cash Settings' Add New Method); the card's Add button hides while
  the form is open; Cancel or Escape closes it.
- **Deleted or archived, then added again** (the same account code, name and type, or the same contact
  name): that one comes back with "<name> is back.", never a second one. Adding never writes to Xero.
- **Contacts are archived, never deleted** (owner, 2026-12-02: like Xero). A contact row has **Archive**
  (Material Symbols `archive`, neutral hover; `aria-label` "Archive <name>") where an account has the bin,
  used or not. Which contact rows have which buttons (`ContactsCard`: `mayEditContact`,
  `mayArchiveContact`; Archive needs the delete right, Restore the add right):

  | Contact                  | Live on Xero                       | Matching open          | Xero off / never had Xero |
  | ------------------------ | ---------------------------------- | ---------------------- | ------------------------- |
  | Made in Minty (unlinked) | Edit, Archive                      | Edit, Archive          | Edit, Archive             |
  | Linked to Xero           | Archive (in Xero too); no Edit     | none                   | Edit, Archive             |
  | Archived list            | Restore (a linked one in Xero too) | Restore, unlinked only | Restore                   |

  Archive opens `ArchiveContactDialog` (`ConfirmDialog`): "Archive <name>?" - "It stays on its expenses
  and bills and leaves the pickers. Restore it any time.", plus "It's archived in Xero too." for a linked
  contact while live; **Archive** sends `POST .../contacts/<id>/archive`, Go back nothing. One daily
  closing uses (the read's `used_note` with `can_archive` false) opens "<name> can't be archived" with the
  API's sentence, **Merge contacts** (the merge mode, it ticked) and Close. A refusal - Xero's own, say an
  outstanding balance - is its toast and the row stays. While live the card says "Contacts linked to Xero
  are renamed in Xero, and Minty follows. Archiving one here archives it in Xero too."

- **An account's delete asks first**: "Delete <name>?" - "This can't be undone." A row linked to Xero
  (deleted only with Xero off) adds "Xero still has it, so it comes back when you reconnect. Archive it in
  Xero to keep it out." (`deleteNote`).
- **A used account isn't deleted: Archive instead** (the user, 2026-11-27; the read's `used`,
  `used_note`, `can_archive`): its bin opens `ConfirmDialog` "Archive <name> instead?" with the API's
  sentence ("<name> is used by 12 expenses and 3 bills. Archive it instead.") and "Archived, it's left out
  of the lists for new expenses and bills, and stays on the old ones. You can restore it at any time." -
  **Archive** sends `POST .../<id>/archive`. One daily closing uses opens "<name> can't be deleted" with
  "<name> is used in Petty Cash Settings. Choose another account there first." and only Close. A delete
  the list thought unused but the API refuses with `can_archive` opens the same Archive question with the
  API's sentence.
- **Archived rows** (the reads' `archived_accounts` / `archived_contacts`): folded under each list as
  "Archived accounts (N)" / "Archived contacts (N)", each with **Restore** (`POST .../<id>/restore`; the
  add right; an account not while live; contacts as the table above).
- **A row linked to Xero while Xero is off** (disconnected; the reads' `xero_live` false and
  `matching_open` false; the user, 2026-11-27): its badge reads "Linked to Xero" rather than "In Xero", it
  has Edit and Delete (a contact: Edit and Archive) like Minty's own, and the card says "Xero is disconnected, so you can change accounts
  (contacts) linked to Xero here. When you reconnect, you match them with Xero again." While a matching is
  open (`matching_open`) linked rows have no Edit, Delete or Archive and the card says "Accounts (Contacts) linked
  to Xero can't be changed while the Xero matching is open. Finish or close it under Integration."
- **The most recent code** (the user, 2026-12-10; was Minty Code + Xero Code since 2026-11-24): a row's
  title is Xero's code and name once linked ("400100 - Salary"), else its Minty code; no "Xero code"
  badge. Xero never overwrites the Minty code (minty-db v0.18), and the search still finds either code.
- **One Xero account, one row** (owner, 2026-12-10): several accounts on one Xero account are one row
  (the API's `shared`), with no Edit or Delete (the API refuses them too); "Map it" stays.
- **Accounts are never merged** (the user, 2026-11-24): no account row has Merge, and "<name> can't be
  deleted" offers no Merge instead for an account. Contacts keep theirs.
- **A view-only person** sees both lists and "You can see these, but only an Accountant or an
  Admin can change them."
- Each list has a search; a long list scrolls in its own box (at most `min(28rem, 60vh)`), the
  account groups' headings pinned as it scrolls.

### Tests

`features/company-settings/__tests__/` - `chartRules`, `chart` (the lists, the locks, add with the
next code, a refused Save's field sentence, delete's confirm, a contact's taken name, view-only, a
failed read, the account form's auto-saved draft: put back at once, Cancel, a save, stale
dropped; live on Xero: no Add, Edit, Delete or Merge on accounts; both codes; the Xero-style contact merge: several ticked, the kept one, Xero connected, Merge instead);
e2e `13_chart.spec.ts` (live on Xero at 360 / 768 / 1440 too).

## Merging, linked accounts and accounts gone from Xero (the owner's decisions doc, 2026-11-19)

- **Merge (M1-M4, D3) - contacts only, the Xero way (the user, 2026-11-25)**:
  - **Merge contacts** (the Contacts card's action, `COA_DELETE`, two or more contacts) turns the list into
    tick boxes. Only the company's own rows can be ticked; search still filters. Merging and matching are
    separate concepts.
  - A panel (under the list on a phone, on its right from `lg`) says "N contacts ticked". It has a **Keep
    this one** dropdown of only the ticked contacts - a merge never makes a new contact - and the line
    "<A> and <B> merge into <C>. <C> stays; the others leave every list. Xero isn't changed."
  - **Merge** is off, its reason beside it: "Tick at least two contacts.", "Choose the one to keep.", or,
    while Xero is connected and a ticked contact is in Xero, "In Xero already: ... merge them in Xero first,
    and Minty follows at the next sync." Contacts only in Minty still merge here. While Xero is off,
    contacts linked to it merge here too, and the panel warns: "<name> is linked to Xero. Xero keeps it
    as a separate contact: merge it there too when you reconnect." (the user's pick, 2026-11-25).
  - Merge asks with `ConfirmDialog` ("Merge 2 contacts into <C>?", "The records of <A> and <B> move to <C>,
    and they leave every list. Xero isn't changed. This can't be undone."), then sends
    `POST /api/me/company/contacts/merge {ids, keep}`. **Cancel** leaves merge mode.
  - A used contact's "<name> can't be deleted" box has **Merge instead**: merge mode with that contact
    ticked.
  - Accounts are never merged (the user, 2026-11-24): no account Merge, and accounts-api's account route
    is gone.
- **An account or contact linked to Xero is changed in Xero only while live** (the user, 2026-11-19;
  with Xero off it is the company's own since 2026-11-27, above): no Edit or Delete on it (a contact keeps
  Merge), and the contacts card says "Contacts linked to Xero are changed in Xero, and Minty follows."
  Since 2026-11-23 (the user) a company live on Xero has no Add, Edit or Delete on any account - see "The
  rules the page shows". A rename that goes through relabels the bills on it (accounts-api's
  `bill_text`, from the hub's door).
- **An account gone from Xero (A3)**: badge "Archived in Xero", the doc's sentence and **Map it** - the
  matching page for that one account (`.../settings/integration/match?account=<id>`, `MatchingScreen`'s
  `OneAccount`): the account as a matching row, the Xero accounts of its kind, Save. A Xero account another
  account holds is refused and named in the page ("<other> is already linked to that Xero account. Choose a
  different Xero account."); there is no merge.
- Tests: `__tests__/chart.test.tsx`, `__tests__/matching.test.tsx`.

**Disconnect during matching (the user, 2026-11-19)**: the Xero card's "Matching isn't finished" state
offers **Disconnect from Xero** beside Continue matching; accounts-api closes the matching (and, for a
first matching never finished, drops the organisation).
