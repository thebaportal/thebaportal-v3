import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { opsLog } from "@/lib/opsLog";

// Liveness for the uptime monitor: is the app serving AND can it reach the database?
// Returns only {"status":"ok"} or {"status":"fail"} — no data, no versions, no detail —
// so the external monitor learns nothing beyond up or down. Catches a paused Supabase
// project (which has happened) as well as an app outage.
export const dynamic = "force-dynamic";
export const maxDuration = 15;

export async function GET() {
  const started = Date.now();
  try {
    const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { autoRefreshToken: false, persistSession: false } });
    const probe = db.from("profiles").select("id", { head: true, count: "estimated" }).limit(1);
    const { error } = await Promise.race([
      probe,
      new Promise<{ error: Error }>(resolve => setTimeout(() => resolve({ error: new Error("timeout") }), 8000)),
    ]);
    if (error) throw error;
    return NextResponse.json({ status: "ok" }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    opsLog("error", "health.check", { route: "health", outcome: "database_unreachable", error: err instanceof Error ? err.name : "Error", ms: Date.now() - started });
    return NextResponse.json({ status: "fail" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
