// Release 4 — connected workspace and traceability: Testing scope/source integrity (mandatory),
// RTM direct vs indirect (QA-06), approval guidance and connection wording (QA-05/QA-16), RTM explanation (QA-09).
// Run (Node 22): node --experimental-strip-types --test tests/connectedWorkspace.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildRTMView, storySatisfies } from "../src/lib/rtm.ts";
import { checkTestingCitations, restoreScope, storiesNewerThanTesting } from "../src/lib/projects/testingIntegrity.ts";
import { draftOnlyUpstream, upstreamTypes, buildWorkContext } from "../src/lib/projects/workContext.ts";
import { computeImpacts } from "../src/lib/projects/impact.ts";
import { computeAttention } from "../src/lib/projects/attention.ts";

const a = (id, type, status, version, content = "", extra = {}) => ({ id, type, status, version, content, source_artifact_ids: [], lineage_id: null, created_at: "2026-11-20T10:00:00Z", ...extra });
const REQ = "## Functional Requirements\nFR-001: Submit a request.\nFR-002: Track a request.\nFR-003: Report on requests.\n## Business Rules\nBR-001: Requests need an address.";
const STORIES = "**US-001: Submit** (Satisfies: FR-001, BR-001)\nAs a coordinator…\n\n**US-002: Track** (Satisfies: FR-002)\nAs a coordinator…\n\n**US-003: Report** (Satisfies: FR-003, FR-099)\nAs a manager…";
const TESTS = "**TC-001: Submit**\nCovers: FR-001, BR-001\n\n**TC-002: Track**\nCovers: FR-002\n";

// ── Testing integrity (mandatory) ───────────────────────────────────────────
test("a Testing reply citing requirements outside the declared scope is not safe to save", () => {
  const c = checkTestingCitations(TESTS, [], ["FR-001", "FR-002", "FR-003", "BR-001"]);
  assert.equal(c.ok, false, "empty scope + cited requirements (taken from conversation history) must not save silently");
  assert.deepEqual(c.outOfScope, ["BR-001", "FR-001", "FR-002"]);
  assert.deepEqual(c.notInRequirements, []);
  assert.equal(checkTestingCitations(TESTS, ["FR-001", "FR-002", "BR-001"], ["FR-001", "FR-002", "FR-003", "BR-001"]).ok, true);
  assert.equal(checkTestingCitations(TESTS, ["FR-001"], ["FR-001", "FR-002", "FR-003", "BR-001"]).ok, false, "partly out of scope");
});

test("a Testing reply citing ids that are not in the approved Requirements is never saved as-is", () => {
  const c = checkTestingCitations("**TC-001: X**\nCovers: FR-001, FR-777", ["FR-001"], ["FR-001"]);
  assert.equal(c.ok, false); assert.deepEqual(c.notInRequirements, ["FR-777"]);
});

test("Testing from the BA's own input (no requirement ids) or citing stories only is still saveable", () => {
  assert.equal(checkTestingCitations("**TC-001: Login**\nCovers: US-001", [], []).ok, true);
  assert.equal(checkTestingCitations("**TC-001: Login**\nSteps: …", [], []).ok, true);
});

test("reopening Testing restores the scope of its latest version (working Draft first)", () => {
  const arts = [
    a("t1", "test_case", "approved", 1, TESTS, { reasoning_context: { scope_ids: ["FR-001", "FR-002"] } }),
    a("t2", "test_case", "draft", 2, TESTS, { reasoning_context: { scope_ids: ["FR-001", "FR-002", "BR-001", "FR-999"] } }),
  ];
  assert.deepEqual(restoreScope(arts, ["FR-001", "FR-002", "FR-003", "BR-001"]), ["FR-001", "FR-002", "BR-001"], "ids no longer offered are dropped");
  assert.deepEqual(restoreScope([arts[0]], ["FR-001", "FR-002"]), ["FR-001", "FR-002"]);
  assert.deepEqual(restoreScope([a("t0", "test_case", "approved", 1, TESTS)], ["FR-001"]), [], "no recorded scope → nothing assumed");
});

test("a Testing version saved with its scope records the Requirements it tests (impact can then be raised)", () => {
  const req1 = a("r1", "requirements", "approved", 1, REQ);
  const ctx = buildWorkContext({ area: "testing", project: { name: "P" }, notes: [], artifacts: [req1], findings: [], decisions: [], testingScopeIds: ["FR-001", "FR-002", "BR-001"] });
  assert.deepEqual(ctx.sourceIds, ["r1"], "the scope connects the version to Requirements v1");
  const empty = buildWorkContext({ area: "testing", project: { name: "P" }, notes: [], artifacts: [req1], findings: [], decisions: [], testingScopeIds: [] });
  assert.deepEqual(empty.sourceIds, [], "empty scope → no connection; which is why such a reply is held, not saved");
  // Saved connected → approving Requirements v2 raises a possible impact on Testing
  const r = computeImpacts([{ ...req1, status: "superseded" }, a("r2", "requirements", "approved", 2, REQ.replace("Track a request", "Track and close a request")),
    a("t1", "test_case", "approved", 1, TESTS, { source_artifact_ids: ctx.sourceIds, reasoning_context: { scope_ids: ["FR-001", "FR-002", "BR-001"] } })]);
  assert.equal(r.items.length, 1); assert.equal(r.items[0].type, "test_case");
  assert.deepEqual(r.items[0].changes[0].referencedChanged, ["FR-002"]);
});

test("the client routes every automatic Testing save through the scope check", () => {
  const c = readFileSync(new URL("../src/app/projects/[id]/ProjectWorkspaceClient.tsx", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  assert.equal((c.match(/await saveArtifact\(reply/g) ?? []).length, 0, "no reply is saved without saveWork");
  assert.equal((c.match(/await saveWork\(reply, \{sourceIds:ctx\.sourceIds/g) ?? []).length, 3, "send, edit, re-run");
  assert.match(c, /savedArtifactId = await saveWork\(mergedContent\)/, "continued generation");
  assert.match(c, /checkTestingCitations\(finalContent, scope, testingScopeCandidates\(artifacts\)\)/);
  assert.match(c, /setScopeIds\(restoreScope\(artifacts, testingScopeCandidates\(artifacts\)\)\)/);
  assert.match(c, /\.\.\.\(savedScope\.length>0\?\{scope_ids:savedScope\}:\{\}\)/, "the scope actually used is what is saved");
  assert.match(c, /Add to scope and save/); assert.match(c, /Don't save/);
});

// ── RTM (QA-06) ─────────────────────────────────────────────────────────────
test("RTM: requirements and stories are separate; 'covered' is direct only; indirect is shown, never counted", () => {
  const v = buildRTMView([a("r", "requirements", "approved", 1, REQ), a("s", "user_stories", "approved", 1, STORIES), a("t", "test_case", "approved", 1, TESTS)]);
  assert.deepEqual(v.requirements.map(r => r.id), ["BR-001", "FR-001", "FR-002", "FR-003"]);
  assert.deepEqual(v.stories.map(s => s.id), ["US-001", "US-002", "US-003"]);
  assert.deepEqual(v.counts, { requirements: 4, requirementsCovered: 3, stories: 3, storiesDirect: 0, storiesIndirectOnly: 2 });
  assert.deepEqual(v.stories[0].coveredBy, []);
  assert.deepEqual(v.stories[0].indirect, [{ via: "FR-001", tests: ["TC-001"] }, { via: "BR-001", tests: ["TC-001"] }]);
  assert.deepEqual(v.stories[2].indirect, [], "FR-003 untested → no indirect line");
  assert.ok(!v.requirements.some(r => r.id === "FR-099"), "a story citing a requirement that isn't in the approved Requirements adds no phantom row");
  const direct = buildRTMView([a("r", "requirements", "approved", 1, REQ), a("s", "user_stories", "approved", 1, STORIES), a("t", "test_case", "approved", 1, TESTS + "\n**TC-003: Story**\nCovers: US-002")]);
  assert.equal(direct.counts.storiesDirect, 1); assert.deepEqual(direct.stories[1].coveredBy, ["TC-003"]);
});

test("RTM uses approved work only (drafts never count)", () => {
  const v = buildRTMView([a("r", "requirements", "draft", 1, REQ), a("t", "test_case", "approved", 1, TESTS)]);
  assert.equal(v.counts.requirements, 0);
});

test("story Satisfies tags are read per story", () => {
  assert.deepEqual(Object.fromEntries(storySatisfies(STORIES)), { "US-001": ["FR-001", "BR-001"], "US-002": ["FR-002"], "US-003": ["FR-003", "FR-099"] });
});

test("the Excel traceability sheet uses the same direct/indirect view; the RTM panel has an Export button", () => {
  const x = readFileSync(new URL("../src/lib/xlsxExport.ts", import.meta.url), "utf8");
  assert.match(x, /buildRTMView\(rtmArtifacts\)/); assert.match(x, /"Indirect only"/); assert.doesNotMatch(x, /buildRTM\(rtmArtifacts\)/);
  const c = readFileSync(new URL("../src/app/projects/[id]/ProjectWorkspaceClient.tsx", import.meta.url), "utf8");
  assert.match(c, /Export \(\.xlsx\)/); assert.match(c, /Indirect: via/); assert.match(c, /covered directly/);
});

// ── Attention: stories approved after Testing ───────────────────────────────
test("Attention: User Stories newer than the approved Testing, with uncited stories", () => {
  const arts = [a("r", "requirements", "approved", 1, REQ), a("t", "test_case", "approved", 1, TESTS, { created_at: "2026-11-20T10:00:00Z" }),
    a("s", "user_stories", "approved", 1, STORIES, { created_at: "2026-11-21T10:00:00Z" })];
  const n = storiesNewerThanTesting(arts);
  assert.deepEqual(n.uncited, ["US-001", "US-002", "US-003"]);
  const item = computeAttention(arts, []).find(i => i.id.startsWith("stories-after-testing"));
  assert.ok(item && /User Stories v1 is newer than the approved Testing v1: 3 stories have no test case/.test(item.text));
  assert.equal(storiesNewerThanTesting(arts.map(x => x.id === "s" ? { ...x, created_at: "2026-11-19T10:00:00Z" } : x)), null, "stories older than Testing → nothing");
  const scoped = arts.map(x => x.id === "t" ? { ...x, reasoning_context: { scope_ids: ["FR-002"] } } : x);
  assert.deepEqual(storiesNewerThanTesting(scoped).uncited, ["US-002"], "only stories in the round's scope count");
});

// ── Approval guidance and connection wording (QA-05, QA-16) ─────────────────
test("QA-05: upstream work that is only a Draft is named, per area", () => {
  const drafts = [a("pa", "problem_analysis", "draft", 1), a("rq", "requirements", "draft", 1, REQ), a("us", "user_stories", "draft", 1, STORIES)];
  assert.deepEqual(draftOnlyUpstream("user-stories", drafts).map(d => `${d.label} v${d.version}`), ["Requirements v1"]);
  assert.deepEqual(draftOnlyUpstream("testing", drafts).map(d => d.label), ["Requirements", "User Stories"]);
  assert.deepEqual(draftOnlyUpstream("requirements", drafts).map(d => d.label), ["Problem Analysis"]);
  assert.deepEqual(draftOnlyUpstream("user-stories", [...drafts, a("rq0", "requirements", "approved", 1, REQ)]), [], "an approved version is in use");
});

test("QA-05/16: all-draft work is 'not connected yet', not 'connection unavailable'; Problem Analysis never flagged", () => {
  const r = computeImpacts([a("pa", "problem_analysis", "draft", 1), a("sa", "stakeholder_analysis", "draft", 1), a("rq", "requirements", "draft", 1, REQ),
    a("us", "user_stories", "draft", 1, STORIES), a("tc", "test_case", "draft", 1, TESTS)]);
  assert.deepEqual(r.unavailable, []);
  assert.deepEqual(r.noApprovedUpstream.map(u => u.label), ["Requirements", "Stakeholder Analysis", "Testing", "User Stories"]);
  assert.deepEqual(upstreamTypes("problem_analysis"), []);
  // approved upstream exists but nothing was recorded → genuinely unknown
  const u = computeImpacts([a("rq", "requirements", "approved", 1, REQ), a("tc", "test_case", "approved", 1, TESTS)]);
  assert.deepEqual(u.unavailable.map(x => x.label), ["Testing"]);
});

test("copy: no 'Workstreams are independent'; Free RTM link explains before Pricing", () => {
  const c = readFileSync(new URL("../src/app/projects/[id]/ProjectWorkspaceClient.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(c, /Workstreams are independent/);
  assert.match(c, /When you approve work, it is shared automatically/);
  assert.match(c, /The Requirements Traceability Matrix shows which approved requirements and user stories your test cases cover/);
  assert.match(c, /is a draft\. Approve it to use it here\./);
  const h = readFileSync(new URL("../src/app/projects/[id]/ProjectHome.tsx", import.meta.url), "utf8");
  assert.match(h, /Only approved work is shared between areas/);
});

test("whitespace normalisation regex is /\\s+/ (backlog fix)", () => {
  const w = readFileSync(new URL("../src/lib/projects/workContext.ts", import.meta.url), "utf8");
  assert.match(w, /const norm = \(t: string\) => t\.replace\(\/\\s\+\/g, " "\)\.trim\(\);/);
});

test("an existing Testing version without a recorded scope or source is described as such, never given one", async () => {
  const { testingRecordState } = await import("../src/lib/projects/testingIntegrity.ts");
  const old = a("t2", "test_case", "approved", 2, TESTS);   // e.g. Testing v2 saved as a follow-up before Release 4
  assert.deepEqual(testingRecordState([old]), { version: 2, status: "approved", missingScope: true, missingSources: true });
  assert.deepEqual(restoreScope([old], ["FR-001", "FR-002"]), [], "no scope is invented");
  assert.equal(testingRecordState([a("t3", "test_case", "draft", 3, TESTS, { source_artifact_ids: ["r1"], reasoning_context: { scope_ids: ["FR-001"] } }), old]), null, "the working Draft recorded both");
  assert.deepEqual(testingRecordState([a("t1", "test_case", "approved", 1, TESTS, { source_artifact_ids: ["r1"] })]).missingScope, true);
  const c = readFileSync(new URL("../src/app/projects/[id]/ProjectWorkspaceClient.tsx", import.meta.url), "utf8");
  assert.match(c, /Nothing has been assumed about which requirements it covers/);
});
