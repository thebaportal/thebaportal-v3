// Possible impacts inside the work areas and the RTM (retest QA-19 / QA-20).
//
// Project Home already raised "N items may be affected" when a newer source version
// was approved, but inside Testing and User Stories the context silently moved to the
// new version and the RTM kept counting coverage written against the old wording.
// These helpers read the SAME computeImpacts() result (recorded sources only, reviewed
// impacts excluded) so every surface agrees. Nothing is changed automatically.

import type { ImpactSummary, ImpactItem } from "./impact.ts";

export interface AreaImpact {
  item: ImpactItem;
  /** One line per source transition, e.g. "Requirements v1 → v2 (changed: FR-011; added: FR-014)". */
  lines: string[];
  /** Requirement ids changed or removed in the newer source version, with the transition label. */
  changedRequirements: Map<string, string>;
}

const list = (label: string, ids: string[]) => (ids.length ? `${label}: ${ids.join(", ")}` : "");

export function areaImpact(impacts: ImpactSummary | null | undefined, type: string): AreaImpact | null {
  const item = impacts?.items.find(i => i.type === type && !i.lineageId);
  if (!item) return null;
  const seen = new Set<string>(); const lines: string[] = []; const changedRequirements = new Map<string, string>();
  for (const c of item.changes) {
    const key = `${c.source.label}|${c.used.version}|${c.current.version}`;
    const transition = `${c.source.label} v${c.used.version} → v${c.current.version}`;
    if (c.requirementItems) for (const id of [...c.requirementItems.changed, ...c.requirementItems.removed]) changedRequirements.set(id, transition);
    if (seen.has(key)) continue; seen.add(key);
    const detail = c.requirementItems
      ? [list("changed", c.requirementItems.changed), list("added", c.requirementItems.added), list("removed", c.requirementItems.removed)].filter(Boolean).join("; ")
      : "";
    lines.push(detail ? `${transition} (${detail})` : transition);
  }
  return { item, lines, changedRequirements };
}

/** The current work's own label: "Testing v1", or "Testing v1 and its draft v2". */
export function affectedLabel(item: ImpactItem): string {
  const parts = [item.approved ? `v${item.approved.version}` : null, item.draft ? `${item.approved ? "draft " : ""}v${item.draft.version}` : null].filter(Boolean);
  return `${item.label} ${parts.join(" and ")}`;
}
