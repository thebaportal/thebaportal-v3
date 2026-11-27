// The overall AI call deadline: attempts + retries + provider-requested retry waits never outlive the route.
// Run (Node 22): node --experimental-strip-types --test tests/aiDeadline.test.mjs
// Uses a local fake Anthropic endpoint (ANTHROPIC_BASE_URL) — no network, no real API calls.
import { test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { readFileSync } from "node:fs";
import { createMessage, interactiveAiLimits, AiCallError, AI_CALL_DEADLINE_MS, INTERACTIVE_ROUTE_LIMIT_MS } from "../src/lib/anthropic.ts";

const PARAMS = { model: "claude-sonnet-4-6", max_tokens: 10, messages: [{ role: "user", content: "x" }] };

function fakeServer(handler) {
  return new Promise(resolve => {
    const hits = [];
    const srv = http.createServer((req, res) => { hits.push(Date.now()); handler(hits.length, req, res); });
    srv.listen(0, "127.0.0.1", () => resolve({ srv, hits, url: `http://127.0.0.1:${srv.address().port}` }));
  });
}

test("production limits: per attempt 120 s, one retry, whole call cancelled at 240 s — 60 s under the 300 s route limit", () => {
  delete process.env.AI_REQUEST_TIMEOUT_MS; delete process.env.AI_REQUEST_DEADLINE_MS;
  assert.deepEqual(interactiveAiLimits(), { timeoutMs: 120_000, maxRetries: 1, deadlineMs: 240_000 });
  assert.equal(AI_CALL_DEADLINE_MS, 240_000);
  assert.ok(INTERACTIVE_ROUTE_LIMIT_MS - AI_CALL_DEADLINE_MS >= 60_000, "60 s left for context, allowance cleanup and the response");
  for (const r of ["decision-lab/analyze", "decision-lab/thought-buddy", "decision-lab/suggest-alternatives", "ba-intelligence/analyze"]) {
    const src = readFileSync(new URL(`../src/app/api/${r}/route.ts`, import.meta.url), "utf8");
    assert.equal(Number(src.match(/export const maxDuration = (\d+);/)[1]) * 1000, INTERACTIVE_ROUTE_LIMIT_MS, r);
  }
  // environment overrides can only shorten the limits, never extend them
  process.env.AI_REQUEST_TIMEOUT_MS = "999999999"; process.env.AI_REQUEST_DEADLINE_MS = "999999999";
  assert.deepEqual(interactiveAiLimits(), { timeoutMs: 120_000, maxRetries: 1, deadlineMs: 240_000 });
  delete process.env.AI_REQUEST_TIMEOUT_MS; delete process.env.AI_REQUEST_DEADLINE_MS;
});

test("the deadline covers a provider-requested retry wait and a hanging retry: cancelled on time as a timeout", async () => {
  // attempt 1: "overloaded, retry after 900 ms"; attempt 2: never answers
  const { srv, hits, url } = await fakeServer((n, req, res) => {
    if (n === 1) { res.writeHead(529, { "content-type": "application/json", "retry-after-ms": "900" }); res.end(JSON.stringify({ type: "error", error: { type: "overloaded_error", message: "x" } })); }
  });
  process.env.ANTHROPIC_BASE_URL = url; process.env.ANTHROPIC_API_KEY = "test-key";
  const t0 = Date.now();
  // per attempt 5 s: without a deadline this would take ~0.9 s wait + 5 s hang ≈ 6 s
  const err = await createMessage(PARAMS, { timeoutMs: 5000, maxRetries: 1, deadlineMs: 2500 }).then(() => null, e => e);
  const ms = Date.now() - t0;
  srv.closeAllConnections(); srv.close();
  assert.ok(err instanceof AiCallError, String(err));
  assert.equal(err.kind, "timeout");
  assert.equal(hits.length, 2, "the retry happened (after the requested wait)");
  assert.ok(ms >= 2400 && ms < 3500, `cancelled at the deadline, not after the per-attempt timeout: ${ms} ms`);
});

test("without a deadline the same call would outlive it (proves the test exercises the deadline)", async () => {
  const { srv, url } = await fakeServer((n, req, res) => {
    if (n === 1) { res.writeHead(529, { "content-type": "application/json", "retry-after-ms": "900" }); res.end(JSON.stringify({ type: "error", error: { type: "overloaded_error", message: "x" } })); }
  });
  process.env.ANTHROPIC_BASE_URL = url;
  const t0 = Date.now();
  const err = await createMessage(PARAMS, { timeoutMs: 2500, maxRetries: 1 }).then(() => null, e => e);
  const ms = Date.now() - t0;
  srv.closeAllConnections(); srv.close();
  assert.equal(err.kind, "timeout");
  assert.ok(ms >= 3200, `wait + full per-attempt timeout: ${ms} ms`);
});

test("a normal answer is unaffected by the deadline", async () => {
  const { srv, url } = await fakeServer((n, req, res) => {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ id: "msg_1", type: "message", role: "assistant", model: "claude-sonnet-4-6", content: [{ type: "text", text: "hello" }], stop_reason: "end_turn", stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } }));
  });
  process.env.ANTHROPIC_BASE_URL = url;
  const msg = await createMessage(PARAMS, interactiveAiLimits());
  srv.closeAllConnections(); srv.close();
  assert.equal(msg.content[0].text, "hello");
  delete process.env.ANTHROPIC_BASE_URL;
});
