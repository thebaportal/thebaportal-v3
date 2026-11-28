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
- When continuing a document that was cut off, continue the document text and end it with the closing marker.`;

export interface DeliverableParts { document: string; note: string; marked: boolean }

/** Split a reply into the document (saved/exported) and the chat note (chat only). */
export function splitDeliverable(reply: string): DeliverableParts {
  const s = reply.indexOf(DELIVERABLE_START), e = reply.lastIndexOf(DELIVERABLE_END);
  const clean = (t: string) => t.replace(/^\s*-{3,}\s*$/gm, "").replace(/\n{3,}/g, "\n\n").trim();
  if (s < 0 && e < 0) return { document: reply, note: "", marked: false };
  if (s >= 0 && e > s) {
    return { document: reply.slice(s + DELIVERABLE_START.length, e).trim(), note: clean(reply.slice(0, s) + "\n\n" + reply.slice(e + DELIVERABLE_END.length)), marked: true };
  }
  if (s >= 0) return { document: reply.slice(s + DELIVERABLE_START.length).trim(), note: clean(reply.slice(0, s)), marked: true };   // cut off before the end marker
  return { document: reply.slice(0, e).trimEnd(), note: clean(reply.slice(e + DELIVERABLE_END.length)), marked: true };                // a continuation
}
