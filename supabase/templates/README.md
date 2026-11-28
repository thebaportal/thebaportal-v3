# Authentication email templates

Supabase sends these emails; the HTML is pasted into the Supabase dashboard
(**Authentication → Emails**). This folder is the reviewed source of truth.

| Supabase template | File | Subject |
|---|---|---|
| Confirm signup | `confirm-signup.html` | Confirm your email for The BA Portal |
| Magic link | `magic-link.html` | Your sign-in link for The BA Portal |
| Reset password | `reset-password.html` | Reset your password for The BA Portal |

Every link goes to the app's own `/auth/callback` with `token_hash` and `type`, which
verifies the token server-side and sets the session cookie (never Supabase's
`/auth/v1/verify` domain). `{{ .SiteURL }}` is the project's **Site URL** under
**Authentication → URL Configuration**:

- production: `https://thebaportal.com`
- TEST project (Preview): the Preview branch URL

Required settings (Release 2): **Authentication → Sign In / Providers → Email →
Confirm email: ON**. With it off, sign-up would confirm accounts immediately; the
sign-up route logs `auth.signup` / `confirm_email_disabled` as an error if that happens.

Existing accounts created before Release 2 were confirmed at creation and keep their
access. An optional verification path for those accounts is a later, separate change.
