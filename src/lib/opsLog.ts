// Operational log lines — the only format production monitoring relies on.
//
// One JSON line per event, written to the function log (Vercel). Fields are an
// explicit allowlist of short operational values: route, outcome, status, error
// class, durations and sizes. Never project content, situation text, prompts,
// model output, emails, names, Stripe metadata or secrets. A user is identified
// only by a keyed hash, so logs cannot be joined back to an account without the
// server's secret.

import { createHmac } from "crypto";

const ALLOWED = new Set([
  "route", "outcome", "status", "error", "mode", "plan", "request", "user", "ms", "prompt_chars", "output_chars",
  "allowance", "attempt", "event_type", "reason",
]);

export type OpsFields = Record<string, string | number | boolean | null | undefined>;

/** Short, stable, non-reversible id for a user in logs (HMAC keyed with a server-only secret). */
export function hashUser(userId: string | null | undefined): string | null {
  if (!userId) return null;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || "local-dev";
  return createHmac("sha256", key).update(`ops:${userId}`).digest("hex").slice(0, 12);
}

/** Only allowlisted keys with short scalar values survive; anything else is dropped, never logged. */
export function opsFields(fields: OpsFields): Record<string, string | number | boolean | null> {
  const out: Record<string, string | number | boolean | null> = {};
  for (const [k, v] of Object.entries(fields)) {
    if (!ALLOWED.has(k) || v === undefined) continue;
    if (typeof v === "string") out[k] = v.slice(0, 64);
    else out[k] = v;
  }
  return out;
}

/** event: dotted name, e.g. "decision_lab.analysis". level "error" lines are what alerts key on. */
export function opsLog(level: "info" | "warn" | "error", event: string, fields: OpsFields = {}) {
  const line = JSON.stringify({ ops: event, ...opsFields(fields) });
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
}
