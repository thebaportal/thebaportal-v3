// One title per document (retest finding: duplicate titles and section headings).
//
// The document view and every export print a title above the body, and AI deliverables
// begin with their own "# Title" line, so the title appeared twice ("Requirements"
// over "# Requirements"; in Testing "Test Cases" over "# Test Cases" over "## Test
// Cases"). The document's own leading H1 is now used as THE title and removed from the
// body; documents without one keep the artifact label. Stored content is not changed.

export function splitTitle(content: string, fallback: string): { title: string; body: string } {
  const lines = content.replace(/\r\n?/g, "\n").split("\n");
  const i = lines.findIndex(l => l.trim() !== "");
  const m = i >= 0 ? lines[i].match(/^#\s+(.+?)\s*#*\s*$/) : null;
  if (!m) return { title: fallback, body: content };
  const title = m[1].replace(/\*\*/g, "").trim();
  return { title: title || fallback, body: lines.slice(i + 1).join("\n").replace(/^\n+/, "") };
}
