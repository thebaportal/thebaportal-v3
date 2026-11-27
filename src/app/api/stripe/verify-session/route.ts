import { NextResponse } from "next/server";
import { opsLog, hashUser } from "@/lib/opsLog";
import Stripe from "stripe";
import { createClient } from "@/lib/supabase/server";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import { checkCheckoutSession, subscriptionProfileUpdate } from "@/lib/stripeSubscription";

export const dynamic = "force-dynamic";

// Success-page fallback for the webhook: grants Pro only for a Checkout Session that
// belongs to the signed-in user (client_reference_id / metadata) and was paid.
// Knowing a cs_... id is never enough.
export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "not_authenticated" }, { status: 401 });

  const { session_id } = await request.json().catch(() => ({}));
  if (typeof session_id !== "string" || !/^cs_(test|live)_[A-Za-z0-9]+$/.test(session_id)) {
    return NextResponse.json({ error: "missing_session_id" }, { status: 400 });
  }

  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, { apiVersion: "2026-02-25.clover" });

  let session: Stripe.Checkout.Session;
  try {
    session = await stripe.checkout.sessions.retrieve(session_id, { expand: ["subscription"] });
  } catch {
    return NextResponse.json({ error: "session_not_found" }, { status: 404 });
  }

  const check = checkCheckoutSession(session, user.id);
  if (!check.ok) {
    opsLog("warn", "stripe.verify_session", { route: "stripe/verify-session", outcome: "refused", reason: check.reason, user: hashUser(user.id) });
    if (check.reason === "not_owned") return NextResponse.json({ error: "session_not_owned" }, { status: 403 });
    if (check.reason === "not_complete") return NextResponse.json({ error: "session_not_complete" }, { status: 400 });
    return NextResponse.json({ error: "session_not_paid" }, { status: 400 });
  }

  const admin = createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } }
  );

  const { error } = await admin.from("profiles").update(subscriptionProfileUpdate(check.subscription)).eq("id", user.id);
  if (error) {
    opsLog("error", "stripe.verify_session", { route: "stripe/verify-session", outcome: "update_failed", error: error.code ?? "db_error", user: hashUser(user.id) });
    return NextResponse.json({ error: "update_failed" }, { status: 500 });
  }

  opsLog("info", "stripe.verify_session", { route: "stripe/verify-session", outcome: "pro_activated", user: hashUser(user.id) });
  return NextResponse.json({ success: true });
}
