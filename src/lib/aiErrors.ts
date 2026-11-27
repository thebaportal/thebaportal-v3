// Classify a failed AI call into a small set of user-meaningful outcomes.
// Pure (no SDK import) so it is unit-tested directly; it reads only the error's
// class name and HTTP status, never its message body.

export type AiFailure = "ai_timeout" | "ai_busy" | "ai_unavailable" | "internal";

export function classifyAiError(err: unknown): { code: AiFailure; status: number } {
  const e = err as { name?: string; status?: number; constructor?: { name?: string } } | null;
  // SDK error subclasses can keep name "Error"; the class name is what identifies them.
  const name = `${e?.name ?? ""} ${e?.constructor?.name ?? ""}`;
  const status = typeof e?.status === "number" ? e.status : undefined;
  if (/Timeout/i.test(name)) return { code: "ai_timeout", status: 504 };
  if (status === 429 || status === 529 || /RateLimit|Overloaded/i.test(name)) return { code: "ai_busy", status: 503 };
  if (/APIConnection/i.test(name) || (status !== undefined && status >= 500)) return { code: "ai_unavailable", status: 503 };
  return { code: "internal", status: 500 };
}

/** The short error class recorded in ops logs: class name and status only. */
export function aiErrorClass(err: unknown): string {
  const e = err as { name?: string; status?: number; constructor?: { name?: string } } | null;
  const cls = e?.constructor?.name;
  const name = cls && cls !== "Object" && cls !== "Error" ? cls : e?.name || "Error";
  return typeof e?.status === "number" ? `${name}:${e.status}` : name;
}
