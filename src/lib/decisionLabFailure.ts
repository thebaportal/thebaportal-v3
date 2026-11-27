// What the Decision Lab page tells the user when a request does not produce a result.
// Pure, so every case is unit-tested. The server's own message wins when it sent one
// (it knows whether the Free allowance was released); otherwise the HTTP outcome is
// mapped to an honest message — never a bare "Analysis failed".

export interface FailureInput {
  /** HTTP status, or null when the request never got a response (network). */
  status: number | null;
  /** Parsed JSON body, or null when the body was not JSON (e.g. a platform 502/504 page). */
  data: { error?: string; message?: string } | null;
  isPro: boolean;
}

export function describeFailure({ status, data, isPro }: FailureInput): string {
  const free = !isPro;
  if (status === null) {
    return "The connection was lost before the analysis finished. Check your connection and try again."
      + (free ? " If the analysis did not complete, it will not count against your free allowance." : "");
  }
  if (data?.message && typeof data.message === "string") return data.message;
  if (status === 429) return "Too many requests in a short time. Wait a moment and try again.";
  if (status === 409) return "This analysis is already running. It will appear shortly.";
  if (status === 504 || status === 502 || (status >= 500 && !data)) {
    return "The analysis took too long and was stopped. Please try again."
      + (free ? " It will not count against your free allowance." : "");
  }
  if (status >= 500) return "The analysis could not be completed. Please try again.";
  if (data?.error && !/^[a-z_]+$/.test(data.error)) return data.error;   // a human sentence from older routes
  return "The request could not be completed. Please try again.";
}
