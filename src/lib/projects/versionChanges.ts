// Verified changes between two versions of a document (retest RT-02).
//
// A revision's chat note is written by the model and once claimed "all other
// requirements, IDs, assumptions and open questions are unchanged" while adding an
// open question. The app shows, beside that note, a list it computes itself by
// comparing the new version with the previous one:
//   - requirement items (CAP/BR/FR/NFR) by stable id — the comparison the impact check uses;
//   - stories, test cases and scenarios (US/TC/TS) as whole items: everything from the
//     line that defines the id to the next item or heading (acceptance criteria,
//     priority, steps…), reported added / removed / changed (EXP-2);
//   - every other section line by line, with list numbering ignored, so items that
//     were only renumbered are not reported as changes (REV-D2).
// Pure, unit-tested.

import { compareRequirementItems } from "./impact.ts";

// A line that DEFINES an item (starts with its id), not one that merely mentions an id.
const REQ_DEF = /^[|\-*•\d.)\s]*(?:\*\*)?\s*(?:CAP|BR|FR|NFR)-\d+\b/;
const ITEM_DEF = /^[ \t]*[|\-*•]?[ \t]*(?:\*\*)?[ \t]*((?:US|TC|TS)-\d+)(?![-\d])/;
const norm = (s: string) => s.replace(/\*\*/g, "").replace(/\s+/g, " ").trim();
const byNumber = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true });
const LIST_MARK = /^(\d+[.)]|[-*•])\s*/;

interface Parsed { items: Map<string, string>; sections: Map<string, string[]> }

function parse(doc: string): Parsed {
  const items = new Map<string, string>(); const sections = new Map<string, string[]>();
  let section = "(start)", item: string | null = null;
  for (const raw of doc.replace(/\r\n?/g, "\n").split("\n")) {
    const h = raw.match(/^#{1,6}\s+(.+)$/);
    if (h) { item = null; if (!/^#\s/.test(raw)) { section = norm(h[1]); if (!sections.has(section)) sections.set(section, []); } continue; }
    const t = norm(raw);
    const def = raw.match(ITEM_DEF)?.[1];
    if (def) { item = def; items.set(def, (items.get(def) ?? "") + t + "\n"); continue; }
    if (item) { if (t) items.set(item, items.get(item)! + t + "\n"); continue; }    // part of the current story / test case
    if (!t || /^-{3,}$/.test(t) || /^\|?[\s:|-]+\|?$/.test(t) || REQ_DEF.test(raw)) continue;   // requirement items are compared by id above
    if (!sections.has(section)) sections.set(section, []);
    sections.get(section)!.push(t);
  }
  return { items, sections };
}

export function describeChanges(previous: string, next: string): string[] {
  const out: string[] = [];
  const req = compareRequirementItems(previous, next);
  if (req) {
    if (req.changed.length) out.push(`Requirements changed: ${req.changed.join(", ")}`);
    if (req.added.length) out.push(`Requirements added: ${req.added.join(", ")}`);
    if (req.removed.length) out.push(`Requirements removed: ${req.removed.join(", ")}`);
  }
  const a = parse(previous), b = parse(next);
  const ids = [...new Set([...a.items.keys(), ...b.items.keys()])].sort(byNumber);
  const added = ids.filter(i => !a.items.has(i)), removed = ids.filter(i => !b.items.has(i));
  const changed = ids.filter(i => a.items.has(i) && b.items.has(i) && a.items.get(i) !== b.items.get(i));
  if (changed.length) out.push(`Changed: ${changed.join(", ")}`);
  if (added.length) out.push(`Added: ${added.join(", ")}`);
  if (removed.length) out.push(`Removed: ${removed.join(", ")}`);

  for (const name of [...new Set([...a.sections.keys(), ...b.sections.keys()])]) {
    if (name === "(start)") continue;
    const x = a.sections.get(name), y = b.sections.get(name);
    if (!x) { out.push(`Section added: ${name}`); continue; }
    if (!y) { out.push(`Section removed: ${name}`); continue; }
    const key = (l: string) => l.replace(LIST_MARK, "");                       // numbering is not content
    const kx = new Set(x.map(key)), ky = new Set(y.map(key));
    const plus = y.filter(l => !kx.has(key(l))), minus = x.filter(l => !ky.has(key(l)));
    if (!plus.length && !minus.length) continue;
    const isItem = (l: string) => LIST_MARK.test(l) || l.startsWith("|");
    if (plus.every(isItem) && minus.every(isItem)) {
      const nums = plus.map(l => l.match(/^(\d+)[.)]/)?.[1]).filter(Boolean);
      const parts = [plus.length ? `${plus.length} item${plus.length === 1 ? "" : "s"} ${minus.length ? "added or reworded" : "added"}${nums.length ? ` (${nums.map(n => `#${n}`).join(", ")})` : ""}` : "",
                     minus.length > plus.length ? `${minus.length - plus.length} item${minus.length - plus.length === 1 ? "" : "s"} removed` : ""].filter(Boolean);
      out.push(`${name}: ${parts.join(", ")}`);
    } else out.push(`${name}: text changed`);
  }
  return out.length ? out : ["No differences found"];
}
