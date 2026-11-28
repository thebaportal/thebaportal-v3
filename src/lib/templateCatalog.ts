// Template Studio catalogue: the eight templates and the honest description of each file.
// No page counts and no claims about content the file does not contain (QA-17).
// Kept separate from templateDocx.ts so the page does not load the Word library until a download.

export interface StudioTemplate {
  id: string; category: string; categoryColor: string; label: string; short: string;
  desc: string; standard: string; sections: string[]; color: string;
}

const outline = (purpose: string, sections: string[]) =>
  `${purpose} Editable Word outline with document control, version history and a sign-off table, plus ${sections.length} headed sections to complete.`;

const T = (t: Omit<StudioTemplate, "desc"> & { purpose: string }): StudioTemplate => {
  const { purpose, ...rest } = t;
  return { ...rest, desc: outline(purpose, t.sections) };
};

export const TEMPLATES: StudioTemplate[] = [
  T({ id: "brd", category: "Requirements", categoryColor: "#52658a", label: "Business Requirements Document", short: "BRD", color: "#52658a",
    purpose: "For the business requirements a sponsor signs off.", standard: "For sponsor sign-off",
    sections: ["Executive Summary", "Business Objectives", "Scope", "Stakeholder Register", "Business Requirements", "Assumptions & Constraints", "Risks", "Success Criteria", "Approval"] }),
  T({ id: "frd", category: "Requirements", categoryColor: "#52658a", label: "Functional Requirements Document", short: "FRD", color: "#3b72ac",
    purpose: "For system-level functional and non-functional requirements.", standard: "For technical & delivery teams",
    sections: ["Purpose", "System Overview", "User Types", "Functional Requirements", "Non-Functional Requirements", "Business Rules", "Integration Requirements", "Data Requirements", "Open Issues"] }),
  T({ id: "usecases", category: "Requirements", categoryColor: "#52658a", label: "Use Case Document", short: "Use Cases", color: "#74628f",
    purpose: "For actors, use cases and their main, alternative and exception flows.", standard: "For detailed functional specs",
    sections: ["System Overview", "Actor Definitions", "Use Case Summary", "Detailed Use Cases", "Alternative Flows", "Exception Flows"] }),
  T({ id: "stakeholder-register", category: "Stakeholders", categoryColor: "#8a7440", label: "Stakeholder Register", short: "RACI", color: "#8a7440",
    purpose: "For identifying stakeholders and planning how to engage them.", standard: "For stakeholder planning",
    sections: ["Stakeholder List", "Influence / Interest Grid", "RACI Matrix", "Engagement Strategy", "Communication Plan"] }),
  T({ id: "business-case", category: "Strategy", categoryColor: "#9c6b4a", label: "Business Case", short: "Biz Case", color: "#9c6b4a",
    purpose: "For making the case for an investment decision.", standard: "For investment approval",
    sections: ["Executive Summary", "Problem Statement", "Options Analysis", "Cost-Benefit Analysis", "Risk Assessment", "Recommendation", "Implementation Roadmap"] }),
  T({ id: "process-map", category: "Process", categoryColor: "#6e7c8c", label: "Process Analysis Template", short: "Process", color: "#6e7c8c",
    purpose: "For comparing a current-state process with its future state.", standard: "For current vs future state mapping",
    sections: ["Process Overview", "Current State", "Pain Points & Bottlenecks", "Root Cause Analysis", "Future State", "Recommendations", "Metrics"] }),
  T({ id: "traceability-matrix", category: "Requirements", categoryColor: "#52658a", label: "Requirements Traceability Matrix", short: "RTM", color: "#8c5850",
    purpose: "For tracing requirements to test cases and user stories.", standard: "For requirements coverage tracking",
    sections: ["Business Requirements", "Functional Requirements", "Test Cases", "User Stories", "Status Tracking"] }),
  T({ id: "user-story-backlog", category: "Agile", categoryColor: "#74628f", label: "User Story Backlog Template", short: "Backlog", color: "#74628f",
    purpose: "For organising epics and user stories for sprint planning.", standard: "For sprint planning",
    sections: ["Epic Summary", "User Stories", "Acceptance Criteria", "Priority", "Story Points", "Sprint Assignment"] }),
];

export const templateFilename = (t: StudioTemplate) => `${t.short.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}-template-thebaportal.docx`;

