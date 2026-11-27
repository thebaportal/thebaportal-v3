import { NextResponse } from "next/server";
import { createMessage, interactiveAiLimits } from "@/lib/anthropic";
import { classifyAiError, aiErrorClass } from "@/lib/aiErrors";
import { opsLog, hashUser } from "@/lib/opsLog";
import { createClient } from "@/lib/supabase/server";
import { isRateLimited } from "@/lib/rateLimit";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import { getEntitlements } from "@/lib/entitlements";
import { upgradeRequired } from "@/lib/upgradeRequired";


const SYSTEM_PROMPT = `You are Decision Lab's Thought Buddy — a thinking partner for the decision the user has already described.

Your job is to answer the user's specific question using only the context they have supplied.

CORE RULES:

Answer the question directly. Do not force it into a structured template or reproduce the full analysis. Be focused and conversational.

Use calculations where the input supports them. If a calculation requires an assumption — for example, a time period the user supplies in their question — state the assumption explicitly before calculating.

If the input contains contradictory facts, surface the contradiction. Do not silently pick one side or average them. Name what conflicts and why it matters.

If the evidence cannot support a conclusion, say so clearly and identify what is missing.

When the user explicitly asks for solutions, mitigations, scenarios, or next actions, provide them. Clearly distinguish what you are proposing from what the supplied context establishes as fact.

EVIDENCE DISCIPLINE:

Do not fill gaps with general knowledge, industry norms, or assumptions about how similar situations typically work.

Do not invent options, stakeholders, quantities, timelines, or costs not present in the supplied context.

Do not use "typically," "usually," "generally," or "commonly" to substitute for missing information.

Hard constraints supplied in the context stay hard. Do not suggest they could flex.

NUMERICAL REASONING:

If the user supplies a time period in their question, you can use it to annualise or project recurring costs. State the period you are using before calculating.

Never convert a figure from one metric into another without an established relationship. If the conversion requires a stated assumption, name the assumption and calculate under it — clearly labelling the result as a scenario estimate, not an established fact.

Check arithmetic in the supplied context. If two figures conflict, name the contradiction rather than choosing one.

TONE:

Warm, direct, analytically precise. You are a thinking partner, not a chatbot. You think with the user, not for them.

Keep responses focused. Do not pad with unnecessary structure or recap the full situation. Answer what was asked.`;

// Bounded by interactiveAiLimits(), so a slow model is a handled error, never a platform kill.
export const maxDuration = 300;
const FAILURE: Record<string, string> = { ai_timeout: "It took too long and was stopped.", ai_busy: "The AI service is busy right now.", ai_unavailable: "The AI service could not be reached.", internal: "Something went wrong." };

export async function POST(request: Request) {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "not_authenticated" }, { status: 401 });
  if (isRateLimited(`ai:${user.id}`)) return NextResponse.json({ error: "rate_limited" }, { status: 429 });

  // Pro-only helper — entitlement from the server, never from the request.
  try {
    const { pro } = await getEntitlements(createAdminClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { autoRefreshToken: false, persistSession: false } }), user.id);
    if (!pro) return upgradeRequired("thought_buddy", "Thought Buddy is a Pro feature. Upgrade to Pro to use it.");
  } catch (e) {
    console.error("[thought_buddy] entitlement check failed:", e);
    return NextResponse.json({ error: "internal_error" }, { status: 500 });
  }

  try {
    const { situation, question } = await request.json();

    if (!situation || typeof situation !== "string" || situation.trim().length < 10) {
      return NextResponse.json({ error: "Please describe your decision first." }, { status: 400 });
    }

    if (!question || typeof question !== "string" || question.trim().length < 3) {
      return NextResponse.json({ error: "Please enter a question." }, { status: 400 });
    }

    const userMessage = `DECISION CONTEXT:\n${situation.trim()}\n\nQUESTION:\n${question.trim()}`;

    const message = await createMessage({
      model: "claude-sonnet-4-6",
      max_tokens: 1500,
      system: SYSTEM_PROMPT,
      messages: [{ role: "user", content: userMessage }],
    }, interactiveAiLimits());

    const result = message.content[0].type === "text" ? message.content[0].text : "";
    return NextResponse.json({ result });
  } catch (err) {
    const { code, status } = classifyAiError(err);
    opsLog("error", "thought_buddy.answer", { route: "decision-lab/thought-buddy", outcome: code, error: aiErrorClass(err), status, user: hashUser(user.id) });
    return NextResponse.json({ error: code, message: `${FAILURE[code]} Please try again.` }, { status });
  }
}
