// Release 1 — Decision Lab safety and reliability, monitoring hygiene.
// Run (Node 22): node --experimental-strip-types --test tests/decisionLabReliability.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { escapeHtml, inlineHtml, parseMarkdown } from "../src/lib/safeMarkdown.ts";
import { describeFailure } from "../src/lib/decisionLabFailure.ts";
import { classifyAiError, aiErrorClass } from "../src/lib/aiErrors.ts";
import { opsFields, hashUser } from "../src/lib/opsLog.ts";
import { AiCallError, aiFailureKind } from "../src/lib/anthropic.ts";
import Anthropic from "@anthropic-ai/sdk";

const htmlOf = blocks => blocks.map(b => b.html ?? (b.headers ? [...b.headers, ...b.rows.flat()].join(" ") : b.text ?? "")).join("\n");

test("model output cannot inject HTML or script (QA-13 / security)", () => {
  const evil = `<img src=x onerror=alert(1)> <script>alert(2)</script> <a href="javascript:x">y</a> "quoted" 'single'`;
  for (const out of [inlineHtml(evil), htmlOf(parseMarkdown(`- ${evil}\n| ${evil} | b |\n|---|---|\n| ${evil} | c |\n> ${evil}\n1. ${evil}\n${evil}`))]) {
    assert.ok(!/<img|<script|<a /i.test(out), out);
    assert.ok(out.includes("&lt;img src=x onerror=alert(1)&gt;"));
  }
  assert.equal(escapeHtml(`<>&"'`), "&lt;&gt;&amp;&quot;&#39;");
});

test("only fixed tags are produced: strong, em, code", () => {
  const out = inlineHtml("**bold** and *it* and _it2_ and `code` and 2*3*4 and snake_case_name");
  assert.match(out, /<strong>bold<\/strong>/);
  assert.match(out, /<em>it<\/em>/);
  assert.match(out, /<em>it2<\/em>/);
  assert.match(out, /<code>code<\/code>/);
  assert.ok(out.includes("snake_case_name"), "underscores inside words are not italics");
  assert.deepEqual([...out.matchAll(/<(\w+)/g)].map(m => m[1]).filter(t => !["strong", "em", "code"].includes(t)), []);
});

test("Markdown the old renderer showed raw is now structured (QA-13)", () => {
  const md = "# Compare Options\n## Options\n### Detail\n#### Sub detail\n- top\n  - nested\n    * deeper\n1. one\n2) two\n| Option | Cost |\n|---|:---:|\n| A | **low** |\n---\n> note\n**Bold line:**\nplain *italic*";
  const kinds = parseMarkdown(md).map(b => b.t);
  for (const k of ["h1", "h2", "h3", "h4", "bullet", "numbered", "table", "rule", "quote", "bold-line", "para"]) assert.ok(kinds.includes(k), k);
  const bullets = parseMarkdown(md).filter(b => b.t === "bullet");
  assert.deepEqual(bullets.map(b => b.depth), [0, 1, 2]);
  const table = parseMarkdown(md).find(b => b.t === "table");
  assert.deepEqual(table.headers, ["Option", "Cost"]);
  assert.equal(table.rows.length, 1, "the |---|:---:| separator is not a row");
  assert.equal(table.rows[0][1], "<strong>low</strong>");
  const text = parseMarkdown(md).filter(b => b.t.startsWith("h")).map(b => b.text).join(" ");
  assert.ok(!/#/.test(text), "no literal # markers in headings");
});

test("failure messages are specific and honest about the Free allowance (QA-03)", () => {
  assert.match(describeFailure({ status: null, data: null, isPro: false }), /connection was lost.*will not count/i);
  assert.match(describeFailure({ status: 504, data: null, isPro: false }), /took too long.*will not count/i);
  assert.match(describeFailure({ status: 502, data: null, isPro: true }), /took too long/i);
  assert.doesNotMatch(describeFailure({ status: 504, data: null, isPro: true }), /allowance/);
  assert.match(describeFailure({ status: 429, data: {}, isPro: false }), /Too many requests/);
  assert.match(describeFailure({ status: 409, data: {}, isPro: false }), /already running/);
  assert.equal(describeFailure({ status: 503, data: { error: "ai_busy", message: "The AI service is busy right now. Your free allowance was not used. Please try again." }, isPro: false }),
    "The AI service is busy right now. Your free allowance was not used. Please try again.");
  assert.doesNotMatch(describeFailure({ status: 500, data: { error: "internal" }, isPro: false }), /^internal$/, "never a bare error code");
  assert.notEqual(describeFailure({ status: 500, data: null, isPro: false }), "Analysis failed.");
});

test("real SDK errors are classified with instanceof (survives minified class names in production)", () => {
  const timeout = new Anthropic.APIConnectionTimeoutError({ message: "Request timed out." });
  const conn = new Anthropic.APIConnectionError({ message: "fetch failed" });
  const rate = Anthropic.APIError.generate(429, { type: "error", error: { type: "rate_limit_error" } }, "rate", new Headers());
  const overloaded = Anthropic.APIError.generate(529, { type: "error", error: { type: "overloaded_error" } }, "overloaded", new Headers());
  const server = Anthropic.APIError.generate(500, { type: "error", error: { type: "api_error" } }, "boom", new Headers());
  const bad = Anthropic.APIError.generate(400, { type: "error", error: { type: "invalid_request_error" } }, "bad", new Headers());
  assert.equal(aiFailureKind(timeout, Anthropic), "timeout");
  assert.equal(aiFailureKind(conn, Anthropic), "unavailable");
  assert.equal(aiFailureKind(rate, Anthropic), "busy");
  assert.equal(aiFailureKind(overloaded, Anthropic), "busy");
  assert.equal(aiFailureKind(server, Anthropic), "unavailable");
  assert.equal(aiFailureKind(bad, Anthropic), "other");
  // a minified build renames classes; the kind does not depend on the name
  Object.defineProperty(timeout, "name", { value: "eT" });
  assert.equal(aiFailureKind(timeout, Anthropic), "timeout");
});

test("AI failures map to HTTP outcomes by kind; logs never carry the provider message", () => {
  assert.deepEqual(classifyAiError(new AiCallError("timeout")), { code: "ai_timeout", status: 504 });
  assert.deepEqual(classifyAiError(new AiCallError("busy", 529)), { code: "ai_busy", status: 503 });
  assert.deepEqual(classifyAiError(new AiCallError("unavailable")), { code: "ai_unavailable", status: 503 });
  assert.deepEqual(classifyAiError(new AiCallError("other", 400)), { code: "internal", status: 500 });
  assert.deepEqual(classifyAiError(new Error("model returned no text")), { code: "internal", status: 500 });
  assert.equal(aiErrorClass(new AiCallError("busy", 429)), "ai_busy:429");
  assert.equal(aiErrorClass(new Error("secret prompt text")), "error", "the message is never included");
  assert.equal(new AiCallError("timeout").message, "ai_timeout");
});

test("ops logs keep only allowlisted short fields; users are hashed (monitoring hygiene)", () => {
  const f = opsFields({ route: "decision-lab/analyze", outcome: "completed", situation: "Confidential client plan", email: "a@b.com", prompt: "x", message: "y", user: hashUser("2adae87a-c5e0-4ab7-b045-080eb0b2ea6f"), ms: 1234, mode: "x".repeat(200) });
  assert.deepEqual(Object.keys(f).sort(), ["mode", "ms", "outcome", "route", "user"]);
  assert.equal(f.mode.length, 64);
  assert.match(f.user, /^[0-9a-f]{12}$/);
  assert.notEqual(f.user, "2adae87a-c5e");
  assert.equal(hashUser("u1"), hashUser("u1"));
  assert.notEqual(hashUser("u1"), hashUser("u2"));
});

const src = p => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("AI routes finish before the platform limit: maxDuration 300 and a bounded AI call", () => {
  for (const p of ["src/app/api/decision-lab/analyze/route.ts", "src/app/api/decision-lab/thought-buddy/route.ts", "src/app/api/decision-lab/suggest-alternatives/route.ts", "src/app/api/ba-intelligence/analyze/route.ts"]) {
    const s = src(p);
    assert.match(s, /export const maxDuration = 300;/, p);
    assert.match(s, /interactiveAiLimits\(\)\)/, `${p} passes the bounded AI limits`);
  }
  const a = src("src/lib/anthropic.ts");
  assert.match(a, /timeoutMs[^\n]*120_000/);
  assert.match(a, /maxRetries: 1/);   // 2 × 120 s < 300 s
});

test("a failed or timed-out analysis releases the Free reservation before responding", () => {
  const s = src("src/app/api/decision-lab/analyze/route.ts");
  const handler = s.slice(s.indexOf("export async function POST"));
  const catchBlock = handler.slice(handler.lastIndexOf("} catch (error) {"));
  assert.ok(catchBlock.indexOf("await release()") < catchBlock.indexOf("NextResponse.json"), "release happens before the response");
  assert.match(catchBlock, /allowance: "not_used"/);
});

test("Decision Lab client: one request in flight; gate replies never logged or saved", () => {
  const s = src("src/app/decision-lab/DecisionLabClient.tsx");
  assert.match(s, /if \(inFlight\.current\) return;/);
  assert.match(s, /disabled=\{isRunning\}/, "cards are disabled while any analysis runs, including their own");
  assert.match(s, /disabled=\{loading !== null\}/, "result tabs are disabled while running");
  const runMode = s.slice(s.indexOf("async function runMode"), s.indexOf("function retryFailed"));
  assert.ok(runMode.indexOf("setGates(prev => ({ ...prev, [mode]: data.result }))") < runMode.indexOf("persistSession("), "gate branch returns before persistSession");
  assert.match(runMode, /return;   \/\/ not an analysis/);
  assert.doesNotMatch(s, /profile=\{null\}/, "QA-07: the sidebar receives the real profile");
  assert.doesNotMatch(s, /dangerouslySetInnerHTML=\{\{ __html: [a-z]+\.replace/, "no unescaped model text is inserted as HTML");
});

test("payment and AI logs carry no raw user ids, Stripe metadata or customer ids", () => {
  for (const p of ["src/app/api/stripe/webhook/route.ts", "src/app/api/stripe/checkout/route.ts", "src/app/api/stripe/verify-session/route.ts", "src/app/api/decision-lab/analyze/route.ts"]) {
    const s = src(p);
    assert.doesNotMatch(s, /console\.(log|warn|error)\([^)]*(user\.id|userId|metadata|customerId|subscription\.id|sub\.id)/, p);
  }
});
