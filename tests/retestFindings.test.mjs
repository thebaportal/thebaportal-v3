// Retest fixes (29 Nov 2026): RT-01 continuation, QA-19/20 impact in work areas and RTM,
// RT-02 verified revision changes, duplicate document titles.
// Run (Node 22): node --experimental-strip-types --test tests/retestFindings.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mergeContinuation, DELIVERABLE_RULE } from "../src/lib/deliverable.ts";
import { describeChanges } from "../src/lib/projects/versionChanges.ts";
import { areaImpact, affectedLabel } from "../src/lib/projects/areaImpact.ts";
import { computeImpacts } from "../src/lib/projects/impact.ts";
import { splitTitle } from "../src/lib/documentTitle.ts";
import { documentAiLimits, AI_CALL_DEADLINE_MS, INTERACTIVE_ROUTE_LIMIT_MS } from "../src/lib/anthropic.ts";

const src = p => readFileSync(new URL(`../${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const SO_FAR = "# Testing\n\n## Test Cases\n\n**TC-044: Duplicate request**\nCovers: FR-013\nSteps: 1. Submit the same request twice";

// ── RT-01 ──────────────────────────────────────────────────────────────────
test("RT-01: a continuation is joined where the document stopped; repeated words are trimmed", () => {
  // the model repeats the last line it saw; the repeat is trimmed
  const r = mergeContinuation(SO_FAR, "Steps: 1. Submit the same request twice\n2. Check the queue\n\n**TC-045: …**");
  assert.equal(r.restarted, false);
  assert.equal(r.merged, SO_FAR + "\n2. Check the queue\n\n**TC-045: …**");
  assert.equal(mergeContinuation(SO_FAR, " within 1 minute.").merged, SO_FAR + " within 1 minute.");
});

test("RT-01: a continuation that restarts the document is detected and never appended", () => {
  const r = mergeContinuation(SO_FAR, "# Testing\n\n## Test Scenarios\n\nTS-001: …");
  assert.deepEqual(r, { merged: SO_FAR, restarted: true });
  assert.equal(mergeContinuation("# Test Cases\nabc", "<<<DELIVERABLE>>>\n# Test Cases\nabc").restarted, true, "a restart wrapped in the start marker too");
});

test("RT-01: the Continue request quotes the tail, failures are shown, and work-area AI calls end before the platform limit", () => {
  const c = src("src/app/projects/[id]/ProjectWorkspaceClient.tsx");
  assert.match(c, /const tail = target\.content\.slice\(-1500\);/);
  assert.match(c, /It currently ends with exactly this text/);
  assert.match(c, /mergeContinuation\(target\.content, data\.response\)/);
  assert.match(c, /Couldn't continue the document/);
  assert.doesNotMatch(c, /\/\/ Leave the message as still truncated/, "no silent catch");
  delete process.env.AI_REQUEST_DEADLINE_MS;
  assert.deepEqual(documentAiLimits(), { timeoutMs: AI_CALL_DEADLINE_MS, maxRetries: 1, deadlineMs: AI_CALL_DEADLINE_MS });
  for (const r of ["analyze", "documents", "process", "requirements", "stakeholders", "testing", "user-stories"]) {
    const s = src(`src/app/api/workspace/${r}/route.ts`);
    assert.match(s, /\}, documentAiLimits\(\)\);/, r);
    assert.equal(Number(s.match(/export const maxDuration = (\d+);/)[1]) * 1000, INTERACTIVE_ROUTE_LIMIT_MS, r);
  }
  assert.match(DELIVERABLE_RULE, /never restart it, never repeat its title or earlier sections/);
});

// ── QA-19 / QA-20 ──────────────────────────────────────────────────────────
const a = (id, type, status, version, content = "", extra = {}) => ({ id, type, status, version, content, source_artifact_ids: [], lineage_id: null, ...extra });
const R1 = "FR-010: Track a request.\nFR-011: Report totals monthly.";
const R2 = "FR-010: Track a request.\nFR-011: Report totals per team per week.\nFR-014: Export the report.";
const tc = a("t1", "test_case", "approved", 1, "**TC-008: Report**\nCovers: FR-011", { source_artifact_ids: ["r1"] });
const us = a("u1", "user_stories", "approved", 1, "**US-011: Report** (Satisfies: FR-011)", { source_artifact_ids: ["r1"] });
const impacts = computeImpacts([a("r1", "requirements", "superseded", 1, R1), a("r2", "requirements", "approved", 2, R2), tc, us]);

test("QA-19/20: Testing and User Stories each get their own impact notice, with the changed and added requirements", () => {
  const t = areaImpact(impacts, "test_case"), s = areaImpact(impacts, "user_stories");
  assert.equal(affectedLabel(t.item), "Testing v1");
  assert.deepEqual(t.lines, ["Requirements v1 → v2 (changed: FR-011; added: FR-014)"]);
  assert.equal(t.changedRequirements.get("FR-011"), "Requirements v1 → v2");
  assert.ok(s && s.changedRequirements.has("FR-011"));
  assert.equal(areaImpact(impacts, "brd"), null, "no notice where nothing changed");
  const reviewed = computeImpacts([a("r1", "requirements", "superseded", 1, R1), a("r2", "requirements", "approved", 2, R2), tc],
    [{ artifact_id: "t1", superseded_source_id: "r1", new_source_id: "r2" }]);
  assert.equal(areaImpact(reviewed, "test_case"), null, "a reviewed impact no longer shows");
});

test("QA-19/20: the work areas and the RTM show it; nothing is revised automatically", () => {
  const c = src("src/app/projects/[id]/ProjectWorkspaceClient.tsx");
  assert.match(c, /const impact = areaImpact\(impacts, ws\.artifactType\);/);
  assert.match(c, /Nothing has been changed; review it and decide whether it needs revising\./);
  assert.match(c, /<ImpactPanel projectId=\{project\.id\} impacts=\{\{\.\.\.impacts, items:\[impact\.item\]/);
  assert.match(c, /May be out of date: \{r\.id\} changed/);
  assert.match(c, /may be out of date` : ""/);
  assert.match(c, /May be out of date: \{staleStory\(st\.satisfies\)\} changed after this story was written/);
});

// ── RT-02 ──────────────────────────────────────────────────────────────────
test("RT-02: the verified change list reports what actually changed (the retest's FR-011 revision)", () => {
  const v1 = "# Requirements\n\n## Functional Requirements\nFR-011: Report totals monthly.\n\n## Open Questions\n1. Which fields are mandatory?\n2. Working hours?";
  const v2 = "# Requirements\n\n## Functional Requirements\nFR-011: Report totals per team per week.\n\n## Open Questions\n1. Which fields are mandatory?\n2. Working hours?\n3. **What does \"per team\" mean in FR-011?** Unclear.";
  assert.deepEqual(describeChanges(v1, v2), ["Requirements changed: FR-011", "Open Questions: 1 item added or reworded (#3)"]);
  assert.deepEqual(describeChanges(v1, v1), ["No differences found"]);
  assert.deepEqual(describeChanges("**TC-001: A**\nCovers: FR-1", "**TC-001: A**\nCovers: FR-1\n**TC-002: B**"), ["Added: TC-002"]);
  assert.match(DELIVERABLE_RULE, /Never say that other parts are unchanged/);
  const c = src("src/app/projects/[id]/ProjectWorkspaceClient.tsx");
  assert.match(c, /Checked against \{msg\.changesFrom\}/);
  assert.match(c, /const prev = savedVersions\.find\(v => v\.status === "approved"\) \?\? savedVersions\[0\];/, "baseline = Approved version when there is one");
  assert.equal((c.match(/changesSince\(reply\)/g) ?? []).length, 3, "send, edit, re-run");
});

// ── Duplicate titles ───────────────────────────────────────────────────────
test("one title per document: the leading H1 becomes the title and is not repeated in the body", () => {
  assert.deepEqual(splitTitle("# Requirements\n**Project:** X\n\n## Functional", "Requirements"), { title: "Requirements", body: "**Project:** X\n\n## Functional" });
  assert.deepEqual(splitTitle("\n# **Business Requirements Document**\nText", "Business Case"), { title: "Business Requirements Document", body: "Text" });
  assert.deepEqual(splitTitle("## Problem Statement\nText", "Problem Analysis"), { title: "Problem Analysis", body: "## Problem Statement\nText" }, "no H1: label kept, body untouched");
  assert.match(src("src/components/DocumentViewer.tsx"), /const \{ title, body: content \} = splitTitle\(rawContent, label\);/);
  const x = src("src/lib/exportDoc.ts");
  for (const re of [/metaHtml\(m, t\.title\)\}\$\{bodyHtml\(t\.body\)\}/, /para\(\[\{ text: t\.title, bold: true \}\], 22/, /for \(const b of parseBlocks\(t\.body\)\)/]) assert.match(x, re);
  assert.match(src("src/app/api/workspace/export/route.ts"), /const lines = \(titled \? titled\.body : content\)\.split\("\\n"\);/);
  assert.match(src("src/app/api/workspace/testing/route.ts"), /omitting Test Scenarios where it does not apply:\n\n# Testing\n/);
  assert.match(src("src/app/projects/[id]/ProjectWorkspaceClient.tsx"), /test_case:"Testing",/, "one label for Testing in titles, export metadata and filenames");
});
