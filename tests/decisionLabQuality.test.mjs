// Release 3 — Decision Lab quality: stated options (QA-02), structured gate, shared context rules (QA-03), Thought Buddy naming (QA-04).
// Run (Node 22): node --experimental-strip-types --test tests/decisionLabQuality.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { extractStatedOptions } from "../src/lib/decisionLabOptions.ts";
import { parseGate, GATE_TEXT, isGateMessage, isOneOptionGate } from "../src/lib/decisionLabGate.ts";
import { buildWorkContext, WORK_CONTEXT } from "../src/lib/projects/workContext.ts";

test("QA-02: options written as 'Option A …, and Option B …' prose are found", () => {
  const o = extractStatedOptions("Option A, renegotiate supplier contracts first, and Option B, implement a purchase approval workflow first, to cut purchasing costs by 10 percent in 3 months.");
  assert.equal(o.length, 2, JSON.stringify(o));
  assert.match(o[0], /^renegotiate supplier contracts first$/);
  assert.match(o[1], /^implement a purchase approval workflow first/);
});

test("QA-02: a three-option list and a numbered list framed as a risks question are found", () => {
  assert.equal(extractStatedOptions("Which should we pick?\n1. Renegotiate supplier contracts\n2. Purchase approval workflow\n3. Consolidate suppliers").length, 3);
  assert.equal(extractStatedOptions("What are the risks of these?\n- Build the workflow in an approved tool\n- Keep the manual process but document it").length, 2);
  assert.equal(extractStatedOptions("Option 1: automate the workflow. Option 2: document the manual process.").length, 2);
  assert.equal(extractStatedOptions("Option A: automate the workflow\nOption B: keep the manual process but document it").length, 2);
});

test("not explicit enough → left to the model (no false positives)", () => {
  assert.deepEqual(extractStatedOptions("Should we automate the workflow or keep the manual process?"), []);
  assert.deepEqual(extractStatedOptions("Option A: automate the workflow."), [], "a single labelled option");
  assert.deepEqual(extractStatedOptions("We have no option but to cut costs by 10 percent."), []);
  assert.deepEqual(extractStatedOptions("Requests arrive by email.\nTurnaround is 9 days."), [], "plain lines are not a list");
});

test("structured gate: markers and older sentences are recognised; the server supplies the wording", () => {
  assert.equal(parseGate("GATE_ONE_OPTION"), "one");
  assert.equal(parseGate("  GATE_NO_OPTIONS\n"), "none");
  assert.equal(parseGate("I can see one option in what you've described, but …"), "one", "older saved sessions");
  assert.equal(parseGate("# Compare Options\n\n**Situation:** … GATE_ONE_OPTION"), null, "only a leading marker counts");
  assert.equal(parseGate("# Compare Options\n..."), null);
  assert.ok(isGateMessage(GATE_TEXT.one) && isOneOptionGate(GATE_TEXT.one));
  assert.ok(isGateMessage(GATE_TEXT.none) && !isOneOptionGate(GATE_TEXT.none));
  for (const t of Object.values(GATE_TEXT)) assert.match(t, /run Compare Options again/, "never a dead end: tells the user what to do");
  assert.doesNotMatch(GATE_TEXT.one, /I can suggest/, "does not promise a Pro-only helper");
});

test("QA-03: Decision Lab reads the project through the shared rules (relevant, trust-labelled, no delivery detail)", () => {
  const a = (id, type, content, status = "approved", version = 1) => ({ id, type, title: type, content, status, version });
  const ctx = buildWorkContext({
    area: "decision-lab",
    project: { name: "EPCOR", problem_statement: "Inspection requests take 9 days.", methodology: "agile" },
    notes: [{ id: "n1", source_label: "Coordinator notes", source_text: "Duplicates are common.", created_at: "2026-11-20T00:00:00Z" }],
    artifacts: [a("pa", "problem_analysis", "PA body"), a("rq", "requirements", "REQ body"), a("rqd", "requirements", "REQ draft", "draft", 2),
      a("tc", "test_case", "TEST body"), a("us", "user_stories", "STORY body"), a("dl", "decision_lab_output", "OTHER DECISION")],
    findings: [{ id: "f1", session_id: "s1", category: "business_rule", finding_text: "Audit needs full history." }, { id: "f2", session_id: "s1", category: "edge_case", finding_text: "EDGE" }],
    decisions: [{ id: "d1", decision_text: "Use the approved tool list", status: "accepted", created_at: "2026-11-20" }, { id: "d2", decision_text: "Hire a coordinator", status: "rejected", created_at: "2026-11-21" }],
  });
  const t = ctx.text;
  for (const want of ["Inspection requests take 9 days.", "PA body", "REQ body", "Duplicates are common.", "Audit needs full history.", "Accepted — authoritative", "Rejected — explicitly decided against", "unvalidated source material"]) assert.ok(t.includes(want), want);
  for (const not of ["TEST body", "STORY body", "OTHER DECISION", "REQ draft", "EDGE"]) assert.ok(!t.includes(not), `excluded: ${not}`);
  assert.deepEqual(ctx.sourceIds.sort(), ["pa", "rq"]);
  assert.ok(!ctx.parts.some(p => p.kind === "current-approved" || p.kind === "current-draft"), "no 'own document' baseline for Decision Lab");
  assert.deepEqual(WORK_CONTEXT["decision-lab"].artifactTypes, ["problem_analysis", "stakeholder_analysis", "process_map", "requirements", "brd"]);
});

const src = p => readFileSync(new URL(`../${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("analysis route: situation first, stated options passed, one context rule for all five modes, structured gate", () => {
  const r = src("src/app/api/decision-lab/analyze/route.ts");
  assert.doesNotMatch(r, /getApprovedArtifacts/, "the old every-approved-document builder is gone");
  assert.match(r, /buildWorkContext\(\{\s*area: "decision-lab"/);
  assert.match(r, /rawPrompt\.split\(DATE_PLACEHOLDER\)\.join\(currentDate\) \+ PROJECT_CONTEXT_RULE/, "the same rule is appended to every mode's prompt");
  const assembly = r.slice(r.indexOf("const userContent = ["), r.indexOf('].join("\\n\\n");'));
  assert.ok(assembly.indexOf("[SITUATION]") < assembly.indexOf("[OPTIONS STATED BY THE USER") && assembly.indexOf("[OPTIONS STATED BY THE USER") < assembly.indexOf("[PROJECT CONTEXT — BACKGROUND ONLY]"), "situation, then options, then background");
  assert.match(r, /Count only from the situation, never from project context/);
  assert.match(r, /exactly this one token and nothing else:\n\nGATE_NO_OPTIONS/);
  assert.match(r, /exactly this one token and nothing else:\n\nGATE_ONE_OPTION/);
  assert.match(r, /const gate = parseGate\(reply\);/);
  assert.doesNotMatch(r, /I can suggest some alternatives worth exploring/);
});

test("QA-04: the feature is called Thought Buddy everywhere users see it", () => {
  const files = [];
  const walk = d => { for (const f of readdirSync(new URL(`../${d}`, import.meta.url))) { const p = `${d}/${f}`; if (statSync(new URL(`../${p}`, import.meta.url)).isDirectory()) walk(p); else if (/\.(tsx|ts)$/.test(f)) files.push(p); } };
  walk("src/app"); walk("src/components");
  const offenders = files.filter(f => />\s*Decision Explorer\s*</.test(src(f)) || /"Decision Explorer"/.test(src(f)) || /A Decision Explorer/.test(src(f)));
  assert.deepEqual(offenders, []);
  const c = src("src/app/decision-lab/DecisionLabClient.tsx");
  assert.match(c, />\s*Thought Buddy\s*<\/div>/);
  assert.match(c, /You don&apos;t need to run an analysis first/);
  const faq = src("src/app/faq/page.tsx");
  assert.match(faq, /Thought Buddy \(Pro\)/);
  assert.doesNotMatch(faq, /recommends one with stated reasoning/, "Compare Options does not recommend");
  assert.match(faq, /Can't find an answer\?/);
});
