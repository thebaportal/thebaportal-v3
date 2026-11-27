// Safe inline Markdown for AI-generated text that is inserted as HTML.
//
// Everything is HTML-escaped FIRST; only then are a few Markdown inline marks
// turned into a fixed set of tags (<strong>, <em>, <code>). No attribute, URL or
// raw tag from the model (or from text the user typed and the model echoed) can
// ever reach the DOM. Pure, so it is unit-tested directly.

export function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

/** Escaped text with **bold**, *italic* / _italic_ and `code` rendered. Safe for dangerouslySetInnerHTML. */
export function inlineHtml(text: string): string {
  return escapeHtml(text)
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/__(.+?)__/g, "<strong>$1</strong>")
    .replace(/(^|[^*\w])\*(?!\s)([^*\n]+?)\*(?!\w)/g, "$1<em>$2</em>")
    .replace(/(^|[^_\w])_(?!\s)([^_\n]+?)_(?!\w)/g, "$1<em>$2</em>");
}

/** Plain text for places that render text only (headings): Markdown marks removed, never HTML. */
export function stripInline(text: string): string {
  return text.replace(/\*\*(.+?)\*\*/g, "$1").replace(/__(.+?)__/g, "$1").replace(/`([^`]+)`/g, "$1")
    .replace(/(^|[^*\w])\*(?!\s)([^*\n]+?)\*(?!\w)/g, "$1$2");
}

export type MdBlock =
  | { t: "h1" | "h2" | "h3" | "h4"; text: string }
  | { t: "bold-line"; text: string }
  | { t: "bullet"; html: string; depth: number }
  | { t: "numbered"; html: string; num: string; depth: number }
  | { t: "quote"; html: string }
  | { t: "table"; headers: string[]; rows: string[][] }   // cells already safe HTML
  | { t: "rule" } | { t: "gap" }
  | { t: "para"; html: string };

/** Parse Markdown into blocks whose HTML fields are always escaped. */
export function parseMarkdown(text: string): MdBlock[] {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const out: MdBlock[] = [];
  let i = 0;
  while (i < lines.length) {
    const raw = lines[i];
    const indent = raw.match(/^\s*/)![0].replace(/\t/g, "  ").length;
    const line = raw.trim();
    const depth = Math.min(3, Math.floor(indent / 2));
    let m: RegExpMatchArray | null;
    if ((m = line.match(/^(#{1,6})\s+(.*)$/))) {
      const level = Math.min(4, m[1].length) as 1 | 2 | 3 | 4;
      out.push({ t: (`h${level}`) as "h1" | "h2" | "h3" | "h4", text: stripInline(m[2]) });
    } else if (line.startsWith("|")) {
      const rowsRaw: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) {
        const r = lines[i].trim();
        if (!/^\|?[\s:|-]+\|?$/.test(r)) rowsRaw.push(r);
        i++;
      }
      const cells = (r: string) => r.replace(/^\|/, "").replace(/\|$/, "").split("|").map(c => inlineHtml(c.trim()));
      if (rowsRaw.length) out.push({ t: "table", headers: cells(rowsRaw[0]), rows: rowsRaw.slice(1).map(cells) });
      continue;
    } else if (/^(-{3,}|\*{3,}|_{3,})$/.test(line)) {
      out.push({ t: "rule" });
    } else if (line === "") {
      out.push({ t: "gap" });
    } else if (/^\*\*[^*]+\*\*:?$/.test(line)) {
      out.push({ t: "bold-line", text: stripInline(line) });
    } else if ((m = line.match(/^[-*•]\s+(.*)$/))) {
      out.push({ t: "bullet", html: inlineHtml(m[1]), depth });
    } else if ((m = line.match(/^(\d+)[.)]\s+(.*)$/))) {
      out.push({ t: "numbered", num: m[1], html: inlineHtml(m[2]), depth });
    } else if ((m = line.match(/^>\s?(.*)$/))) {
      out.push({ t: "quote", html: inlineHtml(m[1]) });
    } else {
      out.push({ t: "para", html: inlineHtml(line) });
    }
    i++;
  }
  return out;
}
