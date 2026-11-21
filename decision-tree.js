/* =====================================================================
   Containment Decision Tree — digitized from the companion OT
   Cybersecurity Technical Reference document, Section 7.2, Figure 7.1.
   Sale Fish Marketing and Consulting
   ===================================================================== */

const CONTAINMENT_TREE = {
  start: "q1_sis",
  nodes: {
    q1_sis: {
      question: "Does the affected asset have a direct SIS / safety-function relationship?",
      help: "Safety Instrumented Systems, or systems directly adjacent to one.",
      yes: { outcome: "escalate_safety" },
      no: { next: "q2_isolatable" },
    },
    q2_isolatable: {
      question: "Can the asset be isolated without interrupting an active safety-relevant process?",
      help: "If isolating it could itself trigger an unsafe condition, answer No.",
      yes: { next: "q3_tier" },
      no: { outcome: "monitor_compensating" },
    },
    q3_tier: {
      question: "Is the asset Tier 1/2 (per your asset criticality tiering) with an active production dependency?",
      help: "Tier 1/2 = high-criticality assets where an unplanned outage has significant operational consequence.",
      yes: { outcome: "coordinate_isolation_window" },
      no: { outcome: "isolate_now" },
    },
  },
  outcomes: {
    escalate_safety: {
      label: "ESCALATE — Joint Safety/IR Decision Required",
      severity: "Critical",
      description: "No automated or unilateral isolation action. The safety officer and IR lead must jointly decide the containment approach before any action is taken.",
      color: "critical",
      suggestedPlaybookId: "sis-adjacent-event",
    },
    monitor_compensating: {
      label: "MONITOR + Compensating Control — Do Not Isolate Live",
      severity: "High",
      description: "Do not isolate this asset while the safety-relevant process is active. Apply a compensating control (increased monitoring, access restriction) and revisit isolation once the process reaches a safe state.",
      color: "high",
      suggestedPlaybookId: null,
    },
    coordinate_isolation_window: {
      label: "COORDINATE — Scheduled/Rapid Isolation Window with Operations",
      severity: "High",
      description: "This asset can be isolated, but its production dependency means isolation timing must be coordinated with operations rather than executed unilaterally.",
      color: "high",
      suggestedPlaybookId: null,
    },
    isolate_now: {
      label: "ISOLATE — Execute Pre-Approved Emergency Isolation Procedure",
      severity: "Medium",
      description: "This asset can be isolated at the conduit level without safety or high-tier production impact. Proceed with the pre-approved emergency isolation procedure for this zone.",
      color: "medium",
      suggestedPlaybookId: null,
    },
  },
  convergence: [
    "Notify per your incident response process.",
    "Log this decision and its justification in real time — not reconstructed after the fact.",
    "Begin evidence preservation before further action, prioritizing non-invasive sources (network captures, session logs) over touching the affected controller directly.",
    "Classify severity per your Incident Severity Scale and proceed to the matching playbook.",
  ],
};

if (typeof module !== "undefined") {
  module.exports = { CONTAINMENT_TREE };
}
