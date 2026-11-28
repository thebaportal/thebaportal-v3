// ── Project attention ────────────────────────────────────────────────────────
// Single source of truth for "what needs a BA's attention" on a project.
// Project Home's Attention zone and any future contextual workstream alerts
// must both render from this, never compute their own version.
//
// Locked product rule (2026-09-18): Attention only evaluates a relationship
// the project has actually established as expected. It never infers a
// requirement merely because an upstream artifact exists, and it never
// treats an empty/unstarted work area as a problem — that is "missing
// context," handled locally inside the work area, not here.
//
// The rule set is deliberately narrow and fully deterministic from data that
// exists today. Possible impacts come from src/lib/projects/impact.ts (recorded
// source versions only) and surface here as one item that opens their review.
// Coverage-gap detection ("this requirement has no test
// case") only evaluates ids the BA explicitly declared in scope for a given
// Testing artifact (reasoning_context.scope_ids) — never every approved
// Requirement that merely exists in the project. That is the scope-aware
// principle this file exists to enforce, not a placeholder for a future rule.

import { extractItemIds, parseTestCaseCoverage } from "../rtm.ts";
import type { ImpactSummary } from "./impact.ts";
import { storiesNewerThanTesting } from "./testingIntegrity.ts";

export type AttentionCategory = "coverage_gap" | "possible_impact" | "unresolved_issue";
export type AttentionSeverity = "material" | "noncritical";

export interface AttentionItem {
  id: string;
  category: AttentionCategory;
  categoryLabel: string;
  text: string;
  severity: AttentionSeverity;
  actionLabel: string;
}

interface AttentionArtifact {
  id: string;
  type: string;
  status: string;
  version?: number;
  created_at?: string;
  content?: string;
  reasoning_context?: { scope_ids?: string[] } | null;
}

interface AttentionFinding {
  id: string;
  review_status: string;
}

export function computeAttention(
  artifacts: AttentionArtifact[],
  findings: AttentionFinding[],
  impacts?: ImpactSummary
): AttentionItem[] {
  const items: AttentionItem[] = [];

  // Possible impacts — current work whose recorded source version has since been
  // superseded by a newly Approved version. Counted per affected work lineage
  // (an Approved version and its Draft are one item); reviewed in the impact panel.
  const affected = impacts?.items.length ?? 0;
  if (affected > 0) {
    items.push({
      id: "possible-impacts",
      category: "possible_impact",
      categoryLabel: "Possible impacts",
      text: `${affected} project item${affected === 1 ? " may be" : "s may be"} affected`,
      severity: "material",
      actionLabel: "Review impacts",
    });
  }

  // Unresolved issues — BA Intelligence findings still sitting as "proposed",
  // neither accepted into the project nor rejected.
  const proposed = findings.filter(f => f.review_status === "proposed");
  if (proposed.length > 0) {
    items.push({
      id: "unresolved-findings",
      category: "unresolved_issue",
      categoryLabel: "Unresolved issues",
      text: `${proposed.length} finding${proposed.length === 1 ? "" : "s"} from BA Intelligence ${proposed.length === 1 ? "hasn't" : "haven't"} been reviewed yet.`,
      severity: "noncritical",
      actionLabel: "Review findings",
    });
  }

  // Coverage gaps — only ever evaluated against a BA-declared scope on an
  // approved Testing artifact, never against every approved Requirement in
  // the project. An id the BA never brought into scope for this round is not
  // a gap, it simply was not expected here.
  const scopedTestCases = artifacts.filter(
    a => a.type === "test_case" && a.status === "approved" && (a.reasoning_context?.scope_ids?.length ?? 0) > 0
  );
  for (const tc of scopedTestCases) {
    const scopeIds = tc.reasoning_context!.scope_ids!;
    const covered = new Set(parseTestCaseCoverage(tc.content ?? "").flatMap(row => row.covers));
    const gaps = scopeIds.filter(id => !covered.has(id));
    if (gaps.length > 0) {
      items.push({
        id: `coverage-gap-${tc.id}`,
        category: "coverage_gap",
        categoryLabel: "Coverage gaps",
        text: `${gaps.length} item${gaps.length === 1 ? "" : "s"} in this testing round's declared scope ${gaps.length === 1 ? "has" : "have"} no linked test case: ${gaps.join(", ")}.`,
        severity: "material",
        actionLabel: "Review coverage",
      });
    }
  }

  // User Stories approved after the approved Testing, with stories no test case names
  // (QA-06). Their requirements may be tested (indirect coverage); this says the stories
  // themselves are not, without counting indirect coverage as covered.
  const newer = storiesNewerThanTesting(artifacts.map(a => ({ ...a, version: a.version ?? 0, content: a.content ?? "" })));
  if (newer) {
    const n = newer.uncited.length;
    items.push({
      id: `stories-after-testing-${newer.testing.id}`,
      category: "coverage_gap",
      categoryLabel: "Coverage gaps",
      text: `User Stories v${newer.stories.version} is newer than the approved Testing v${newer.testing.version}: ${n} ${n === 1 ? "story has" : "stories have"} no test case that names ${n === 1 ? "it" : "them"} (${newer.uncited.length > 8 ? newer.uncited.slice(0, 8).join(", ") + ", …" : newer.uncited.join(", ")}).`,
      severity: "material",
      actionLabel: "Review traceability",
    });
  }

  return items;
}

// Re-exported so callers that only need id extraction (e.g. the scope
// checklist in the import flow) don't need to import from rtm.ts directly
// for what is conceptually attention/scope machinery.
export { extractItemIds };
