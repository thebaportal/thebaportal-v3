// Adversarial retest (2026-11-29) — RT01-S9 server deadline for the work-area document routes.
// Run (Node 22): node --experimental-strip-types --test tests/retestAdversarial.test.mjs
// Uses a local fake Anthropic endpoint (ANTHROPIC_BASE_URL): no network, no real API calls.
import { test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { readFileSync } from "node:fs";
import { createMessage, documentAiLimits, AiCallError, AI_CALL_DEADLINE_MS } from "../src/lib/anthropic.ts";

const PARAMS = { model: "claude-sonnet-4-6", max_tokens: 10, messages: [{ role: "user", content: "x" }] };
const WORK_ROUTES = ["analyze", "documents", "process", "requirements", "stakeholders", "testing", "user-stories"];
function fakeServer(handler) {
  return new Promise(resolve => {
    const hits = [];
    const srv = http.createServer((req, res) => { hits.push(Date.now()); handler(hits.length, req, res); });
    srv.listen(0, "127.0.0.1", () => resolve({ srv, hits, url: `http://127.0.0.1:${srv.address().port}` }));
  });
}

test("RT01-S9: every work-area document route runs under a 300 s limit and one 240 s AI deadline, and answers a failure with JSON", () => {
  delete process.env.AI_REQUEST_DEADLINE_MS;
  const lim = documentAiLimits();
  assert.equal(lim.deadlineMs, AI_CALL_DEADLINE_MS);
  assert.ok(lim.timeoutMs <= lim.deadlineMs);
  process.env.AI_REQUEST_DEADLINE_MS = "999999999";
  assert.equal(documentAiLimits().deadlineMs, AI_CALL_DEADLINE_MS, "an environment value can never extend the deadline");
  delete process.env.AI_REQUEST_DEADLINE_MS;
  for (const r of WORK_ROUTES) {
    const src = readFileSync(new URL(`../src/app/api/workspace/${r}/route.ts`, import.meta.url), "utf8");
    assert.equal(Number(src.match(/export const maxDuration = (\d+);/)?.[1]), 300, `${r}: maxDuration`);
    const calls = [...src.matchAll(/createMessage\(/g)].length;
    const limited = [...src.matchAll(/documentAiLimits\(\)\)/g)].length;
    assert.ok(calls > 0 && calls === limited, `${r}: every createMessage call is bounded (${limited}/${calls})`);
    assert.match(src, /catch \([^)]*\) \{[\s\S]*NextResponse\.json\(\s*\{\s*error:/, `${r}: a failed call ends as a JSON error`);
  }
});

test("RT01-S9: a provider that never answers ends as a handled timeout at the deadline (not at the platform limit)", async () => {
  const { srv, hits, url } = await fakeServer(() => { /* never answers */ });
  process.env.ANTHROPIC_BASE_URL = url; process.env.ANTHROPIC_API_KEY = "test-key";
  process.env.AI_REQUEST_DEADLINE_MS = "1500";
  const t0 = Date.now();
  const err = await createMessage(PARAMS, documentAiLimits()).then(() => null, e => e);
  const ms = Date.now() - t0;
  srv.closeAllConnections(); srv.close();
  delete process.env.AI_REQUEST_DEADLINE_MS; delete process.env.ANTHROPIC_BASE_URL;
  assert.ok(err instanceof AiCallError, String(err));
  assert.equal(err.kind, "timeout");
  assert.ok(ms >= 1400 && ms < 2600, `ended at the deadline: ${ms} ms`);
  assert.ok(hits.length <= 2, `at most one retry: ${hits.length}`);
});

test("RT01-S9: overloaded (529) then hanging, the retry still ends inside the same deadline", async () => {
  const { srv, hits, url } = await fakeServer((n, req, res) => {
    if (n === 1) { res.writeHead(529, { "content-type": "application/json", "retry-after-ms": "300" }); res.end(JSON.stringify({ type: "error", error: { type: "overloaded_error", message: "x" } })); }
  });
  process.env.ANTHROPIC_BASE_URL = url; process.env.ANTHROPIC_API_KEY = "test-key";
  process.env.AI_REQUEST_DEADLINE_MS = "1500";
  const t0 = Date.now();
  const err = await createMessage(PARAMS, documentAiLimits()).then(() => null, e => e);
  const ms = Date.now() - t0;
  srv.closeAllConnections(); srv.close();
  delete process.env.AI_REQUEST_DEADLINE_MS; delete process.env.ANTHROPIC_BASE_URL;
  assert.ok(err instanceof AiCallError && err.kind === "timeout", String(err));
  assert.equal(hits.length, 2);
  assert.ok(ms < 2600, `${ms} ms`);
});
