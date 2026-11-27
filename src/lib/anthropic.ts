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
export interface CreateMessageOptions { timeoutMs?: number; maxRetries?: number }

export async function createMessage(params: CreateMessageParams, options: CreateMessageOptions = {}): Promise<Anthropic.Message> {
  // Lazy import + a client per call, exactly as the routes did before this helper existed.
  const { default: AnthropicSdk } = await import("@anthropic-ai/sdk");
  const client = new AnthropicSdk({ apiKey: process.env.ANTHROPIC_API_KEY });
  const requestOptions = {
    ...(options.timeoutMs !== undefined ? { timeout: options.timeoutMs } : {}),
    ...(options.maxRetries !== undefined ? { maxRetries: options.maxRetries } : {}),
  };
  try {
    return await client.messages.create({ ...params, inference_geo: ANTHROPIC_INFERENCE_GEO }, requestOptions);
  } catch (err) {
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

/**
 * Limits for the interactive AI features (Decision Lab, Thought Buddy, suggestions,
 * BA Intelligence). Their routes run with maxDuration = 300 s; two attempts of at
 * most 120 s each plus SDK backoff stay well inside it. Overridable per environment
 * (tests force a tiny timeout) — never above the platform limit.
 */
export function interactiveAiLimits(): Required<CreateMessageOptions> {
  const fromEnv = Number(process.env.AI_REQUEST_TIMEOUT_MS);
  const timeoutMs = Number.isFinite(fromEnv) && fromEnv > 0 ? Math.min(fromEnv, 120_000) : 120_000;
  return { timeoutMs, maxRetries: 1 };
}
