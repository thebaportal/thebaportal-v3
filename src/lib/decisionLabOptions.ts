// Options the user stated EXPLICITLY in their Decision Lab situation (QA-02).
//
// Compare Options used to leave "how many options are there?" entirely to the model,
// over a prompt that also contained project documents, and it answered "one option"
// for ordinary "Option A …, and Option B …" prose. When the situation itself labels
// or lists two or more options, they are extracted here and handed to the model as a
// fixed list, and the validation gate is skipped. Anything less explicit ("X or Y"
// phrasing) is still judged by the model, from the situation only.
// Pure, so it is unit-tested directly.

const clean = (s: string) => s.replace(/\s+/g, " ").replace(/^[\s:,;–—-]+|[\s,;.]+$/g, "").trim();

/** "Option A: …", "Option B – …", "Option 1, …", "(A) …" style labels in running text or lines. */
function labelledOptions(text: string): string[] {
  const re = /\b(?:option|alternative|choice)\s+(?:[A-Z]|\d{1,2})\b\s*[:,.)–—-]?\s*/gi;
  const marks = [...text.matchAll(re)];
  if (marks.length < 2) return [];
  const out: string[] = [];
  for (let i = 0; i < marks.length; i++) {
    const start = marks[i].index! + marks[i][0].length;
    const end = i + 1 < marks.length ? marks[i + 1].index! : text.length;
    let body = text.slice(start, end);
    // the last option ends at its sentence; earlier ones end where the next label begins
    if (i === marks.length - 1) body = body.split(/(?<=[.!?])\s+|\n/)[0];
    body = body.replace(/,?\s*(?:and|or|versus|vs\.?)\s*$/i, "");
    const o = clean(body);
    if (o.length >= 3) out.push(o);
  }
  return out;
}

/** Two or more list items: "1. …", "2) …", "- …", "• …", "a) …". */
function listedOptions(text: string): string[] {
  const items = text.split(/\r?\n/).map(l => l.match(/^\s*(?:\d{1,2}[.)]|[a-hA-H][.)]|[-*•])\s+(.+)$/)?.[1]).filter((x): x is string => !!x).map(clean).filter(x => x.length >= 3);
  return items.length >= 2 ? items : [];
}

/** The explicitly stated options (deduplicated, at most 6), or [] when fewer than two are explicit. */
export function extractStatedOptions(situation: string): string[] {
  const found = labelledOptions(situation);
  const list = found.length >= 2 ? found : listedOptions(situation);
  const seen = new Set<string>(); const out: string[] = [];
  for (const o of list) { const k = o.toLowerCase(); if (!seen.has(k)) { seen.add(k); out.push(o.length > 240 ? o.slice(0, 237) + "…" : o); } }
  return out.length >= 2 ? out.slice(0, 6) : [];
}
