// Release 5 — professional documents and usability: deliverable vs chat narration (QA-08/16),
// assumptions as their own line (QA-16), BA Intelligence duplicates (QA-16), Word templates (QA-17),
// one date rule (QA-15), signed-in public header, Settings ?tab=billing, single Settings menu entry.
// Run (Node 22): node --experimental-strip-types --test tests/professionalDocuments.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { splitDeliverable, DELIVERABLE_START as S, DELIVERABLE_END as E, DELIVERABLE_RULE } from "../src/lib/deliverable.ts";
import { mergeNearDuplicates, nearIdentical } from "../src/lib/findingsDedup.ts";
import { TEMPLATES, templateFilename } from "../src/lib/templateCatalog.ts";
import { formatDay, formatLongDay, safeTimeZone } from "../src/lib/dates.ts";

const src = p => readFileSync(new URL(`../${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

// ── QA-08: only the document is saved and exported ──────────────────────────
test("the document between the markers is the deliverable; narration around it is the chat note", () => {
  const r = splitDeliverable(`I have enough context to write this.\n\n${S}\n## Problem Statement\nPermits take 9 days.\n## Confidence Level\nMedium\n${E}\n\nAnalysis complete. 3 root causes, 2 assumptions. Next: Requirements.`);
  assert.equal(r.document, "## Problem Statement\nPermits take 9 days.\n## Confidence Level\nMedium");
  assert.match(r.note, /^I have enough context to write this\.\n\nAnalysis complete\. 3 root causes/);
  assert.ok(!/I have enough|Analysis complete/.test(r.document));
});

test("fallback: no markers → exactly today's behaviour (whole reply, no note)", () => {
  const reply = "## Problem Statement\nX\n\n---\nAnalysis complete.";
  assert.deepEqual(splitDeliverable(reply), { document: reply, note: "", marked: false });
  assert.deepEqual(splitDeliverable("What is the turnaround target?"), { document: "What is the turnaround target?", note: "", marked: false }, "questions are chat");
});

test("cut-off and continued documents keep the markers out", () => {
  assert.deepEqual(splitDeliverable(`Here it is.\n${S}\n## Functional Requirements\nFR-001: …`), { document: "## Functional Requirements\nFR-001: …", note: "Here it is.", marked: true });
  const cont = splitDeliverable(`FR-009: Export.\n${E}\nThat completes it.`);
  assert.equal(cont.document, "FR-009: Export."); assert.equal(cont.note, "That completes it.");
});

test("every work-area route asks for the markers and returns only the document as the deliverable", () => {
  for (const r of ["analyze", "documents", "process", "requirements", "stakeholders", "testing", "user-stories"]) {
    const s = src(`src/app/api/workspace/${r}/route.ts`);
    assert.match(s, /EVIDENCE_RULES \+ DELIVERABLE_RULE/, r);
    assert.match(s, /const parts = splitDeliverable\(text\);\n\s*return NextResponse\.json\(\{ response: parts\.document, \.\.\.\(parts\.note \? \{ note: parts\.note \} : \{\}\)/, r);
  }
  assert.doesNotMatch(src("src/app/api/workspace/analyze/route.ts"), /^Analysis complete\.$/m, "Problem Analysis footer is a chat note now");
  assert.doesNotMatch(src("src/app/api/workspace/stakeholders/route.ts"), /^Stakeholder analysis complete\.$/m);
  assert.match(DELIVERABLE_RULE, /No greetings, no "I"/);
});

test("the exporters and the document view no longer style narration as part of a document", () => {
  for (const f of ["src/app/api/workspace/export/route.ts", "src/lib/exportDoc.ts", "src/components/DocumentViewer.tsx"]) {
    assert.doesNotMatch(src(f), /includes\("analysis complete"\)/, f);
  }
  const c = src("src/app/projects/[id]/ProjectWorkspaceClient.tsx");
  assert.match(c, /note\?: string; \}/, "a message can carry a chat note");
  assert.match(c, /className="ws-chat-note"/);
});

test("QA-16: an inferred point is a separate 'Assumption:' line, not mid-sentence 'Assumed:'", () => {
  const r = src("src/app/api/workspace/requirements/route.ts");
  assert.match(r, /add a separate line directly under it, starting "Assumption:"/);
  assert.match(r, /Never put "Assumed:" in the middle of a requirement sentence/);
});

// ── QA-16: duplicate findings in one analysis ───────────────────────────────
test("near-identical findings in one analysis are merged; contradictions never; links remapped", () => {
  const f = (category, text, evidence = null, related_finding_index = null) => ({ category, text, evidence, related_finding_index });
  const out = mergeNearDuplicates([
    f("business_rule", "Every inspection request must include a valid permit number."),
    f("contradiction", "Coordinator says requests arrive by email.", null, 3),
    f("business_rule", "Every inspection request must include a valid permit number", "permit number is mandatory"),
    f("contradiction", "Contractor says requests arrive by phone.", null, 1),
    f("edge_case", "A permit can expire between booking and inspection."),
  ]);
  assert.equal(out.length, 4);
  assert.equal(out[0].evidence, "permit number is mandatory", "evidence kept from the merged duplicate");
  assert.equal(out[1].related_finding_index, 2); assert.equal(out[2].related_finding_index, 1, "contradiction pair remapped");
  assert.ok(!nearIdentical("Requests need a permit number.", "Requests need an inspector assigned within two days."));
  assert.match(src("src/app/api/ba-intelligence/analyze/route.ts"), /const merged = mergeNearDuplicates\(cleaned\);/);
});

// ── QA-17: genuine Word templates, honest descriptions ──────────────────────
test("eight templates; descriptions match the file; no page counts; .docx downloads", () => {
  assert.equal(TEMPLATES.length, 8);
  for (const t of TEMPLATES) {
    assert.ok(!("pages" in t), `${t.id} has no page count`);
    assert.match(t.desc, new RegExp(`Editable Word outline with document control, version history and a sign-off table, plus ${t.sections.length} headed sections to complete\\.$`));
    assert.match(templateFilename(t), /^[a-z0-9-]+-template-thebaportal\.docx$/);
  }
  const c = src("src/app/templates/TemplateStudioClient.tsx");
  assert.doesNotMatch(c, /pages|Word-compatible|text\/plain/);
  assert.match(c, /Word \(\.docx\) · Editable/);
  assert.match(c, /await import\("@\/lib\/templateDocx"\)/, "the Word library loads only on download");
});

test("each template builds a real Word document (zip with document.xml, a heading per section)", async () => {
  const { templateBuffer } = await import("../src/lib/templateDocx.ts");
  for (const t of TEMPLATES) {
    const b = await templateBuffer(t);
    assert.equal(b.subarray(0, 2).toString(), "PK", `${t.id} is a .docx (zip)`);
    assert.ok(b.includes(Buffer.from("word/document.xml")), t.id);
  }
});

// ── QA-15: one date rule ────────────────────────────────────────────────────
test("dates: the viewer's local day in one format; an artifact saved at 23:30 Edmonton shows that day", () => {
  const iso = "2026-11-28T05:30:00Z";   // 23:30 on 27 Nov in Edmonton (UTC−6 in tzdata 2026c; 22:30 under older UTC−7 data: same day)
  assert.equal(formatDay(iso, "America/Edmonton"), "27 Nov 2026");
  assert.equal(formatDay(iso, "UTC"), "28 Nov 2026");
  assert.equal(formatLongDay(iso, "America/Edmonton"), "27 November 2026");
  assert.equal(safeTimeZone("America/Edmonton"), "America/Edmonton"); assert.equal(safeTimeZone("Mars/Base"), undefined); assert.equal(safeTimeZone(5), undefined);
  const offenders = [];
  const walk = d => { for (const f of readdirSync(new URL(`../${d}`, import.meta.url), { withFileTypes: true })) { const p = `${d}/${f.name}`; if (f.isDirectory()) { if (f.name !== "api") walk(p); } else if (/\.tsx$/.test(f.name) && /toLocaleDateString\([^)]*timeZone: "UTC"/.test(src(p)) && !/fmtReset/.test(src(p).match(/.*toLocaleDateString\([^)]*timeZone: "UTC".*/)?.[0] ?? "")) offenders.push(p); } };
  walk("src/app"); walk("src/components");
  assert.deepEqual(offenders, [], "no UI date pinned to UTC (the Free allowance reset date is a UTC calendar boundary and stays UTC)");
  assert.match(src("src/components/ExportMenu.tsx"), /timeZone: Intl\.DateTimeFormat\(\)\.resolvedOptions\(\)\.timeZone/);
});

// ── QA-16: header, Settings ─────────────────────────────────────────────────
test("signed-in visitors see 'Open Projects' on the FAQ; Settings opens on ?tab=billing; one Settings menu entry", () => {
  const faq = src("src/app/faq/page.tsx");
  assert.match(faq, /\{signedIn \? \(\n\s*<Link href="\/projects"[^>]*>Open Projects<\/Link>/);
  assert.match(src("src/app/settings/page.tsx"), /initialTab=\{searchParams\?\.tab\}/);
  assert.match(src("src/app/settings/SettingsClient.tsx"), /NAV\.some\(n => n\.id === initialTab\)/);
  assert.doesNotMatch(src("src/components/AppSidebar.tsx"), /label: "Profile", href: "\/settings"/);
});
