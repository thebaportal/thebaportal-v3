// Verified changes between two versions of a document (retest RT-02).
//
// A revision's chat note is written by the model and once claimed "all other
// requirements, IDs, assumptions and open questions are unchanged" while adding an
// open question. The app now shows, beside that note, a list it computes itself by
// comparing the new version with the previous one: requirement items by stable id
// (same comparison the impact check uses), other ids (US-, TC-, TS-) by presence, and
// every section by its list items and text. Pure, unit-tested.

import { compareRequirementItems } from "./impact.ts";

const OTHER_ID = /\b(?:US|TC|TS)-\d+\b/g;
// a line that DEFINES an item (starts with its id), not one that merely mentions an id
const ITEM_DEF = /^[|\-*•\d.)\s]*(?:CAP|BR|FR|NFR|US|TC|TS)-\d+\b/;
const norm = (s: string) => s.replace(/\*\*/g, "").replace(/\s+/g, " ").trim();
const byNumber = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true });

function sections(doc: string): Map<string, string[]> {
  const out = new Map<string, string[]>(); let cur = "(start)";
  for (const raw of doc.replace(/\r\n?/g, "\n").split("\n")) {
    const h = raw.match(/^#{2,3}\s+(.+)$/);
    if (h) { cur = norm(h[1]); if (!out.has(cur)) out.set(cur, []); continue; }
    if (/^#\s/.test(raw)) continue;
    const t = norm(raw);
    if (!t || /^-{3,}$/.test(t) || /^\|?[\s:|-]+\|?$/.test(t)) continue;
    if (!out.has(cur)) out.set(cur, []);
    out.get(cur)!.push(t);
  }
  return out;
}
const isItem = (l: string) => /^(\d+[.)]|[-*•]|\|)\s?/.test(l);
const itemNo = (l: string) => l.match(/^(\d+)[.)]/)?.[1];

export function describeChanges(previous: string, next: string): string[] {
  const out: string[] = [];
  const req = compareRequirementItems(previous, next);
  if (req) {
    if (req.changed.length) out.push(`Requirements changed: ${req.changed.join(", ")}`);
    if (req.added.length) out.push(`Requirements added: ${req.added.join(", ")}`);
    if (req.removed.length) out.push(`Requirements removed: ${req.removed.join(", ")}`);
  }
  const ids = (d: string) => new Set([...d.matchAll(OTHER_ID)].map(m => m[0]));
  const a = ids(previous), b = ids(next);
  const added = [...b].filter(x => !a.has(x)).sort(byNumber), removed = [...a].filter(x => !b.has(x)).sort(byNumber);
  if (added.length) out.push(`Added: ${added.join(", ")}`);
  if (removed.length) out.push(`Removed: ${removed.join(", ")}`);

  const before = sections(previous), after = sections(next);
  for (const name of [...new Set([...before.keys(), ...after.keys()])]) {
    if (name === "(start)") continue;
    const x = before.get(name), y = after.get(name);
    if (!x) { out.push(`Section added: ${name}`); continue; }
    if (!y) { out.push(`Section removed: ${name}`); continue; }
    // item definitions are reported by id above, not again here
    const px = x.filter(l => !ITEM_DEF.test(l)), py = y.filter(l => !ITEM_DEF.test(l));
    const sx = new Set(px), sy = new Set(py);
    const plus = py.filter(l => !sx.has(l)), minus = px.filter(l => !sy.has(l));
    if (!plus.length && !minus.length) continue;
    const items = plus.filter(isItem).length + minus.filter(isItem).length;
    if (items && plus.every(isItem) && minus.every(isItem)) {
      const nums = plus.map(itemNo).filter(Boolean);
      const parts = [plus.length ? `${plus.length} item${plus.length === 1 ? "" : "s"} added or reworded${nums.length ? ` (${nums.map(n => `#${n}`).join(", ")})` : ""}` : "",
                     minus.length > plus.length ? `${minus.length - plus.length} removed` : ""].filter(Boolean);
      out.push(`${name}: ${parts.join(", ")}`);
    } else out.push(`${name}: text changed`);
  }
  return out.length ? out : ["No differences found"];
}
