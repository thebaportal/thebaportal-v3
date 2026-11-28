// Requirements Traceability Matrix — the single source of truth for coverage
// logic, shared by the in-app RTM panel (ProjectWorkspaceClient.tsx) and the
// Testing XLSX export. Do not fork this logic — both callers must agree on
// what "covered" means.
//
// Computed entirely from existing artifact content — no new table, no new
// route. Only approved requirements, user stories, and test case artifacts
// are considered, consistent with "approved is the current truth" everywhere
// else in this system.

export const ITEM_ID_PATTERN = /\b(CAP|BR|FR|NFR|US)-\d+\b/g;

export interface RTMArtifact { type: string; status: string; content: string; }
export interface RTMRow { id: string; coveredBy: string[]; }

export function extractItemIds(content: string): string[] {
  return [...new Set([...content.matchAll(ITEM_ID_PATTERN)].map(m => m[0]))];
}

export function parseTestCaseCoverage(content: string): { tcId: string; covers: string[] }[] {
  const blocks = content.split(/(?=\*\*TC-\d+)/);
  const results: { tcId: string; covers: string[] }[] = [];
  for (const block of blocks) {
    const tcMatch = block.match(/\bTC-\d+\b/);
    if (!tcMatch) continue;
    const coversLine = block.match(/Covers:\s*([^\n]+)/i);
    const covers = coversLine ? [...new Set([...coversLine[1].matchAll(ITEM_ID_PATTERN)].map(m => m[0]))] : [];
    results.push({ tcId: tcMatch[0], covers });
  }
  return results;
}

// ── Release 4: requirements and stories as separate sections ─────────────────
// "Covered" means DIRECT coverage only: an approved test case's Covers line names
// the item. A story whose satisfied requirement is tested is shown as INDIRECT —
// a separate, neutral fact that is never counted as covered. Requirement rows come
// only from the approved Requirements (a story citing a removed requirement adds no
// phantom requirement row).

const REQ_ID = /\b(?:CAP|BR|FR|NFR)-\d+\b/g;
const STORY_ID = /\bUS-\d+\b/g;
const byNumber = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true });

export interface RTMStoryRow { id: string; coveredBy: string[]; satisfies: string[]; indirect: { via: string; tests: string[] }[]; }
export interface RTMView {
  requirements: RTMRow[];
  stories: RTMStoryRow[];
  counts: { requirements: number; requirementsCovered: number; stories: number; storiesDirect: number; storiesIndirectOnly: number };
}

/** Story id → requirement ids it explicitly satisfies ("(Satisfies: FR-003, BR-001)"). */
export function storySatisfies(storiesContent: string): Map<string, string[]> {
  const map = new Map<string, string[]>();
  let current: string | null = null;
  for (const line of storiesContent.replace(/\r\n?/g, "\n").split("\n")) {
    const head = line.match(/^\s*\*\*(US-\d+)\b/);
    if (head) { current = head[1]; if (!map.has(current)) map.set(current, []); }
    else if (/^#{1,6}\s/.test(line)) current = null;
    if (!current) continue;
    for (const m of line.matchAll(/Satisfies:\s*([^)\n]+)/gi)) {
      const ids = [...m[1].matchAll(REQ_ID)].map(x => x[0]);
      map.set(current, [...new Set([...(map.get(current) ?? []), ...ids])]);
    }
  }
  return map;
}

export function buildRTMView(artifacts: RTMArtifact[]): RTMView {
  const approved = (type: string) => artifacts.filter(a => a.type === type && a.status === "approved");
  const reqIds = [...new Set(approved("requirements").flatMap(a => [...a.content.matchAll(REQ_ID)].map(m => m[0])))].sort(byNumber);
  const storiesContent = approved("user_stories").map(a => a.content).join("\n");
  const storyIds = [...new Set([...storiesContent.matchAll(STORY_ID)].map(m => m[0]))].sort(byNumber);
  const satisfies = storySatisfies(storiesContent);

  const coverage = new Map<string, string[]>();
  for (const tc of approved("test_case").flatMap(a => parseTestCaseCoverage(a.content))) {
    for (const id of tc.covers) coverage.set(id, [...(coverage.get(id) ?? []), tc.tcId]);
  }
  const requirements = reqIds.map(id => ({ id, coveredBy: coverage.get(id) ?? [] }));
  const reqSet = new Set(reqIds);
  const stories = storyIds.map(id => {
    const sat = (satisfies.get(id) ?? []).filter(r => reqSet.has(r));
    return {
      id, coveredBy: coverage.get(id) ?? [], satisfies: sat,
      indirect: sat.filter(r => (coverage.get(r) ?? []).length).map(r => ({ via: r, tests: coverage.get(r)! })),
    };
  });
  return {
    requirements, stories,
    counts: {
      requirements: requirements.length,
      requirementsCovered: requirements.filter(r => r.coveredBy.length).length,
      stories: stories.length,
      storiesDirect: stories.filter(s => s.coveredBy.length).length,
      storiesIndirectOnly: stories.filter(s => !s.coveredBy.length && s.indirect.length).length,
    },
  };
}

/** Earlier single-list view; kept for callers that still need one flat list. */
export function buildRTM(artifacts: RTMArtifact[]): RTMRow[] {
  const approved = (type: string) => artifacts.filter(a => a.type === type && a.status === "approved");
  const requirementIds = approved("requirements").flatMap(a => extractItemIds(a.content));
  const storyIds = approved("user_stories").flatMap(a => extractItemIds(a.content));
  const allIds = [...new Set([...requirementIds, ...storyIds])];

  const coverage = new Map<string, string[]>();
  for (const tc of approved("test_case").flatMap(a => parseTestCaseCoverage(a.content))) {
    for (const id of tc.covers) {
      if (!coverage.has(id)) coverage.set(id, []);
      coverage.get(id)!.push(tc.tcId);
    }
  }

  return allIds
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
    .map(id => ({ id, coveredBy: coverage.get(id) ?? [] }));
}
