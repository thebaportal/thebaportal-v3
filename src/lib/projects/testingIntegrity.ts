// Testing scope and source integrity (Release 4, mandatory correction).
//
// Defect (QA-06 investigation): the scope picker was shown only on an empty Testing
// start and started empty on every visit, while every request also carried the whole
// conversation. A follow-up after a reload therefore ran with NO declared scope, the
// model cited requirements from earlier turns, and the version was saved with no
// scope and no source connection, invisible to impact detection.
//
// Rules enforced here (pure, unit-tested; used by the Testing work area before saving):
//   - The scope is restored from the latest Testing version when the area opens.
//   - A Testing reply is saved only if every requirement it cites is in the declared
//     scope. Otherwise the BA decides explicitly: add the cited requirements to the
//     scope (then save, connected to the Requirements version) or don't save.
//   - A reply citing requirement ids that are not in the approved Requirements is
//     never saved silently.
// Nothing here infers or creates connections for work saved in the past.

import { parseTestCaseCoverage } from "../rtm.ts";
import { requirementIds } from "./workContext.ts";

type A = { id: string; type: string; status: string; version: number; content: string; created_at?: string; reasoning_context?: Record<string, unknown> | null };
const REQ = /^(?:CAP|BR|FR|NFR)-\d+$/;
const byNumber = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true });

export interface CitationCheck {
  citedRequirements: string[];   // requirement ids named on Covers lines
  outOfScope: string[];          // cited, in the approved Requirements, but not in the declared scope
  notInRequirements: string[];   // cited but absent from the approved Requirements
  citedStories: string[];
  ok: boolean;                   // safe to save as-is
}

export function checkTestingCitations(content: string, scopeIds: string[], approvedRequirementIds: string[]): CitationCheck {
  const covers = parseTestCaseCoverage(content).flatMap(t => t.covers);
  const cited = [...new Set(covers.filter(id => REQ.test(id)))].sort(byNumber);
  const stories = [...new Set(covers.filter(id => /^US-\d+$/.test(id)))].sort(byNumber);
  const scope = new Set(scopeIds), known = new Set(approvedRequirementIds);
  const outOfScope = cited.filter(id => known.has(id) && !scope.has(id));
  const notInRequirements = cited.filter(id => !known.has(id));
  return { citedRequirements: cited, outOfScope, notInRequirements, citedStories: stories, ok: !outOfScope.length && !notInRequirements.length };
}

/** The scope of the latest Testing version (working Draft first, else Approved), limited to ids still offered. */
export function restoreScope(artifacts: A[], candidates: string[]): string[] {
  const testing = artifacts.filter(a => a.type === "test_case" && ["draft", "in_review", "approved"].includes(a.status))
    .sort((a, b) => (a.status === "approved" ? 1 : 0) - (b.status === "approved" ? 1 : 0) || b.version - a.version);
  const saved = testing[0]?.reasoning_context?.scope_ids;
  if (!Array.isArray(saved)) return [];
  const offered = new Set(candidates);
  return (saved as unknown[]).filter((x): x is string => typeof x === "string" && offered.has(x));
}

export interface StoriesAfterTesting { stories: { id: string; version: number }; testing: { id: string; version: number }; uncited: string[] }

/**
 * Approved User Stories newer than the approved Testing, with stories no test case cites.
 * When Testing declared a scope, only stories that satisfy an in-scope requirement count
 * (stories outside the round were never expected to be tested in it).
 */
export function storiesNewerThanTesting(artifacts: A[]): StoriesAfterTesting | null {
  const latest = (t: string) => artifacts.filter(a => a.type === t && a.status === "approved").sort((a, b) => b.version - a.version)[0];
  const stories = latest("user_stories"), testing = latest("test_case");
  if (!stories || !testing || !stories.created_at || !testing.created_at) return null;
  if (new Date(stories.created_at) <= new Date(testing.created_at)) return null;
  const cited = new Set(parseTestCaseCoverage(testing.content).flatMap(t => t.covers));
  const scope = Array.isArray(testing.reasoning_context?.scope_ids) ? new Set(testing.reasoning_context!.scope_ids as string[]) : null;
  const satisfiesBy = new Map<string, string[]>();
  let current: string | null = null;
  for (const line of stories.content.replace(/\r\n?/g, "\n").split("\n")) {
    const h = line.match(/^\s*\*\*(US-\d+)\b/); if (h) { current = h[1]; satisfiesBy.set(current, satisfiesBy.get(current) ?? []); }
    if (current) for (const m of line.matchAll(/Satisfies:\s*([^)\n]+)/gi)) satisfiesBy.set(current, [...(satisfiesBy.get(current) ?? []), ...requirementIds(m[1])]);
  }
  const uncited = [...satisfiesBy.keys()].filter(id => !cited.has(id) && (!scope || (satisfiesBy.get(id) ?? []).some(r => scope.has(r)))).sort(byNumber);
  return uncited.length ? { stories: { id: stories.id, version: stories.version }, testing: { id: testing.id, version: testing.version }, uncited } : null;
}

/**
 * What the current Testing version recorded when it was saved. Older versions (and
 * follow-ups saved before Release 4) may have no recorded scope and/or no source
 * connection; the app says so instead of assuming either.
 */
export function testingRecordState(artifacts: (A & { source_artifact_ids?: string[] | null })[]): { version: number; status: string; missingScope: boolean; missingSources: boolean } | null {
  const current = artifacts.filter(a => a.type === "test_case" && ["draft", "in_review", "approved"].includes(a.status))
    .sort((a, b) => (a.status === "approved" ? 1 : 0) - (b.status === "approved" ? 1 : 0) || b.version - a.version)[0];
  if (!current) return null;
  const scope = current.reasoning_context?.scope_ids;
  const missingScope = !Array.isArray(scope) || scope.length === 0;
  const missingSources = !(current.source_artifact_ids ?? []).length;
  return missingScope || missingSources ? { version: current.version, status: current.status, missingScope, missingSources } : null;
}
