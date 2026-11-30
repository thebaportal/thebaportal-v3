import type Anthropic from "@anthropic-ai/sdk";

// The ONLY place the app calls Anthropic's Messages API.
//
// Every request is pinned to US-only inference (`inference_geo: "us"`): without it,
// Anthropic's default ("global") may run model inference outside the United States.
// Callers pass exactly what they passed to `client.messages.create` before
// (model, max_tokens, system, messages, …) and cannot override the geo.
// tests/anthropicHelper.test.mjs fails the build if any other file calls the SDK.

export const ANTHROPIC_INFERENCE_GEO = "us";

export type CreateMessageParams = Omit<Anthropic.MessageCreateParamsNonStreaming, "inference_geo" | "stream">;

/**
 * Per-request limits. A route with a function time limit passes a timeout (and
 * retry count) whose worst case ends BEFORE the platform limit, so a slow model
 * call becomes an ordinary, handled error the route can clean up after (release
 * a reserved allowance, log the outcome) instead of the function being killed.
 */
export interface CreateMessageOptions {
  timeoutMs?: number;    // per attempt
  maxRetries?: number;
  /** Overall deadline for the whole call: every attempt AND every retry wait (the SDK honours a
   *  server "retry-after" of up to 60 s). When it passes, the call is cancelled and fails as a timeout. */
  deadlineMs?: number;
}

export async function createMessage(params: CreateMessageParams, options: CreateMessageOptions = {}): Promise<Anthropic.Message> {
  // Lazy import + a client per call, exactly as the routes did before this helper existed.
  const { default: AnthropicSdk } = await import("@anthropic-ai/sdk");
  const client = new AnthropicSdk({ apiKey: process.env.ANTHROPIC_API_KEY });
  const signal = options.deadlineMs !== undefined ? AbortSignal.timeout(options.deadlineMs) : undefined;
  const requestOptions = {
    ...(options.timeoutMs !== undefined ? { timeout: options.timeoutMs } : {}),
    ...(options.maxRetries !== undefined ? { maxRetries: options.maxRetries } : {}),
    ...(signal ? { signal } : {}),
  };
  try {
    return await client.messages.create({ ...params, inference_geo: ANTHROPIC_INFERENCE_GEO }, requestOptions);
  } catch (err) {
    if (signal?.aborted) throw new AiCallError("timeout");   // the overall deadline passed
    // Classified here with the SDK's own classes (instanceof survives minification;
    // class NAMES do not — the production build renamed the timeout error to "eT").
    throw new AiCallError(aiFailureKind(err, AnthropicSdk), (err as { status?: number })?.status);
  }
}

export type AiFailureKind = "timeout" | "busy" | "unavailable" | "other";

/** A failed AI call, reduced to what callers need: the kind and HTTP status. Never the provider's message. */
export class AiCallError extends Error {
  readonly kind: AiFailureKind;
  readonly status?: number;
  constructor(kind: AiFailureKind, status?: number) {
    super(`ai_${kind}`);
    this.name = "AiCallError";
    this.kind = kind;
    this.status = status;
  }
}

type SdkErrors = { APIError: new (...a: never[]) => unknown; APIConnectionError: new (...a: never[]) => unknown; APIConnectionTimeoutError: new (...a: never[]) => unknown; RateLimitError: new (...a: never[]) => unknown };
export function aiFailureKind(err: unknown, sdk: SdkErrors): AiFailureKind {
  const status = (err as { status?: number })?.status;
  if (err instanceof sdk.APIConnectionTimeoutError) return "timeout";
  if (err instanceof sdk.RateLimitError || status === 429 || status === 529) return "busy";
  if (err instanceof sdk.APIConnectionError) return "unavailable";
  if (err instanceof sdk.APIError && typeof status === "number" && status >= 500) return "unavailable";
  return "other";
}

/** Platform limit of the interactive AI routes (their `export const maxDuration`). */
export const INTERACTIVE_ROUTE_LIMIT_MS = 300_000;
/** Hard cap on one whole AI call — attempts, retries and retry waits together. Leaves 60 s of the
 *  route's limit for building context, the Free-allowance reserve/settle/release and the response. */
export const AI_CALL_DEADLINE_MS = 240_000;

/**
 * Limits for the interactive AI features (Decision Lab, Thought Buddy, suggestions,
 * BA Intelligence). Each attempt is capped at 120 s, there is at most one retry, and the
 * whole call — including any retry wait the provider asks for — is cancelled at 240 s,
 * so it always ends as a handled error well before the 300 s platform limit.
 * Overridable per environment for tests (tiny values) — never above these caps.
 */
export function documentAiLimits(): Required<CreateMessageOptions> {
  // Work-area documents (retest RT-01): a full deliverable can take well over 120 s to
  // write, so one attempt may use the whole 240 s budget; the call still ends as a handled
  // error before the route's 300 s platform limit instead of the function being killed.
  const cap = (v: string | undefined, max: number) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? Math.min(n, max) : max; };
  const deadlineMs = cap(process.env.AI_REQUEST_DEADLINE_MS, AI_CALL_DEADLINE_MS);
  return { timeoutMs: deadlineMs, maxRetries: 1, deadlineMs };
}

export function interactiveAiLimits(): Required<CreateMessageOptions> {
  const cap = (v: string | undefined, max: number) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? Math.min(n, max) : max; };
  return {
    timeoutMs: cap(process.env.AI_REQUEST_TIMEOUT_MS, 120_000),
    maxRetries: 1,
    deadlineMs: cap(process.env.AI_REQUEST_DEADLINE_MS, AI_CALL_DEADLINE_MS),
  };
}
