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
  return client.messages.create({ ...params, inference_geo: ANTHROPIC_INFERENCE_GEO }, requestOptions);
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
