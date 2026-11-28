// BA Intelligence: merge near-identical findings produced by ONE analysis (Release 5, QA-16).
//
// Same category + (identical after normalisation, or ≥ 85% word overlap) → one finding.
// The first is kept; if it has no verbatim evidence and a merged duplicate does, that
// evidence is kept. Contradictions are never merged: a contradiction pair is two
// linked findings that can read alike by design. Indices used for contradiction links
// are remapped. Findings from earlier analyses are never touched.

export interface RawFinding { category: string; text: string; evidence: string | null; related_finding_index: number | null }

const words = (t: string) => t.toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter(w => w.length > 2);
export function nearIdentical(a: string, b: string): boolean {
  const A = new Set(words(a)), B = new Set(words(b));
  if (!A.size || !B.size) return a.trim().toLowerCase() === b.trim().toLowerCase();
  let inter = 0; for (const w of A) if (B.has(w)) inter++;
  return inter / (A.size + B.size - inter) >= 0.85;
}

export function mergeNearDuplicates<F extends RawFinding>(findings: F[]): F[] {
  const kept: F[] = []; const map = new Map<number, number>();
  findings.forEach((f, i) => {
    const j = f.category === "contradiction" ? -1 : kept.findIndex(k => k.category === f.category && nearIdentical(k.text, f.text));
    if (j < 0) { map.set(i, kept.length); kept.push({ ...f }); return; }
    map.set(i, j);
    if (!kept[j].evidence && f.evidence) kept[j] = { ...kept[j], evidence: f.evidence };
  });
  return kept.map(f => ({ ...f, related_finding_index: f.related_finding_index === null ? null : map.get(f.related_finding_index) ?? null }));
}
