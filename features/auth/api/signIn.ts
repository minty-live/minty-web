/**
 * Sign-in's calls - all Flask's (Minty `blueprints/auth/routes/email_auth.py`, `blueprints/legal`),
 * all made before there is anyone to name, so no bearer and no re-handoff: plain cross-origin
 * `fetch` (Flask allows any origin here and the routes take no session). A refusal rejects with
 * the shell's `ApiError` carrying Flask's own sentence (`{message}` on the auth routes).
 *
 * Signing in ends on Flask's origin: the code's verify answers a one-shot hand-off URL there
 * (`/auth/email/handoff`), which sets Flask's session and goes on - to the hub's list.
 */

import { ApiError, HOUSE_FALLBACK } from "@/lib/apiClient";
import { env } from "@/lib/env";
import { withReturnOrigin } from "@/lib/handoff";
import { fetchLegalDocument } from "@/lib/legal/client";
import { PRIVACY, TERMS, type LegalDocumentBody } from "@minty/shared/legal";

import type { ConfirmContext } from "@/features/auth/lib/handover";

const UNREACHABLE = "I couldn't reach the server. Mind trying again?";

type FlaskAnswer = { status?: string; message?: string; error?: string; [key: string]: unknown };

async function call(path: string, init: RequestInit = {}): Promise<FlaskAnswer> {
  let res: Response;
  try {
    res = await fetch(`${env.ACCOUNTS_API_URL}${path}`, {
      ...init,
      credentials: "omit",
      headers: {
        Accept: "application/json",
        ...(init.body ? { "Content-Type": "application/json" } : {}),
      },
    });
  } catch (err) {
    console.error(`[sign-in] ${path} could not be reached`, err);
    throw new ApiError(0, UNREACHABLE);
  }
  let body: FlaskAnswer = {};
  try {
    body = (await res.json()) as FlaskAnswer;
  } catch {
    // a non-JSON answer: only its status says anything
  }
  if (!res.ok || body.status === "error") {
    const sentence =
      typeof body.message === "string"
        ? body.message
        : typeof body.error === "string"
          ? body.error
          : "";
    throw new ApiError(res.status, sentence || HOUSE_FALLBACK, body);
  }
  return body;
}

const post = (path: string, json: unknown) =>
  call(path, { method: "POST", body: JSON.stringify(json) });

/**
 * Email a six-digit code. `login` asks accounts-api to refuse an address with no account before
 * anything is sent: 404 with `action: "signup"` (`isNotSignedUp`), which the page turns into a
 * question - Continue opens the sign-up with the address. Sign-up (`mode: "signup"`) is for a new
 * address only: one that has an account is refused, 409 with `action: "login"`
 * (`isAlreadySignedUp`), and the page offers the log-in instead. An invitation may name either.
 * The invite rides along so Flask refuses an address the invitation was not sent to - before a
 * code goes to an inbox that cannot use it.
 */
export async function requestCode(args: {
  email: string;
  login: boolean;
  invite?: string;
}): Promise<void> {
  await post("/auth/email/request-code", {
    email: args.email,
    ...signInMode(args),
    ...(args.invite ? { invite: args.invite } : {}),
  });
}

/** The mode accounts-api checks the address against; an invitation has none (it is its own check). */
function signInMode(args: { login: boolean; invite?: string }): { mode?: "login" | "signup" } {
  if (args.login) return { mode: "login" };
  return args.invite ? {} : { mode: "signup" };
}

/**
 * Check the code. A new address's account is made here, from the names and the Terms answer the
 * page sends. Answers where the browser goes next: Flask's hand-off, only when it is on Flask's
 * own origin (anything else is refused, logged, and replaced by Flask's front door).
 */
export async function verifyCode(context: ConfirmContext, code: string): Promise<string> {
  const answer = await post("/auth/email/verify-code", {
    email: context.email,
    code,
    ...(context.login ? {} : signInMode(context)),
    invite: context.invite,
    first_name: context.firstName,
    last_name: context.lastName,
    terms_accepted: context.termsAccepted,
    terms_version: context.termsVersion,
    ...(context.privacyVersion ? { privacy_version: context.privacyVersion } : {}),
    ...(context.marketing === null ? {} : { marketing: context.marketing }),
    next: context.next,
  });
  return withReturnOrigin(flaskDestination(answer.redirect_url));
}

/** The log-in refusal that means "no account yet" - asked about, not shown as an error. */
export function isNotSignedUp(err: unknown): err is ApiError {
  return (
    err instanceof ApiError &&
    err.status === 404 &&
    (err.body as FlaskAnswer | undefined)?.action === "signup"
  );
}

/** The sign-up refusal for an address that has an account - asked about (log in?), not an error. */
export function isAlreadySignedUp(err: unknown): err is ApiError {
  return (
    err instanceof ApiError &&
    err.status === 409 &&
    (err.body as FlaskAnswer | undefined)?.action === "login"
  );
}

/**
 * A Xero login nobody holds (2026-11-26): accounts-api's callback makes nothing and sends the
 * browser here with `?xero_signup=<signed key>`. The key names the held login (10 minutes); these
 * read it, make the account from it (no code: Xero proved the address), or drop it.
 */
export type XeroSignup = { key: string; email: string; firstName: string; lastName: string };

export async function xeroSignupDetails(key: string): Promise<XeroSignup> {
  const answer = await post("/auth/xero/signup-details", { key });
  const text = (v: unknown) => (typeof v === "string" ? v : "");
  return {
    key,
    email: text(answer.email),
    firstName: text(answer.first_name),
    lastName: text(answer.last_name),
  };
}

/** The account for the held Xero login; answers the hand-off that signs the person in. */
export async function createXeroAccount(args: {
  key: string;
  firstName: string;
  lastName: string;
  termsVersion: string;
  privacyVersion: string;
  marketing: boolean;
}): Promise<string> {
  const answer = await post("/auth/xero/signup", {
    key: args.key,
    first_name: args.firstName,
    last_name: args.lastName,
    terms_accepted: Boolean(args.termsVersion),
    terms_version: args.termsVersion,
    privacy_version: args.privacyVersion,
    marketing: args.marketing,
  });
  return withReturnOrigin(flaskDestination(answer.redirect_url));
}

/** Cancel on the question: the held login is dropped (already gone is fine). */
export async function cancelXeroSignup(key: string): Promise<void> {
  await post("/auth/xero/signup-cancel", { key });
}

export function flaskDestination(redirectUrl: unknown): string {
  const flask = new URL(env.ACCOUNTS_API_URL);
  if (typeof redirectUrl === "string" && redirectUrl) {
    try {
      const target = new URL(redirectUrl, flask);
      if (target.origin === flask.origin) return target.toString();
    } catch {
      // unparseable: refused below
    }
  }
  console.error("[sign-in] refused a redirect_url that is not Flask's:", redirectUrl);
  return flask.toString();
}

/**
 * Flask's Xero sign-in: a navigation (OAuth), never a fetch. Flask checks `next` itself.
 * `origin` is this page's, named as `return_origin` when given - passed in, never read from
 * `window` here, because the link is rendered: the server cannot know it, so the page adds it
 * after mount (LoginScreen) and the server's HTML and the hydration agree.
 */
export function xeroSignInUrl(args: { invite?: string; next?: string }, origin?: string): string {
  const qs = new URLSearchParams();
  if (args.invite) qs.set("invite", args.invite);
  if (args.next) qs.set("next", args.next);
  const query = qs.toString();
  const url = `${env.ACCOUNTS_API_URL}/xero_auth${query ? `?${query}` : ""}`;
  return origin ? withReturnOrigin(url, origin) : url;
}

export type SignInNotice = { category: "success" | "error" | "warning" | "info"; message: string };

/** Flask's messages from the way here (`?flash=`); an expired or forged value reads as none. */
export async function readNotices(flash: string): Promise<SignInNotice[]> {
  const answer = await call(`/auth/notices?flash=${encodeURIComponent(flash)}`);
  return Array.isArray(answer.notices) ? (answer.notices as SignInNotice[]) : [];
}

/**
 * Whether the invitee still owes the Terms. Keyed on the invite token (a secret bound to one
 * address), sent in the body - in a query string it landed in every access log. Anything but an
 * explicit `false` keeps the agreement on the page: asking twice is an annoyance, skipping it is
 * a missing consent record.
 */
export async function inviteOwesTerms(invite: string): Promise<boolean> {
  const answer = await post("/legal/invite-terms-status", { invite });
  return answer.terms_required !== false;
}

export type SignUpDocuments = { [TERMS]: LegalDocumentBody; [PRIVACY]: LegalDocumentBody };

/**
 * The live Terms and Privacy Policy, for the sign-up's terms popup
 * (`features/auth/components/SignUpTermsPopup`; the T&C rework, 2026-12-03).
 *
 * Two reads, as the gate makes (`components/ui/TermsGate.tsx`): accounts-api names the live
 * versions (`/legal/current` - it decides which versions a consent row may name, and refuses a
 * sign-up carrying any other), then this app supplies their text from its own registry
 * (`lib/legal/`). A version accounts-api names and this app does not hold means the two are
 * deployed out of step: refuse loudly rather than show wording the account could not be created
 * against.
 */
export async function signUpDocuments(): Promise<SignUpDocuments> {
  const live = await call("/legal/current");
  if (typeof live.terms_version !== "string" || typeof live.privacy_version !== "string") {
    throw new ApiError(500, HOUSE_FALLBACK, live);
  }
  try {
    const [terms, privacy] = await Promise.all([
      fetchLegalDocument(TERMS, live.terms_version),
      fetchLegalDocument(PRIVACY, live.privacy_version),
    ]);
    return { [TERMS]: terms, [PRIVACY]: privacy };
  } catch (err) {
    console.error(
      `[sign-in] accounts-api names Terms ${live.terms_version} / Privacy ${live.privacy_version}, which this app does not hold`,
      err,
    );
    throw new ApiError(500, HOUSE_FALLBACK, live);
  }
}
