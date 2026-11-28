// Decision Lab "gate" replies: Compare Options found fewer than two options and asks for
// more instead of analysing. Shared by the client (show the gate, allow a re-run) and the
// server (a gate reply is not a full analysis: it never uses a Free allowance unit and is
// never logged as a decision).
//
// The model signals the gate with a fixed marker (GATE_ONE_OPTION / GATE_NO_OPTIONS) —
// a structured signal, not a sentence to match — and the server replaces it with the
// wording below. The sentence prefixes are still recognised for older saved sessions.

const ONE_OPTION_GATE = "I can see one option in what you've described";
const ZERO_OPTION_GATE = "I couldn't identify multiple options to compare";

export const GATE_TEXT = {
  one: `${ONE_OPTION_GATE}, but Compare Options needs at least two alternatives to work with. Add the other option you're considering to your situation (for example, "Option B: …") and run Compare Options again.`,
  none: `${ZERO_OPTION_GATE} from your situation. Describe at least two alternatives you're considering (for example, "Option A: …" and "Option B: …") and run Compare Options again.`,
} as const;

/** "one" | "none" when the model's reply is a gate (marker or legacy sentence), else null. */
export function parseGate(reply: string): "one" | "none" | null {
  const head = reply.trim().slice(0, 200);
  if (/^\W*GATE_ONE_OPTION\b/.test(head) || head.startsWith(ONE_OPTION_GATE)) return "one";
  if (/^\W*GATE_NO_OPTIONS\b/.test(head) || head.startsWith(ZERO_OPTION_GATE)) return "none";
  return null;
}

export function isOneOptionGate(content: string) { return content.includes(ONE_OPTION_GATE); }
export function isZeroOptionGate(content: string) { return content.includes(ZERO_OPTION_GATE); }
export function isGateMessage(content: string) { return isOneOptionGate(content) || isZeroOptionGate(content); }
