// Release 2 — email verification and sign-in behaviour.
// Run (Node 22): node --experimental-strip-types --test tests/authVerification.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { signUpOutcome, isUnknownAccountOtpError, waitMessage, isEmailNotConfirmed, confirmRedirect } from "../src/lib/authEmail.ts";

const src = p => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("sign-up outcomes: confirmation sent, existing address, auto-confirm detected, rate limits", () => {
  assert.equal(signUpOutcome({ user: { identities: [{}] }, session: null }, null), "confirmation_sent");
  assert.equal(signUpOutcome({ user: { identities: [] }, session: null }, null), "exists", "Supabase's obfuscated existing user");
  assert.equal(signUpOutcome(null, { code: "user_already_exists", message: "User already registered" }), "exists");
  assert.equal(signUpOutcome({ user: { identities: [{}] }, session: { access_token: "x" } }, null), "confirm_email_disabled", "a session means verification was bypassed");
  assert.equal(signUpOutcome(null, { status: 429, message: "email rate limit exceeded" }), "rate_limited");
  assert.equal(signUpOutcome(null, { status: 400, message: "something else" }), "error");
  assert.equal(signUpOutcome(null, null), "error");
});

test("magic link for an unknown address is answered like a sent link", () => {
  assert.equal(isUnknownAccountOtpError({ code: "otp_disabled", message: "Signups not allowed for otp" }), true);
  assert.equal(isUnknownAccountOtpError({ message: "Signups not allowed for otp" }), true);
  assert.equal(isUnknownAccountOtpError({ status: 429, message: "For security purposes, you can only request this after 42 seconds." }), false);
  assert.equal(isUnknownAccountOtpError(null), false);
});

test("wait and unconfirmed messages", () => {
  assert.equal(waitMessage({ message: "For security purposes, you can only request this after 42 seconds." }), "Please wait 42 seconds before requesting another email.");
  assert.match(waitMessage({ status: 429, message: "email rate limit exceeded" }), /wait a minute/);
  assert.equal(waitMessage({ message: "other" }), null);
  assert.equal(isEmailNotConfirmed({ code: "email_not_confirmed", message: "Email not confirmed" }), true);
  assert.equal(isEmailNotConfirmed({ message: "Invalid login credentials" }), false);
  assert.equal(confirmRedirect("https://thebaportal.com/"), "https://thebaportal.com/auth/callback?next=%2Fprojects");
});

test("sign-up route can no longer create pre-confirmed accounts (bypass closed)", () => {
  const r = src("src/app/api/auth/signup/route.ts");
  assert.doesNotMatch(r, /SUPABASE_SERVICE_ROLE_KEY/, "no service key in the sign-up route");
  assert.doesNotMatch(r, /admin\/users|email_confirm/, "no admin user creation, no email_confirm");
  assert.match(r, /NEXT_PUBLIC_SUPABASE_ANON_KEY/);
  assert.match(r, /auth\.signUp\(/);
  assert.match(r, /emailRedirectTo: confirmRedirect\(siteUrl\(\)\)/);
  assert.match(r, /confirm_email_disabled/, "an auto-confirmed sign-up is logged as an error");
  const page = src("src/app/auth/signup/page.tsx");
  assert.doesNotMatch(page, /signInWithPassword/, "sign-up no longer signs in immediately");
  assert.match(page, /Check your email\./);
  assert.match(page, /auth\.resend\(\{\s*type: "signup"/);
});

test("magic links never create accounts; unconfirmed sign-in offers a resend", () => {
  const p = src("src/app/auth/login/page.tsx");
  assert.match(p, /shouldCreateUser: false/);
  assert.match(p, /If an account exists for/);
  assert.match(p, /isEmailNotConfirmed\(authError\)/);
  assert.match(p, /Resend confirmation email/);
});

test("auth email templates: current product, links via our callback with token_hash, no Supabase verify URL", () => {
  const dir = new URL("../supabase/templates/", import.meta.url);
  const files = readdirSync(dir).filter(f => f.endsWith(".html"));
  assert.deepEqual(files.sort(), ["confirm-signup.html", "magic-link.html", "reset-password.html"]);
  for (const f of files) {
    const html = readFileSync(new URL(f, dir), "utf8");
    assert.match(html, /\{\{ \.SiteURL \}\}\/auth\/callback\?token_hash=\{\{ \.TokenHash \}\}&type=(email|recovery)&next=\//, f);
    assert.doesNotMatch(html, /ConfirmationURL|auth\/v1\/verify|challenge|level(l)?ing up/i, f);
    assert.match(html, /The BA Portal/);
    assert.match(html, /support@thebaportal\.com/);
  }
  assert.match(readFileSync(new URL("reset-password.html", dir), "utf8"), /type=recovery&next=\/reset-password/);
});

test("the callback accepts the template link types", () => {
  const c = src("src/app/auth/callback/route.ts");
  for (const t of ["signup", "email", "recovery", "magiclink"]) assert.match(c, new RegExp(`"${t}"`), t);
});
