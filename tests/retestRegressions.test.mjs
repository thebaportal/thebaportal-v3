// Regression tests for the defects the adversarial tester found in the retest fixes
// (docs/testing/releases/retest-fixes-2026-11-29.md): EXP-1, EXP-2, EXP-3, REV-D2, IMP-D4.
// Each reproduces the tester's scenario; each failed before the correction.
// Run (Node 22): node --experimental-strip-types --test tests/retestRegressions.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { mergeContinuation, splitDeliverable } from "../src/lib/deliverable.ts";
import { describeChanges } from "../src/lib/projects/versionChanges.ts";
import { computeImpacts } from "../src/lib/projects/impact.ts";

// ── EXP-2 (High): real changes inside stories and test cases must be reported ──
test("EXP-2: a reworded story acceptance criterion is reported, never 'No differences found'", () => {
  const v1 = "# User Stories\n\n## Stories\n\n**US-001: Submit online** (Satisfies: FR-001)\nAs a contractor, I want to submit online.\n- US-001-AC-1: Given a permit, when I submit, then I get a number.\n- US-001-AC-2: Given no permit, when I submit, then the form is rejected.\n\n**US-002: Track** (Satisfies: FR-002)\nAs a coordinator, I want a queue.";
  const v2 = v1.replace("then the form is rejected.", "then the form says which field is missing.");
  assert.deepEqual(describeChanges(v1, v2), ["Changed: US-001"]);
  assert.deepEqual(describeChanges(v1, v1.replace("Satisfies: FR-002)", "Satisfies: FR-002) Priority: High")), ["Changed: US-002"], "a priority change");
  const t1 = "## Test Cases\n\n**TC-001: Submit with permit**\nCovers: FR-001\nExpected Result: A number is shown.";
  assert.deepEqual(describeChanges(t1, t1.replace("Submit with permit", "Submit with a valid permit")), ["Changed: TC-001"], "a renamed test case");
});

// ── REV-D2 (Medium): renumbering alone is not a change ──
test("REV-D2: questions that are only renumbered are not reported; the inserted one is", () => {
  const qs = ["Which fields are mandatory?", "What are working hours?", "Who approves exceptions?"];
  const v1 = "## Open Questions\n" + qs.map((q, i) => `${i + 1}. ${q}`).join("\n");
  const v2 = "## Open Questions\n1. Is there one team or several?\n" + qs.map((q, i) => `${i + 2}. ${q}`).join("\n");
  assert.deepEqual(describeChanges(v1, v2), ["Open Questions: 1 item added (#1)"]);
  assert.deepEqual(describeChanges(v1, "## Open Questions\n" + qs.slice(0, 2).map((q, i) => `${i + 1}. ${q}`).join("\n")), ["Open Questions: 1 item removed"]);
});

// ── EXP-3 (High): a restart without the title line must not be saved ──
const SO_FAR = "# Testing\n**Project:** X\n\n## Test Scenarios\n\nTS-001: Intake\n\n## Test Cases\n\n**TC-001: Submit**\nCovers: FR-001\n\n**TC-002: Reject**\nCovers: FR-002\nSteps: 1. Open the form";
test("EXP-3: a continuation that restarts at an earlier section is rejected", () => {
  assert.equal(mergeContinuation(SO_FAR, "## Test Scenarios\n\nTS-001: Intake\n\n## Test Cases\n\n**TC-001: Submit**").restarted, true);
});
test("EXP-3: a continuation with a title variant ('# Testing (continued)') is rejected", () => {
  assert.equal(mergeContinuation(SO_FAR, "# Testing (continued)\n\n**TC-003: Track**").restarted, true);
});
test("EXP-3: a continuation that defines an earlier item again is rejected", () => {
  assert.equal(mergeContinuation(SO_FAR, "\n2. Submit\n\n**TC-001: Submit**\nCovers: FR-001").restarted, true);
});
test("EXP-3: repeating the CURRENT section heading is dropped, not a restart", () => {
  const r = mergeContinuation(SO_FAR, "## Test Cases\n\n**TC-003: Track**\nCovers: FR-003");
  assert.equal(r.restarted, false);
  assert.equal((r.merged.match(/^## Test Cases$/gm) ?? []).length, 1);
  assert.match(r.merged, /\*\*TC-003: Track\*\*/);
});
test("EXP-3: rewriting the item that was cut off replaces it instead of duplicating it", () => {
  const r = mergeContinuation(SO_FAR, "**TC-002: Reject**\nCovers: FR-002\nSteps: 1. Open the form\n2. Leave the permit empty");
  assert.equal(r.restarted, false);
  assert.equal((r.merged.match(/\*\*TC-002/g) ?? []).length, 1);
  assert.match(r.merged, /2\. Leave the permit empty$/);
});

// ── EXP-1 (Medium): a cut on a line break must not glue lines ──
test("EXP-1: a cut-off document keeps its trailing line break, and the join restores line starts", () => {
  const reply = "<<<DELIVERABLE>>>\n# Testing\n\n**TC-015: X**\nCovers: FR-001\n\n---\n";
  assert.match(splitDeliverable(reply).document, /---\n$/, "the trailing newline of a cut-off document is kept");
  const r = mergeContinuation("# Testing\n\n**TC-015: X**\nCovers: FR-001\n\n---", "**TC-016 · Track**\nCovers: FR-002");
  assert.doesNotMatch(r.merged, /---\*\*TC-016/);
  assert.match(r.merged, /---\n\*\*TC-016 · Track\*\*/);
  assert.equal(mergeContinuation("Steps: 1. Open the", " form and submit.").merged, "Steps: 1. Open the form and submit.", "mid-sentence joins stay on the line");
});

// ── IMP-D4 (Low): a reviewed change is not raised again ──
test("IMP-D4: after v1 → v2 was reviewed, approving v3 raises v2 → v3 only", () => {
  const a = (id, type, status, version, content = "", extra = {}) => ({ id, type, status, version, content, source_artifact_ids: [], lineage_id: null, ...extra });
  const arts = [
    a("r1", "requirements", "superseded", 1, "FR-010: Track.\nFR-011: Report monthly."),
    a("r2", "requirements", "superseded", 2, "FR-010: Track.\nFR-011: Report per team per week."),
    a("r3", "requirements", "approved", 3, "FR-010: Track and close.\nFR-011: Report per team per week."),
    a("t1", "test_case", "approved", 1, "**TC-1: R**\nCovers: FR-011", { source_artifact_ids: ["r1"] }),
  ];
  const r = computeImpacts(arts, [{ artifact_id: "t1", superseded_source_id: "r1", new_source_id: "r2" }]);
  assert.equal(r.items.length, 1);
  const ch = r.items[0].changes[0];
  assert.equal(`${ch.used.version}→${ch.current.version}`, "2→3");
  assert.deepEqual(ch.requirementItems, { added: [], removed: [], changed: ["FR-010"] });
  // reviewing v2 → v3 as well clears it
  assert.equal(computeImpacts(arts, [{ artifact_id: "t1", superseded_source_id: "r1", new_source_id: "r2" }, { artifact_id: "t1", superseded_source_id: "r2", new_source_id: "r3" }]).items.length, 0);
});

// ── EXP-4 (Medium) and EXP-5 (Low): client wiring ──
import { readFileSync } from "node:fs";
test("EXP-4: Testing replies keep their scope and a reload restores it, also while cut off", () => {
  const c = readFileSync(new URL("../src/app/projects/[id]/ProjectWorkspaceClient.tsx", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  assert.equal((c.match(/\.\.\.\(ws\.id === "testing" \? \{scope: scopeIds\} : \{\}\)/g) ?? []).length, 3, "send, edit, re-run");
  assert.match(c, /\.\.\.\(m\.scope \? \{scope: m\.scope\} : \{\}\)/, "continuation keeps it");
  assert.match(c, /const lastScope = \[\.\.\.msgs\]\.reverse\(\)\.find\(m => m\.role === "assistant" && Array\.isArray\(m\.scope\)\)\?\.scope;/);
});
test("EXP-5: the Continue failure message has no nested brackets", () => {
  const c = readFileSync(new URL("../src/app/projects/[id]/ProjectWorkspaceClient.tsx", import.meta.url), "utf8");
  assert.match(c, /Couldn't continue the document\$\{res\.ok \? "" : ` \(error \$\{res\.status\}\)`\}\. Nothing was lost/);
  assert.doesNotMatch(c, /requestFailureText\(res\.status\)\.replace\(\/\[\.,\]\.\*\$\//);
});
