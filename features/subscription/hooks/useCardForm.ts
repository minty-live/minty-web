"use client";

/**
 * The billing page's two card screens (Figma 08-Y "Add a card" and 08-D "Edit card details"),
 * and the new billing account form in the billing-account sheet (onboarding's 01-D).
 *
 * ADDING (`useAddCard`) is three server trips in this order, and the last is not optional:
 *   1. `startCardSetup` - a SetupIntent, opened with no customer when the payer has none, so
 *      abandoning the screen leaves nothing behind;
 *   2. `stripe.confirmSetup` - the browser to Stripe, DIRECTLY. The number is typed into
 *      Stripe's own iframe and never reaches this app, Minty, or any log. That is what keeps
 *      us out of PCI scope, and nothing here may be changed to read a card number;
 *   3. `confirmCardSetup` - Minty finds out what happened. For a FIRST card this is what
 *      creates the customer and attaches the method; skip it and the card is saved to nothing.
 * Step 2 lives in `components/CardCaptureForm.tsx` (it needs Stripe's Elements); this hook owns
 * 1 and 3 and where the screen goes afterwards - back to the billing account's page with
 * `?added=<card>`, which is what draws 08-N / 08-S. A card added from an account's page goes ON
 * that account (`billing_group_id`), as a spare until the payer makes it the one it charges.
 *
 * OPENING A BILLING ACCOUNT (`useNewAccount`) is the same three trips with the account's
 * identity - a company to bill and an email for invoices - riding on step 3, which is what opens
 * the account on the new card. Both are REQUIRED and checked before step 2 (the Stripe call
 * cannot be taken back). It navigates nowhere: the sheet it is drawn in says what happened
 * (01-J) and the page under it adopts the new account. Opened from "Change billing account",
 * the company it was for is then moved onto it.
 *
 * EDITING (`useEditCard`) changes only what Stripe allows to change on a saved card: the name
 * on it and its expiry. A different NUMBER is a different payment method, which is why the
 * design says "To use a different number, add a new card" and the number field is disabled.
 */

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";

import { ApiError } from "@/lib/apiClient";
import { guardLeave } from "@minty/shared/leaveGuard";

import {
  fetchBillingAccounts,
  fetchPaymentMethods,
  moveCompanyToAccount,
  startCardSetup,
  updatePaymentMethod,
  type BillingAccountChoice,
  type BillingAccounts,
  type ConfirmedCard,
  type PayerPaymentMethods,
  type SavedPaymentMethod,
  type SetupIntentHandle,
} from "@/features/subscription/api/payerPortal";
import {
  MULTI_BILLING_ACCOUNTS,
  findAccount,
  validateIdentity,
  type IdentityErrors,
  type IdentityFields,
} from "@/features/subscription/lib/billingAccounts";
import { BILLING, moduleRoutes } from "@/features/subscription/lib/paths";

export const SETUP_FAILED = "The card form didn’t open. Mind trying again?";
export const CARD_NOT_FOUND = "That card isn’t on your billing account.";
export const SAVE_FAILED = "That didn’t save. Mind trying again?";
export const EXPIRY_INVALID = "That expiry date doesn’t look right - month 1-12, and a year.";

function sentence(err: unknown, fallback: string): string {
  return err instanceof ApiError ? err.message : fallback;
}

export type SetupIntentState = {
  status: "loading" | "ready" | "error";
  error: string | null;
  /** The SetupIntent the form mounts against; one per visit, never re-opened under the form. */
  handle: SetupIntentHandle | null;
  /** True when this is the first card: the server makes a first card the default by itself. */
  firstCard: boolean;
  retry: () => void;
};

/**
 * Step 1 on its own — opening a SetupIntent and asking whether this is the account's first card.
 *
 * Shared by the two ways a card is added, both onto a BILLING ACCOUNT: 08-Y (`useAddCard`, onto
 * the account whose page asked) and the billing-account sheet (`useNewAccount`, a card that
 * opens one). What differs is only where the screen goes afterwards, which is the caller's.
 *
 * `enabled`: false opens nothing - `useAddCard` reached with no account to put the card on
 * leaves for the billing page instead, and must not leave an abandoned intent behind.
 */
export function useSetupIntent({
  enabled = true,
  fixture,
}: { enabled?: boolean; fixture?: string | null } = {}): SetupIntentState {
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState<string | null>(null);
  const [handle, setHandle] = useState<SetupIntentHandle | null>(null);
  const [firstCard, setFirstCard] = useState(false);
  const [generation, setGeneration] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    let live = true;
    (async () => {
      try {
        if (process.env.NODE_ENV !== "production" && fixture) {
          // Dev only: the screen around the form, without opening a real SetupIntent.
          setHandle({ client_secret: "", publishable_key: "", setup_intent: "seti_fixture" });
          setFirstCard(fixture === "H");
          setStatus("ready");
          return;
        }
        // The wallet says whether this is the first card; it must not stop the form opening.
        const [opened, wallet] = await Promise.all([
          startCardSetup(),
          fetchPaymentMethods().catch(() => null),
        ]);
        if (!live) return;
        setHandle(opened);
        // A wallet that could not be read is UNKNOWN, not empty: the line only claims a first
        // card when the server actually said the account has none.
        setFirstCard(wallet ? wallet.methods.length === 0 : false);
        setError(null);
        setStatus("ready");
      } catch (err) {
        if (!live) return;
        setError(sentence(err, SETUP_FAILED));
        setStatus("error");
      }
    })();
    return () => {
      live = false;
    };
  }, [enabled, fixture, generation]);

  return {
    status,
    error,
    handle,
    firstCard,
    retry: useCallback(() => {
      setStatus("loading");
      setGeneration((g) => g + 1);
    }, []),
  };
}

export type UseAddCardResult = SetupIntentState & {
  /** Which account the card goes on - the page it was added from. */
  account: BillingAccountChoice | null;
  /** That account's address country (ISO alpha-2), where the new card's address starts. */
  country: string | null;
  /** One card per subscriber: the account already charges a card, so this CHANGES it. */
  replacing: boolean;
  /** Step 3: what the form calls once Stripe has the card. */
  saved: (methods: PayerPaymentMethods, paymentMethodId: string | null) => void;
  cancel: () => void;
};

/**
 * 08-Y. A card is added to ONE billing account (`?account=`) or not at all (the user,
 * 2026-10-01: "must be only attached to the billing account"). Reached without one - an old link,
 * a hand-typed URL - it opens no SetupIntent and goes to the billing page, where a card is added
 * from an account's own page or opens a new account in the sheet.
 *
 * ONE CARD PER SUBSCRIBER (owner, 2026-12-12; `MULTI_BILLING_ACCOUNTS` off): this is "Change
 * card" / "Add card". The card REPLACES the account's card (the server detaches the old one, and
 * charges a past-due account's unpaid invoice to the new one), the account is the payer's one
 * account when the link names none (`BILLING.change`), and saving goes back to the company's row
 * in Manage Subscriptions when it came from one (`entity`), else to the billing page, saying
 * `?changed=` what the change did.
 */
export function useAddCard({
  fixture,
  accountId: named = null,
  entity = null,
}: {
  fixture?: string | null;
  accountId?: string | null;
  /** "Change card" from this company's row: saving goes back to it. */
  entity?: string | null;
} = {}): UseAddCardResult {
  const router = useRouter();
  const isFixture = process.env.NODE_ENV !== "production" && Boolean(fixture);
  // One card per subscriber: the payer's one account when the link names none; undefined while
  // it is read, null when they have none.
  const [found, setFound] = useState<{
    id: string | null;
    country: string | null;
    hasCard: boolean;
  }>();
  const resolving = !MULTI_BILLING_ACCOUNTS && !named;
  const accountId = named ?? (resolving ? (found?.id ?? null) : null);
  const opened = useSetupIntent({ fixture, enabled: Boolean(accountId) });
  const account = useMemo(() => (accountId ? { billingGroupId: accountId } : null), [accountId]);
  useEffect(() => {
    if ((!named && !resolving) || isFixture) return;
    let live = true;
    fetchBillingAccounts().then(
      (answer) => {
        if (!live) return;
        const one = named ? findAccount(answer, named) : (answer.accounts[0] ?? null);
        setFound({
          id: one?.id ?? null,
          country: one?.address?.country ?? null,
          hasCard: Boolean(one?.card),
        });
      },
      (err) => {
        // Only a starting value: the form still opens, on Stripe's own guess.
        console.warn("Billing accounts unreadable; the card address starts on Stripe's guess", err);
        if (live) setFound({ id: named, country: null, hasCard: Boolean(named) });
      },
    );
    return () => {
      live = false;
    };
  }, [named, resolving, isFixture]);
  // The account's own address country, where the new card's address starts; undefined while it
  // is read. Read alongside the SetupIntent, not after it, so it costs no wait.
  const country = !accountId && !resolving ? null : isFixture ? null : found?.country;

  const home = entity ? moduleRoutes(entity).manage : "";
  useEffect(() => {
    if (resolving ? found !== undefined && !found.id : !accountId)
      router.replace(home || BILLING.account({}));
  }, [resolving, found, accountId, router, home]);

  const saved = useCallback(
    (methods: PayerPaymentMethods, paymentMethodId: string | null) => {
      if (!MULTI_BILLING_ACCOUNTS) {
        // What the change did: "paid" / "failed" when the account was past due and the new card
        // was charged at once (the server's `retry`), else simply "card".
        const changed = (methods as ConfirmedCard).retry?.status ?? "card";
        router.push(home || BILLING.changed(accountId, changed));
        return;
      }
      // The id Stripe confirmed, else the newest card the server now holds - the billing page
      // needs one to name in 08-N / 08-S, and "the card that wasn't there before" is it.
      const id = paymentMethodId ?? methods.methods.at(-1)?.id ?? "";
      router.push(id ? BILLING.added(id, accountId) : BILLING.account({ id: accountId }));
    },
    [router, accountId, home],
  );

  return {
    ...opened,
    // Stripe takes a starting country only when its form mounts, so the form waits for it.
    status: opened.status === "ready" && country === undefined ? "loading" : opened.status,
    country: country ?? null,
    account,
    replacing: !MULTI_BILLING_ACCOUNTS && Boolean(found?.hasCard ?? named),
    saved,
    cancel: useCallback(
      () => router.push(home || BILLING.account({ id: accountId })),
      [router, accountId, home],
    ),
  };
}

/**
 * What opening a billing account came to: what 01-J shows, and what the page under the sheet
 * adopts when the payer says Done.
 */
export type OpenedAccount = {
  /** The account the card opened. Null only if the API named none - it opens one in the same request. */
  accountId: string | null;
  /** The payer's accounts as they now stand: the move's answer, else a fresh read; null if that read failed. */
  accounts: BillingAccounts | null;
  /** The company moved onto it (from "Change billing account")... */
  moved: string | null;
  /** ...or the one that should have been and was refused - it stays where it was. */
  moveFailed: string | null;
  /** 01-J's subject. Null when the saved card cannot be named, and the sheet finishes without it. */
  card: SavedPaymentMethod | null;
  /** The card is the one the new account CHARGES - what 01-J's second line says. */
  isDefault: boolean;
};

export type UseNewAccountResult = SetupIntentState & {
  identity: IdentityFields;
  errors: IdentityErrors;
  setField: (field: keyof IdentityFields, value: string) => void;
  /** The form's gate before Stripe: false keeps the card from being confirmed at all. */
  beforeConfirm: () => boolean;
  /** The account the confirmed card OPENS. */
  account: BillingAccountChoice;
  /** After step 3 (the account is open): move the company it was for, read the accounts, report. */
  saved: (confirmed: ConfirmedCard, paymentMethodId: string | null) => Promise<void>;
};

/**
 * "New billing account": a new card, and the company and email it bills under - which is what
 * OPENS the account (the API does both in the confirm). `move` is the company it was opened
 * for, from "Change billing account": once open, that company moves onto it. A refused move
 * does not undo anything - the account exists either way - so it is reported, not thrown.
 * `onSaved` hears the outcome; nothing here navigates.
 */
export function useNewAccount({
  move = null,
  fixture,
  onSaved,
}: {
  move?: string | null;
  fixture?: string | null;
  onSaved: (opened: OpenedAccount) => void;
}): UseNewAccountResult {
  const opened = useSetupIntent({ fixture });
  const [identity, setIdentity] = useState<IdentityFields>({ company: "", email: "" });
  const [errors, setErrors] = useState<IdentityErrors>({});

  const setField = useCallback((field: keyof IdentityFields, value: string) => {
    setIdentity((f) => ({ ...f, [field]: value }));
    setErrors((e) => ({ ...e, [field]: undefined }));
  }, []);

  const beforeConfirm = useCallback(() => {
    const found = validateIdentity(identity);
    setErrors(found);
    return !found.company && !found.email;
  }, [identity]);

  const account = useMemo(
    () => ({ company: identity.company.trim(), email: identity.email.trim() }),
    [identity],
  );

  const saved = useCallback(
    async (confirmed: ConfirmedCard, paymentMethodId: string | null) => {
      const accountId = confirmed.account?.id ?? null;
      let accounts: BillingAccounts | null = null;
      let moved: string | null = null;
      let moveFailed: string | null = null;
      if (accountId && move) {
        try {
          accounts = await moveCompanyToAccount(move, accountId);
          moved = move;
        } catch {
          moveFailed = move;
        }
      }
      // The page the sheet closes onto must hold the new account: the move answered with the
      // accounts; otherwise they are read again. A failed read is reported as null, and the
      // page reads everything again rather than show a list without the account in it.
      accounts ??= await fetchBillingAccounts().catch(() => null);
      // 01-J names the card that was saved, so it is shown only when that card can be found.
      const card = paymentMethodId
        ? (confirmed.methods?.find((m) => m.id === paymentMethodId) ?? null)
        : null;
      onSaved({
        accountId,
        accounts,
        moved,
        moveFailed,
        card,
        isDefault: Boolean(card && confirmed.account?.default_id === card.id),
      });
    },
    [move, onSaved],
  );

  return {
    ...opened,
    identity,
    errors,
    setField,
    beforeConfirm,
    account,
    saved,
  };
}

export type CardFields = { name: string; expMonth: string; expYear: string };

/** What is saved on the card, in the boxes' own shape - what the form opens on and goes back to. */
function savedCardFields(card: SavedPaymentMethod | null): CardFields {
  return {
    name: card?.cardholder ?? "",
    expMonth: card?.exp_month ? String(card.exp_month).padStart(2, "0") : "",
    expYear: card?.exp_year ? String(card.exp_year).slice(-2) : "",
  };
}

export type UseEditCardResult = {
  status: "loading" | "ready" | "error";
  error: string | null;
  card: SavedPaymentMethod | null;
  fields: CardFields;
  setField: (field: keyof CardFields, value: string) => void;
  dirty: boolean;
  busy: boolean;
  saveError: string | null;
  save: () => Promise<void>;
  /** "Discard changes" (the leave guard): the card's saved values back. */
  reset: () => void;
  /** Leaving without saving asks first (`lib/leaveGuard.ts`). */
  cancel: () => void;
};

/** "12 / 27" - the two boxes the design draws as one field. */
export function expiryText(fields: CardFields): string {
  return `${fields.expMonth} / ${fields.expYear}`;
}

export function useEditCard({
  cardId,
  accountId = null,
  fixture,
}: {
  cardId?: string | null;
  /** The billing account whose page the edit came from - where it goes back to. */
  accountId?: string | null;
  fixture?: string | null;
}): UseEditCardResult {
  const router = useRouter();
  const [loaded, setLoaded] = useState<"loading" | "ready" | "error">("loading");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [card, setCard] = useState<SavedPaymentMethod | null>(null);
  const [fields, setFields] = useState<CardFields>({ name: "", expMonth: "", expYear: "" });
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  // No card in the URL is not a failed read - it is a screen opened without a subject, which
  // the effect below never runs for (derived here so nothing is set during a render).
  const status = cardId ? loaded : "error";
  const error = cardId ? loadError : CARD_NOT_FOUND;

  useEffect(() => {
    if (!cardId) return;
    let live = true;
    (async () => {
      try {
        let wallet: PayerPaymentMethods;
        if (process.env.NODE_ENV !== "production" && fixture) {
          const f = await import("@/features/subscription/__fixtures__/billing");
          wallet = f.isBillingFixture(fixture) ? f.BILLING_FIXTURES[fixture] : f.WALLET_TWO;
        } else {
          wallet = await fetchPaymentMethods();
        }
        if (!live) return;
        const found = wallet.methods.find((m) => m.id === cardId) ?? null;
        if (!found) {
          setLoadError(CARD_NOT_FOUND);
          setLoaded("error");
          return;
        }
        setCard(found);
        setFields(savedCardFields(found));
        setLoadError(null);
        setLoaded("ready");
      } catch (err) {
        if (!live) return;
        setLoadError(sentence(err, SAVE_FAILED));
        setLoaded("error");
      }
    })();
    return () => {
      live = false;
    };
  }, [cardId, fixture]);

  const setField = useCallback((field: keyof CardFields, value: string) => {
    setFields((f) => ({
      ...f,
      [field]: field === "name" ? value : value.replace(/\D/g, "").slice(0, 2),
    }));
  }, []);

  const dirty = useMemo(() => {
    if (!card) return false;
    const saved = savedCardFields(card);
    return (
      fields.name !== saved.name ||
      fields.expMonth !== saved.expMonth ||
      fields.expYear !== saved.expYear
    );
  }, [card, fields]);

  const save = useCallback(async () => {
    if (!card || busy) return;
    setBusy(true);
    setSaveError(null);
    const month = Number(fields.expMonth);
    const year = Number(fields.expYear);
    // An expiry we cannot use is REFUSED, not quietly dropped. It used to fall out of the
    // payload here and the save then reported success and navigated away, so typing 13/99
    // looked like it had worked while nothing changed (CLAUDE.md: fail loudly).
    const expiryUsable = month >= 1 && month <= 12 && year > 0;
    const expiryGiven = fields.expMonth.trim() !== "" || fields.expYear.trim() !== "";
    if (expiryGiven && !expiryUsable) {
      setSaveError(EXPIRY_INVALID);
      setBusy(false);
      return;
    }
    try {
      await updatePaymentMethod(card.id, {
        name: fields.name,
        // A two-digit year is this century's: Stripe wants the full one.
        ...(expiryUsable ? { exp_month: month, exp_year: year < 100 ? 2000 + year : year } : {}),
      });
      router.push(BILLING.account({ id: accountId }));
    } catch (err) {
      setSaveError(sentence(err, SAVE_FAILED));
      setBusy(false);
    }
  }, [card, fields, busy, router, accountId]);

  return {
    status,
    error,
    card,
    fields,
    setField,
    dirty,
    busy,
    saveError,
    save,
    reset: useCallback(() => {
      setFields(savedCardFields(card));
      setSaveError(null);
    }, [card]),
    cancel: useCallback(
      () => guardLeave(() => router.push(BILLING.account({ id: accountId }))),
      [router, accountId],
    ),
  };
}
