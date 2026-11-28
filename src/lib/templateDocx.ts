// Template Studio — the eight templates as genuine, editable Word (.docx) documents (QA-17).
//
// Each file is a formatted outline: a title block, document control, version history,
// a review and approval table, contents, and one numbered heading per section with a
// prompt to complete it. Descriptions on the cards say exactly that — no page counts,
// no claims about content the file does not contain. Template-specific content (example
// tables, guidance per section) is a future enhancement.
//
// Pure apart from the `docx` library, so it builds in the browser and under node --test.

import {
  Document, Packer, Paragraph, TextRun, HeadingLevel, Table, TableRow, TableCell, WidthType,
  AlignmentType, BorderStyle, ShadingType, Header, Footer, PageNumber, TabStopType,
} from "docx";

import type { StudioTemplate } from "./templateCatalog.ts";
export { TEMPLATES, templateFilename, type StudioTemplate } from "./templateCatalog.ts";

const INK = "1A1A2E", MUTED = "6B6B7B", RULE = "D6CCAF", HEAD_FILL = "EEF0F6", NAVY = "34407D";
const cellBorder = { style: BorderStyle.SINGLE, size: 4, color: "C9CCD8" };
const borders = { top: cellBorder, bottom: cellBorder, left: cellBorder, right: cellBorder };

function cell(text: string, opts: { bold?: boolean; fill?: string; width: number; muted?: boolean }) {
  return new TableCell({
    width: { size: opts.width, type: WidthType.DXA }, borders,
    shading: opts.fill ? { type: ShadingType.CLEAR, color: "auto", fill: opts.fill } : undefined,
    margins: { top: 80, bottom: 80, left: 120, right: 120 },
    children: [new Paragraph({ children: [new TextRun({ text, bold: opts.bold, size: 20, color: opts.muted ? MUTED : INK })] })],
  });
}

/** A table with a shaded header row and `blankRows` empty rows (or given rows). Widths in twips, summing to 9360. */
function grid(headers: string[], widths: number[], rows: string[][]) {
  return new Table({
    width: { size: 9360, type: WidthType.DXA }, columnWidths: widths,
    rows: [
      new TableRow({ tableHeader: true, children: headers.map((h, i) => cell(h, { bold: true, fill: HEAD_FILL, width: widths[i] })) }),
      ...rows.map(r => new TableRow({ children: r.map((v, i) => cell(v, { width: widths[i], muted: /^\[/.test(v) })) })),
    ],
  });
}

const h1 = (text: string) => new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun({ text })], spacing: { before: 360, after: 120 } });
const label = (text: string, pageBreakBefore = false) => new Paragraph({ pageBreakBefore, children: [new TextRun({ text, bold: true, size: 22, color: NAVY })], spacing: { before: 240, after: 100 } });
const prompt = (text: string) => new Paragraph({ children: [new TextRun({ text, italics: true, size: 22, color: MUTED })], spacing: { after: 160 } });

export function buildTemplateDocument(t: StudioTemplate, now = new Date()): Document {
  const date = now.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  const children: (Paragraph | Table)[] = [
    new Paragraph({ children: [new TextRun({ text: t.label, bold: true, size: 48, color: NAVY })], spacing: { after: 80 } }),
    new Paragraph({ children: [new TextRun({ text: "[Project Name]", size: 28, color: MUTED })], spacing: { after: 60 } }),
    new Paragraph({ children: [new TextRun({ text: t.standard, size: 20, color: MUTED })], spacing: { after: 280 },
      border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: RULE, space: 8 } } }),

    label("Document control"),
    grid(["Field", "Detail"], [2800, 6560], [
      ["Project", "[Project Name]"], ["Organisation", "[Organisation Name]"], ["Document", t.label],
      ["Version", "1.0"], ["Status", "Draft"], ["Date", date], ["Prepared by", "[Your Name]"],
    ]),
    label("Version history"),
    grid(["Version", "Date", "Author", "Changes"], [1200, 1900, 2200, 4060], [["1.0", date, "[Author]", "Initial draft"], ["", "", "", ""], ["", "", "", ""]]),
    label("Review and approval"),
    grid(["Name", "Role", "Signature", "Date"], [2600, 2600, 2400, 1760], [["[Name]", "[Role]", "", ""], ["[Name]", "[Role]", "", ""], ["[Name]", "[Role]", "", ""]]),

    label("Contents", true),
    ...t.sections.map((s, i) => new Paragraph({ children: [new TextRun({ text: `${i + 1}.  ${s}`, size: 22 })], spacing: { after: 40 }, indent: { left: 240 } })),
    ...t.sections.flatMap((s, i) => [
      h1(`${i + 1}. ${s}`),
      prompt(`[Complete this section: describe the ${s.toLowerCase()} for your project.]`),
    ]),
  ];

  return new Document({
    creator: "TheBAPortal Template Studio",
    title: t.label,
    description: `${t.label} template`,
    styles: {
      default: { document: { run: { font: "Calibri", size: 22, color: INK }, paragraph: { spacing: { line: 276 } } } },
      paragraphStyles: [{ id: "Heading1", name: "Heading 1", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { font: "Calibri", size: 30, bold: true, color: NAVY }, paragraph: { spacing: { before: 360, after: 120 }, keepNext: true } }],
    },
    sections: [{
      properties: { page: { size: { width: 12240, height: 15840 }, margin: { top: 1440, bottom: 1440, left: 1440, right: 1440 } } },
      headers: { default: new Header({ children: [new Paragraph({
        children: [new TextRun({ text: t.label, size: 16, color: MUTED }), new TextRun({ text: "\t[Project Name]", size: 16, color: MUTED })],
        tabStops: [{ type: TabStopType.RIGHT, position: 9360 }], border: { bottom: { style: BorderStyle.SINGLE, size: 2, color: RULE, space: 4 } } })] }) },
      footers: { default: new Footer({ children: [new Paragraph({
        children: [new TextRun({ text: "TheBAPortal Template Studio · thebaportal.com", size: 16, color: MUTED }),
          new TextRun({ children: ["\tPage ", PageNumber.CURRENT, " of ", PageNumber.TOTAL_PAGES], size: 16, color: MUTED })],
        tabStops: [{ type: TabStopType.RIGHT, position: 9360 }] })] }) },
      children,
    }],
  });
}

export async function templateBlob(t: StudioTemplate): Promise<Blob> {
  return Packer.toBlob(buildTemplateDocument(t));
}
export async function templateBuffer(t: StudioTemplate): Promise<Buffer> {
  return Packer.toBuffer(buildTemplateDocument(t));
}
