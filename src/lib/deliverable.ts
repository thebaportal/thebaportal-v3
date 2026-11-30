// Deliverable vs chat narration (Release 5, QA-08 / QA-16).
//
// A work-area reply used to be saved and exported verbatim, so preambles ("I have
// enough context…"), the Problem Analysis completion footer and next-step suggestions
// ended up in the document. Every work-area prompt now asks the model to put the
// document between explicit markers and anything addressed to the Business Analyst
// outside them. The server splits the reply: the document is what is shown as the
// deliverable, saved and exported; the note stays in the chat only.
//
// Fallback: when the markers are missing the reply is treated exactly as before.
// Existing saved artifacts are never rewritten.

export const DELIVERABLE_START = "<<<DELIVERABLE>>>";
export const DELIVERABLE_END = "<<<END DELIVERABLE>>>";

export const DELIVERABLE_RULE = `

---

DOCUMENT AND CHAT NOTE — this section decides what is saved:
- When you produce the deliverable (the complete document), put it between these two lines, each on a line of its own:
${DELIVERABLE_START}
${DELIVERABLE_END}
- Inside the markers write only the document itself: its headings and content, in neutral professional language. No greetings, no "I" or "I have…", no description of what you did, no completion summary or counts, no suggested next work area, no offers of further help.
- Anything you want to say to the Business Analyst (what you assumed or still need, a short completion summary, the work area that would make sense next) goes AFTER the closing marker, in at most three short sentences. It is shown in the chat and is not part of the document.
- When you are only asking questions or explaining why you cannot produce the document yet, do not use the markers.
- When continuing a document that was cut off, write only the text that comes after the point where it stopped (never restart it, never repeat its title or earlier sections) and end it with the closing marker.
- In the note, describe only what you changed in this version. Never say that other parts are unchanged: the app lists the verified differences itself.`;

export interface DeliverableParts { document: string; note: string; marked: boolean }

/** Split a reply into the document (saved/exported) and the chat note (chat only). */
export function splitDeliverable(reply: string): DeliverableParts {
  const s = reply.indexOf(DELIVERABLE_START), e = reply.lastIndexOf(DELIVERABLE_END);
  const clean = (t: string) => t.replace(/^\s*-{3,}\s*$/gm, "").replace(/\n{3,}/g, "\n\n").trim();
  if (s < 0 && e < 0) return { document: reply, note: "", marked: false };
  if (s >= 0 && e > s) {
    return { document: reply.slice(s + DELIVERABLE_START.length, e).trim(), note: clean(reply.slice(0, s) + "\n\n" + reply.slice(e + DELIVERABLE_END.length)), marked: true };
  }
  // cut off before the end marker: keep its trailing line break, so the continuation does not glue lines (EXP-1)
  if (s >= 0) return { document: reply.slice(s + DELIVERABLE_START.length).replace(/^\s+/, ""), note: clean(reply.slice(0, s)), marked: true };
  return { document: reply.slice(0, e).trimEnd(), note: clean(reply.slice(e + DELIVERABLE_END.length)), marked: true };   // a continuation
}

// A line that DEFINES an item ("**TC-016: …", "TS-001: …", "| US-002 | …"), not one that merely mentions an id.
const ITEM_DEF = /^[ \t]*[|\-*•]?[ \t]*(?:\*\*)?[ \t]*((?:TC|TS|US|CAP|BR|FR|NFR)-\d+)(?![-\d])/;
const defId = (line: string) => line.match(ITEM_DEF)?.[1];
const definedIds = (t: string) => t.split("\n").map(defId).filter((x): x is string => !!x);
const firstLine = (t: string) => t.split("\n").find(l => l.trim())?.trim() ?? "";

/**
 * Joins a continuation onto a document cut off at the output limit (retest RT-01).
 * The model cannot be prefilled, so it may repeat what it last wrote, rewrite the item
 * it was cut off in, repeat the current section heading, or restart the document.
 * A restart is never appended (the document would be duplicated): a title line (# …),
 * an earlier section heading, or an item that is already defined marks it (EXP-3).
 */
export function mergeContinuation(soFar: string, continuation: string): { merged: string; restarted: boolean } {
  const restart = { merged: soFar, restarted: true };
  const cont = continuation.replace(/^\s*<<<DELIVERABLE>>>\s*/, "");
  if (/^#\s/.test(firstLine(cont))) return restart;                           // opens with a title: a restart, even if it repeats everything

  // 1. the model repeated the end of what it wrote: trim the overlap
  let k = Math.min(2000, soFar.length, cont.length);
  for (; k >= 12; k--) if (soFar.endsWith(cont.slice(0, k))) break;
  let rest = k >= 12 ? cont.slice(k) : cont;
  let base = soFar;

  // 2. headings at the start of the continuation
  const headings = soFar.split("\n").filter(l => /^#{1,6}\s/.test(l)).map(l => l.trim());
  let first = firstLine(rest);
  if (/^#\s/.test(first)) return restart;                                     // a title is always a restart
  if (/^#{2,6}\s/.test(first) && headings.includes(first)) {
    if (first !== headings[headings.length - 1]) return restart;               // an earlier section again
    rest = rest.replace(/^\s*[^\n]*\n?/, "");                                  // the current section's heading repeated: drop it
    first = firstLine(rest);
  }

  // 3. items defined again
  const have = definedIds(soFar), again = definedIds(rest).filter(id => have.includes(id));
  if (again.length) {
    const last = have[have.length - 1];
    // the item that was cut off, rewritten in full as the continuation's first item: replace the cut-off copy
    if (again.length === 1 && again[0] === last && defId(first) === last) {
      const lines = soFar.split("\n"); let i = lines.length - 1;
      while (i >= 0 && defId(lines[i]) !== last) i--;
      base = lines.slice(0, i).join("\n") + "\n";
      rest = rest.replace(/^\s+/, "");
    } else return restart;
  }

  // 4. a heading, list, table row, rule or item glued to the end of a line needs a line break (EXP-1)
  const lastLine = (base.split("\n").pop() ?? "").trim();
  const startsBlock = /^[ \t]*(#{1,6}\s|\||[-*]\s|\d+[.)]\s|-{3,}[ \t]*(\n|$))/.test(rest) || (!!defId(rest.split("\n")[0]) && !/^\s/.test(rest));
  const needsBreak = rest.length > 0 && !base.endsWith("\n") && !rest.startsWith("\n") && (startsBlock || /^-{3,}$/.test(lastLine));
  return { merged: base + (needsBreak ? "\n" : "") + rest, restarted: false };
}
