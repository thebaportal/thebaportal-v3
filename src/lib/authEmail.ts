// Email verification and sign-in link helpers — shared by the sign-up route, the
// sign-up page and the sign-in page. Pure (no Supabase import), so unit-tested directly.
//
// Release 2 rules:
//   - A new account is created UNCONFIRMED and opens the workspace only after the
//     confirmation link in its email is clicked (Supabase "Confirm email" is on).
//   - Existing accounts are untouched: they are already confirmed.
//   - Magic links sign in existing accounts only; an unknown address gets the same
//     neutral message and no account is created.

/** Where every auth email link lands: our server callback, then the workspace. */
export function confirmRedirect(base: string, next = "/projects"): string {
  return `${base.replace(/\/$/, "")}/auth/callback?next=${encodeURIComponent(next)}`;
}

type SignUpData = { user?: { identities?: unknown[] | null } | null; session?: unknown } | null;
type AuthErr = { status?: number; code?: string; message?: string } | null;

export type SignUpOutcome = "confirmation_sent" | "exists" | "confirm_email_disabled" | "rate_limited" | "error";

/**
 * What a Supabase signUp() result means.
 * - An address that already has an account comes back as a user with no identities
 *   (Supabase hides it to prevent enumeration) or as user_already_exists.
 * - A session means the account was confirmed immediately: "Confirm email" is OFF in
 *   Supabase, which would bypass verification — reported so it can be alerted on.
 */
export function signUpOutcome(data: SignUpData, error: AuthErr): SignUpOutcome {
  if (error) {
    if (error.code === "user_already_exists" || /already registered|already exists/i.test(error.message ?? "")) return "exists";
    if (error.status === 429 || error.code === "over_email_send_rate_limit" || /rate limit|security purposes/i.test(error.message ?? "")) return "rate_limited";
    return "error";
  }
  if (data?.session) return "confirm_email_disabled";
  if (data?.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) return "exists";
  if (data?.user) return "confirmation_sent";
  return "error";
}

/** A magic-link request for an address with no account: answered exactly like a sent link. */
export function isUnknownAccountOtpError(error: AuthErr): boolean {
  if (!error) return false;
  return error.code === "otp_disabled" || error.code === "user_not_found" || /signups not allowed|user not found/i.test(error.message ?? "");
}

/** Friendly text for "please wait before requesting another email" responses. */
export function waitMessage(error: AuthErr): string | null {
  if (!error) return null;
  const secs = (error.message ?? "").match(/after (\d+) seconds?/i)?.[1];
  if (secs) return `Please wait ${secs} seconds before requesting another email.`;
  if (error.status === 429 || /rate limit/i.test(error.message ?? "")) return "Too many emails requested. Please wait a minute and try again.";
  return null;
}

export const EMAIL_NOT_CONFIRMED = "email_not_confirmed";
export function isEmailNotConfirmed(error: AuthErr): boolean {
  return !!error && (error.code === EMAIL_NOT_CONFIRMED || /email not confirmed/i.test(error.message ?? ""));
}
