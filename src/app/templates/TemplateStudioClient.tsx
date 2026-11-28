"use client";

import { useState } from "react";
import AppSidebar from "@/components/AppSidebar";
import { TEMPLATES, templateFilename, type StudioTemplate } from "@/lib/templateCatalog";

interface Props {
  profile: { full_name: string | null; subscription_tier: string | null } | null;
  user: { email: string };
}

const CATEGORIES = ["All", "Requirements", "Stakeholders", "Strategy", "Process", "Agile"];

// ── Templates: catalogue in src/lib/templateCatalog.ts; each downloads as a real .docx ──
async function downloadTemplate(template: StudioTemplate) {
  const { templateBlob } = await import("@/lib/templateDocx");
  const blob = await templateBlob(template);
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement("a");
  a.href     = url;
  a.download = templateFilename(template);
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// ── Template card ──────────────────────────────────────────────────────────────
function TemplateCard({ template }: { template: StudioTemplate }) {
  const [expanded, setExpanded] = useState(false);
  const [downloaded, setDownloaded] = useState(false);

  const [failed, setFailed] = useState(false);
  async function handleDownload() {
    setFailed(false);
    try { await downloadTemplate(template); setDownloaded(true); setTimeout(() => setDownloaded(false), 2500); }
    catch { setFailed(true); }
  }

  return (
    <div style={{ background: "var(--lc-surface)", border: "1px solid var(--lc-border)", borderRadius: "var(--radius-lg)", overflow: "hidden", transition: "border-color .2s" }}
      onMouseEnter={e => (e.currentTarget.style.borderColor = `${template.color}28`)}
      onMouseLeave={e => (e.currentTarget.style.borderColor = "var(--lc-border)")}
    >
      <div style={{ padding: "24px 24px 20px" }}>
        {/* Header row */}
        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12, marginBottom: 14 }}>
          <div style={{ width: 42, height: 42, borderRadius: 11, background: `${template.color}12`, border: `1px solid ${template.color}22`, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
            <span style={{ fontFamily: "var(--font-mono)", fontSize: 9, fontWeight: 800, color: template.color, textAlign: "center", lineHeight: 1.2 }}>
              {template.short.split(" ").map(w => w[0]).join("").slice(0, 3)}
            </span>
          </div>
          <span style={{ fontFamily: "var(--font-mono)", fontSize: 9.5, fontWeight: 700, padding: "3px 8px", borderRadius: 5, textTransform: "uppercase" as const, letterSpacing: ".06em", background: `${template.categoryColor}10`, color: template.categoryColor, border: `1px solid ${template.categoryColor}22`, flexShrink: 0 }}>
            {template.category}
          </span>
        </div>

        <div style={{ fontFamily: "var(--font-display)", fontSize: 15, fontWeight: 700, color: "var(--lc-text-1)", marginBottom: 8, letterSpacing: "-0.01em", lineHeight: 1.3 }}>
          {template.label}
        </div>
        <p style={{ fontSize: 13, color: "var(--lc-text-3)", lineHeight: 1.65, marginBottom: 14 }}>{template.desc}</p>

        {/* Meta */}
        {/* One line on every card — a long audience label truncates (full text
            on hover) rather than wrapping some cards onto two rows. */}
        <div style={{ display: "flex", gap: 12, marginBottom: 16, minWidth: 0 }}>
          {[{ label: `${template.sections.length} sections`, icon: "📄" }, { label: template.standard, icon: "📋" }].map((m, i) => (
            <span key={m.label} title={m.label} style={{ display: "flex", alignItems: "center", gap: 5, fontFamily: "var(--font-mono)", fontSize: 10.5, color: "var(--lc-text-4)", whiteSpace: "nowrap", flexShrink: i === 0 ? 0 : 1, minWidth: 0 }}>
              {m.icon} <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{m.label}</span>
            </span>
          ))}
        </div>

        {/* Sections toggle */}
        <button onClick={() => setExpanded(e => !e)} style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 12, fontWeight: 600, color: "var(--lc-text-3)", background: "none", border: "none", cursor: "pointer", padding: 0, marginBottom: expanded ? 12 : 0, transition: "color .15s" }}
          onMouseEnter={e => e.currentTarget.style.color = "var(--lc-text-2)"}
          onMouseLeave={e => e.currentTarget.style.color = "var(--lc-text-3)"}
        >
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" style={{ transform: expanded ? "rotate(180deg)" : "none", transition: "transform .2s" }}>
            <path d="M6 9l6 6 6-6" />
          </svg>
          {expanded ? "Hide sections" : "View sections"}
        </button>

        {expanded && (
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {template.sections.map(s => (
              <span key={s} style={{ fontSize: 11, fontWeight: 500, padding: "3px 9px", borderRadius: 6, background: `${template.color}08`, color: "var(--lc-text-3)", border: `1px solid ${template.color}14` }}>{s}</span>
            ))}
          </div>
        )}
      </div>

      {/* Download row */}
      <div style={{ borderTop: "1px solid rgba(0,0,0,.05)", padding: "14px 24px", display: "flex", alignItems: "center", justifyContent: "space-between", background: "rgba(0,0,0,.015)" }}>
        <span style={{ fontFamily: "var(--font-mono)", fontSize: 10.5, color: failed ? "var(--lc-red)" : "var(--lc-text-4)" }}>{failed ? "Download failed — please try again" : "Word (.docx) · Editable"}</span>
        <button onClick={handleDownload} style={{ display: "flex", alignItems: "center", gap: 7, padding: "8px 16px", borderRadius: 8, background: downloaded ? "var(--lc-green-bg)" : "var(--lc-faint)", border: `1px solid ${downloaded ? "var(--lc-green-border)" : "var(--lc-border)"}`, cursor: "pointer", fontSize: 12.5, fontWeight: 700, color: downloaded ? "var(--lc-green)" : "var(--lc-text-2)", transition: "all .2s" }}>
          {downloaded ? (
            <>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><polyline points="20 6 9 17 4 12"/></svg>
              Downloaded
            </>
          ) : (
            <>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
              Download
            </>
          )}
        </button>
      </div>
    </div>
  );
}

// ── Main component ─────────────────────────────────────────────────────────────
export default function TemplateStudioClient({ profile, user }: Props) {
  const [activeCategory, setActiveCategory] = useState("All");
  const [search, setSearch] = useState("");

  const filtered = TEMPLATES.filter(t => {
    const matchCat  = activeCategory === "All" || t.category === activeCategory;
    const matchSearch = !search || t.label.toLowerCase().includes(search.toLowerCase()) || t.desc.toLowerCase().includes(search.toLowerCase());
    return matchCat && matchSearch;
  });

  return (
    <div style={{ display: "flex", height: "100vh", overflow: "hidden", background: "var(--lc-bg)" }}>
      <AppSidebar activeHref="/templates" profile={profile} user={user} />

      <main className="app-shell-main" style={{ flex: 1, overflowY: "auto" }}>
        <div style={{ padding: "32px 36px" }}>

          {/* Header */}
          <div style={{ marginBottom: 32 }}>
            <h1 style={{ fontFamily: "var(--font-display)", fontSize: 26, fontWeight: 800, color: "var(--lc-text-1)", letterSpacing: "-0.02em", marginBottom: 6 }}>
              Template Studio
            </h1>
            <p style={{ fontSize: 14, color: "var(--lc-text-3)", lineHeight: 1.6 }}>
              Editable Word outlines for common BA deliverables: document control, version history, sign-off and the headed sections to complete. Download, customise to your organisation, and reuse.
            </p>
          </div>

          {/* Search + filter */}
          <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 28, flexWrap: "wrap" }}>
            <div style={{ position: "relative", flex: "0 0 280px" }}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--lc-text-4)" strokeWidth="2.5" strokeLinecap="round" style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)" }}>
                <circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/>
              </svg>
              <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search templates…"
                style={{ width: "100%", background: "var(--lc-faint)", border: "1px solid var(--lc-border)", borderRadius: 10, padding: "9px 12px 9px 34px", fontSize: 13, color: "var(--lc-text-1)", outline: "none", fontFamily: "var(--font-body)", transition: "border-color .2s" }}
                onFocus={e => (e.target.style.borderColor = "var(--lc-teal-border)")}
                onBlur={e => (e.target.style.borderColor = "var(--lc-border)")}
              />
            </div>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {CATEGORIES.map(cat => (
                <button key={cat} onClick={() => setActiveCategory(cat)}
                  style={{ padding: "7px 14px", borderRadius: 8, border: "1px solid", fontSize: 12.5, fontWeight: 600, cursor: "pointer", transition: "all .15s", background: activeCategory === cat ? "var(--teal)" : "var(--lc-surface)", borderColor: activeCategory === cat ? "var(--teal)" : "var(--lc-border)", color: activeCategory === cat ? "#f5f1e7" : "var(--lc-text-3)" }}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {/* Stats strip */}
          <div style={{ display: "flex", gap: 20, marginBottom: 28, padding: "14px 20px", background: "var(--lc-surface)", border: "1px solid var(--lc-border)", borderRadius: 12, flexWrap: "wrap" }}>
            {[
              { val: TEMPLATES.length, label: "Templates" },
              { val: "Free", label: "All templates" },
              { val: ".docx", label: "Editable Word documents" },
            ].map((s, i, all) => (
              <div key={s.label} style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <span style={{ fontFamily: "var(--font-display)", fontSize: 16, fontWeight: 800, color: "var(--teal)" }}>{s.val}</span>
                <span style={{ fontSize: 12, color: "var(--lc-text-4)" }}>{s.label}</span>
                {i < all.length - 1 && <span style={{ color: "var(--lc-text-4)", fontSize: 12, marginLeft: 8 }}>·</span>}
              </div>
            ))}
          </div>

          {/* Grid */}
          {filtered.length === 0 ? (
            <div style={{ textAlign: "center", padding: "60px 0", color: "var(--lc-text-4)", fontSize: 14 }}>
              No templates match your search.
            </div>
          ) : (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))", gap: 14 }}>
              {filtered.map(t => <TemplateCard key={t.id} template={t} />)}
            </div>
          )}

          {/* Coming soon banner */}
          <div style={{ marginTop: 32, padding: "20px 24px", background: "rgba(52,64,125,.04)", border: "1px solid var(--lc-teal-border)", borderRadius: 14, display: "flex", alignItems: "center", gap: 16 }}>
            <div style={{ width: 8, height: 8, borderRadius: "50%", background: "var(--teal)", flexShrink: 0 }} />
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 13.5, fontWeight: 700, color: "var(--lc-text-1)", marginBottom: 3 }}>Organisation templates coming to Pro</div>
              <div style={{ fontSize: 12.5, color: "var(--lc-text-3)" }}>Customise any template to your organisation's format, save it, and reuse it every time you generate a document.</div>
            </div>
            <span style={{ fontFamily: "var(--font-mono)", fontSize: 10, fontWeight: 700, padding: "3px 8px", borderRadius: 5, background: "var(--lc-teal-bg)", color: "var(--teal)", border: "1px solid var(--lc-teal-border)", flexShrink: 0 }}>COMING SOON</span>
          </div>
        </div>
      </main>
    </div>
  );
}
