"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronDown } from "lucide-react";

const FAQ_GROUPS = [
  {
    group: "Getting Started",
    items: [
      {
        q: "What exactly is The BA Portal?",
        a: "The BA Portal is a work tool for practising business analysts. You create a project, describe the problem, and work through Problem Analysis, Stakeholder Analysis, Requirements, User Stories, Process Analysis, Testing, and Decision Lab — with each step's approved context carrying forward automatically into the next.",
      },
      {
        q: "Who is this for?",
        a: "Business analysts doing real project work — whether you're on a delivery team, consulting, or running a project solo. It's built around the day-to-day BA lifecycle, not training or certification prep.",
      },
      {
        q: "Do I need to set anything up before I start?",
        a: "No. Create a project, add a short problem statement, and start with whichever workstream makes sense. The tools work with rough notes or a plain-language description — the more context you give, the better the output.",
      },
      {
        q: "How is this different from a generic AI chat tool?",
        a: "A generic AI chat starts from zero every time. The BA Portal keeps your project context — problem statement, approved requirements, prior decisions — and carries it forward automatically as you move between workstreams, so later steps build on earlier ones instead of repeating them.",
      },
    ],
  },
  {
    group: "The Tools",
    items: [
      {
        q: "What is a Project?",
        a: "A Project is where your BA work lives. Inside it, you work through Problem Analysis, Stakeholder Analysis, Requirements, User Stories, Process Analysis, Testing, and a Business Case — each one a focused conversation that produces a real, editable deliverable, with approved outputs from one step automatically feeding the next. A Requirements Traceability Matrix view shows coverage across requirements, stories, and test cases at a glance.",
      },
      {
        q: "What is Decision Lab?",
        a: "Decision Lab is for structured reasoning, separate from document generation. Compare Options compares the alternatives you describe against the factors that matter, without choosing for you; Recommend Direction gives a recommendation with its reasons. Assess Risks builds a risk register. Challenge Assumptions surfaces stated and hidden assumptions in anything you paste. Stakeholder Intelligence maps influence and likely objections. Thought Buddy (Pro) lets you ask follow-up questions about the same decision.",
      },
      {
        q: "What is Template Studio?",
        a: "A library of practical, downloadable templates for common BA deliverables — Business Requirements Document, Functional Requirements Document, Use Cases, Stakeholder Register / RACI, Business Case, Process Analysis, Requirements Traceability Matrix, and User Story Backlog. All are Word-compatible and free to download.",
      },
    ],
  },
  {
    group: "Pricing & Account",
    items: [
      {
        q: "What is free?",
        a: "Unlimited projects, all core workstreams (Problem Analysis, Stakeholder Analysis, Requirements, User Stories, Process Analysis, Business Case), 5 Decision Lab analyses per month, and all downloadable templates. No credit card required.",
      },
      {
        q: "What does Pro unlock?",
        a: "Unlimited Decision Lab analyses across all modes, Thought Buddy and option suggestions in Decision Lab, and Testing with the Requirements Traceability Matrix.",
      },
      {
        q: "Can I cancel at any time?",
        a: "Yes. Go to Settings → Billing → Manage subscription, which opens the Stripe billing portal. Cancellation takes effect at the end of your current billing period: you keep Pro until then, you are not charged again, and your projects stay in your account on the Free plan. There are no cancellation fees.",
      },
    ],
  },
  {
    group: "Technical",
    items: [
      {
        q: "Can I attach files?",
        a: "Not at the moment. Paste the text you want to work with into the input field, where you can review and edit it before sending.",
      },
      {
        q: "What browser do I need?",
        a: "Any modern browser — Chrome, Firefox, Safari, or Edge.",
      },
      {
        q: "Is my data private?",
        a: "Your projects and business information are private to your account. We do not sell personal information. We use a small number of service providers to run the platform, including hosting, database, payments and AI processing, as described in our Privacy Policy.",
      },
      {
        q: "Something is not working. What do I do?",
        a: "Email support@thebaportal.com with what you were doing and what you saw. A screenshot helps. We are a small team and we read every message.",
      },
    ],
  },
];

function FAQItem({ q, a }: { q: string; a: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div style={{ borderBottom: "1px solid rgba(255,255,255,0.06)" }}>
      <button
        onClick={() => setOpen(o => !o)}
        style={{ width: "100%", display: "flex", alignItems: "center", justifyContent: "space-between", gap: "16px", padding: "20px 0", background: "none", border: "none", cursor: "pointer", textAlign: "left" }}>
        <span style={{ fontFamily: "'Inter','Open Sans',sans-serif", fontSize: "15px", fontWeight: 600, color: open ? "var(--teal, #34407d)" : "#f2f2f8", lineHeight: 1.4, transition: "color 0.15s" }}>{q}</span>
        <ChevronDown size={16} style={{ color: open ? "var(--teal, #34407d)" : "#505068", flexShrink: 0, transition: "transform 0.2s, color 0.15s", transform: open ? "rotate(180deg)" : "rotate(0deg)" }} />
      </button>
      {open && (
        <p style={{ fontSize: "14px", color: "#9090a8", lineHeight: 1.75, paddingBottom: "20px", maxWidth: "680px" }}>{a}</p>
      )}
    </div>
  );
}

export default function FAQPage() {
  // Session presence only (no data): swap "Sign in / Get Started" for "Open Projects" when signed in.
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => {
    let active = true;
    import("@/lib/supabase/client").then(({ createClient }) => {
      createClient().auth.getSession().then(({ data }) => { if (active) setSignedIn(!!data.session); });
    });
    return () => { active = false; };
  }, []);
  return (
    <div style={{ background: "#07070a", color: "#f2f2f8", minHeight: "100vh", fontFamily: "'Open Sans',sans-serif", WebkitFontSmoothing: "antialiased" }}>

      {/* Nav */}
      <nav style={{ position: "fixed", inset: "0 0 auto", zIndex: 100, minHeight: 58, display: "flex", alignItems: "center", padding: "10px 28px", background: "rgba(7,7,10,0.92)", backdropFilter: "blur(24px)", borderBottom: "1px solid rgba(255,255,255,0.07)" }}>
        <div className="faq-nav-row" style={{ maxWidth: 860, margin: "0 auto", width: "100%", display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "10px 16px" }}>
          <Link href="/" style={{ textDecoration: "none", fontFamily: "'Inter',sans-serif", fontSize: 16, fontWeight: 700, color: "#f2f2f8", letterSpacing: "-0.02em" }}>
            The<span style={{ color: "#8d97d9", fontWeight: 800 }}>BA</span>Portal
          </Link>
          <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
            <Link href="/pricing" style={{ fontSize: 13, color: "#505068", textDecoration: "none", transition: "color .15s" }} onMouseEnter={e => (e.currentTarget.style.color = "#9090a8")} onMouseLeave={e => (e.currentTarget.style.color = "#505068")}>Pricing</Link>
            {signedIn ? (
              <Link href="/projects" style={{ fontSize: 13, fontWeight: 700, color: "#f5f1e7", background: "#34407d", padding: "7px 16px", borderRadius: 8, textDecoration: "none" }}>Open Projects</Link>
            ) : (<>
            <Link href="/auth/login"   style={{ fontSize: 13, color: "#505068", textDecoration: "none", transition: "color .15s" }} onMouseEnter={e => (e.currentTarget.style.color = "#9090a8")} onMouseLeave={e => (e.currentTarget.style.color = "#505068")}>Sign in</Link>
            <Link href="/auth/signup"  style={{ fontSize: 13, fontWeight: 700, color: "#f5f1e7", background: "#34407d", padding: "7px 16px", borderRadius: 8, textDecoration: "none" }}>Get Started</Link>
            </>)}
          </div>
        </div>
      </nav>

      {/* Content */}
      <div style={{ maxWidth: 860, margin: "0 auto", padding: "110px 28px 80px" }}>
        <div style={{ marginBottom: "56px" }}>
          <div style={{ fontFamily: "monospace", fontSize: 11, fontWeight: 600, color: "#34407d", letterSpacing: "0.12em", textTransform: "uppercase", marginBottom: "14px" }}>Support</div>
          <h1 style={{ fontFamily: "'Inter',sans-serif", fontSize: "clamp(34px, 5vw, 52px)", fontWeight: 800, letterSpacing: "-0.03em", color: "#f2f2f8", marginBottom: "16px", lineHeight: 1.05 }}>
            Frequently asked questions
          </h1>
          <p style={{ fontSize: "16px", color: "#9090a8", lineHeight: 1.68, maxWidth: "480px" }}>
            Everything you need to know about the platform. Can't find an answer? Email support@thebaportal.com.
          </p>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "48px" }}>
          {FAQ_GROUPS.map(group => (
            <div key={group.group}>
              <div style={{ fontFamily: "monospace", fontSize: 11, fontWeight: 700, color: "#2a2a38", letterSpacing: "0.1em", textTransform: "uppercase", marginBottom: "4px", paddingBottom: "16px", borderBottom: "1px solid rgba(255,255,255,0.06)" }}>
                {group.group}
              </div>
              {group.items.map(item => (
                <FAQItem key={item.q} q={item.q} a={item.a} />
              ))}
            </div>
          ))}
        </div>

        <div style={{ marginTop: "64px", padding: "40px", borderRadius: "20px", background: "rgba(52,64,125,0.04)", border: "1px solid rgba(52,64,125,0.12)", textAlign: "center" }}>
          <p style={{ fontSize: "16px", color: "#9090a8", marginBottom: "8px" }}>Still have questions?</p>
          <p style={{ fontSize: "14px", color: "#505068", marginBottom: "24px" }}>
            Email us at{" "}
            <a href="mailto:support@thebaportal.com" style={{ color: "#8d97d9", textDecoration: "none" }}>support@thebaportal.com</a>
            {" "}or visit our <Link href="/support" style={{ color: "#8d97d9", textDecoration: "none" }}>Support</Link> page.
          </p>
          <Link href="/auth/signup" style={{ display: "inline-flex", alignItems: "center", gap: "8px", padding: "12px 28px", borderRadius: "12px", background: "#34407d", color: "#f5f1e7", fontSize: "14px", fontWeight: 700, textDecoration: "none", fontFamily: "'Inter',sans-serif" }}>
            Start free — no credit card required
          </Link>
        </div>
      </div>

      {/* Footer */}
      <footer style={{ borderTop: "1px solid rgba(255,255,255,0.07)", padding: "28px", textAlign: "center" }}>
        <div style={{ display: "flex", justifyContent: "center", gap: "24px", flexWrap: "wrap" }}>
          {[["Home", "/"], ["Pricing", "/pricing"], ["Support", "/support"], ["Privacy", "/privacy"], ["Terms", "/terms"]].map(([l, h]) => (
            <Link key={l} href={h} style={{ fontSize: "12px", color: "#2a2a38", textDecoration: "none", transition: "color .15s" }} onMouseEnter={e => (e.currentTarget.style.color = "#505068")} onMouseLeave={e => (e.currentTarget.style.color = "#2a2a38")}>{l}</Link>
          ))}
        </div>
      </footer>
    </div>
  );
}
