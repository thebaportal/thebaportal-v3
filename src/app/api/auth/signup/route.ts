import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { siteUrl } from "@/lib/siteUrl";
import { confirmRedirect, signUpOutcome } from "@/lib/authEmail";
import { opsLog } from "@/lib/opsLog";

// Sign-up creates an UNCONFIRMED account and Supabase emails the confirmation link;
// the workspace opens only after that link is clicked. This route deliberately uses
// the public (anon) key: it cannot create a pre-confirmed account, so calling it
// directly is no way around verification. (It used the service key with
// auto-confirmation before Release 2.)

function validateFullName(name: string): string {
  const trimmed = name.trim().replace(/\s+/g, " ");
  if (!trimmed) return "Please enter your full name";
  if (/[^a-zA-Z\s]/.test(trimmed)) return "Name must contain letters and spaces only — no numbers or special characters";
  const words = trimmed.split(" ").filter(w => w.length > 0);
  if (words.length < 2) return "Please enter both your first and last name";
  if (words.some(w => w.length < 2)) return "Each name must be at least 2 letters";
  return "";
}

function toTitleCase(str: string) {
  return str.trim().replace(/\s+/g, " ")
    .split(" ").map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(" ");
}

export async function POST(req: Request) {
  try {
    const { email, password, fullName } = await req.json();

    // Full name is optional (no longer collected at sign-up); validated only when sent.
    const trimmedName = String(fullName ?? "").trim();
    if (trimmedName) {
      const nameErr = validateFullName(trimmedName);
      if (nameErr) return NextResponse.json({ error: nameErr, field: "name" }, { status: 400 });
    }
    if (!email || typeof email !== "string" || !email.includes("@")) return NextResponse.json({ error: "Please enter a valid email address", field: "email" }, { status: 400 });
    if (!password || String(password).length < 8) return NextResponse.json({ error: "Password must be at least 8 characters", field: "password" }, { status: 400 });

    const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
      auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
    });
    const { data, error } = await supabase.auth.signUp({
      email: email.toLowerCase().trim(),
      password: String(password),
      options: {
        emailRedirectTo: confirmRedirect(siteUrl()),
        ...(trimmedName ? { data: { full_name: toTitleCase(trimmedName) } } : {}),
      },
    });

    const outcome = signUpOutcome(data, error);
    switch (outcome) {
      case "confirmation_sent":
        opsLog("info", "auth.signup", { route: "auth/signup", outcome });
        return NextResponse.json({ status: "confirmation_sent" });
      case "exists":
        return NextResponse.json({ error: "An account with this email already exists. Please sign in instead.", field: "email" }, { status: 409 });
      case "rate_limited":
        return NextResponse.json({ error: "Too many sign-up emails requested. Please wait a minute and try again." }, { status: 429 });
      case "confirm_email_disabled":
        // Supabase returned a session: "Confirm email" is OFF, so verification is being bypassed.
        opsLog("error", "auth.signup", { route: "auth/signup", outcome, reason: "supabase_confirm_email_off" });
        return NextResponse.json({ status: "confirmation_sent" });
      default:
        opsLog("error", "auth.signup", { route: "auth/signup", outcome: "error", error: error?.code ?? "unknown", status: error?.status });
        return NextResponse.json({ error: "We couldn't create your account. Please try again." }, { status: 400 });
    }
  } catch (err) {
    opsLog("error", "auth.signup", { route: "auth/signup", outcome: "exception", error: err instanceof Error ? err.name : "Error" });
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}
