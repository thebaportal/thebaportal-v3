// Classify a failed AI call into a small set of user-meaningful outcomes.
// The AI helper (src/lib/anthropic.ts) throws an AiCallError whose `kind` was
// decided with the SDK's own classes; this maps it to an HTTP outcome. Pure (no
// SDK import) so it is unit-tested directly. It never reads an error message.

export type AiFailure = "ai_timeout" | "ai_busy" | "ai_unavailable" | "internal";

const BY_KIND: Record<string, { code: AiFailure; status: number }> = {
  timeout: { code: "ai_timeout", status: 504 },
  busy: { code: "ai_busy", status: 503 },
  unavailable: { code: "ai_unavailable", status: 503 },
};

export function classifyAiError(err: unknown): { code: AiFailure; status: number } {
  const kind = (err as { kind?: string } | null)?.kind;
  return (kind && BY_KIND[kind]) || { code: "internal", status: 500 };
}

/** The short error class recorded in ops logs: failure kind and status only, never a message or minified name. */
export function aiErrorClass(err: unknown): string {
  const e = err as { kind?: string; status?: number } | null;
  const base = e?.kind ? `ai_${e.kind}` : "error";
  return typeof e?.status === "number" ? `${base}:${e.status}` : base;
}
