/* =====================================================================
   OT Incident Response Companion — Playbook Library
   Sale Fish Marketing and Consulting

   Reused and expanded from the companion OT Cybersecurity Technical
   Reference document (Section 7.6) and its Incident Playbook Index
   workbook tab. Six trigger-based scenarios plus a generic fallback,
   organized by trigger condition — during
   an actual incident you start from what you're seeing, not a playbook
   name.
   ===================================================================== */

const PLAYBOOK_VERSION = "1.1.0";
const PLAYBOOK_DATE = "2026-11-21";

const PLAYBOOKS = [
  {
    id: "unauthorized-remote-access",
    trigger: "Unrecognized external connection to a jump host / remote access point outside an approved window",
    name: "Unauthorized Remote Access",
    initialSeverity: "High",
    firstActions: [
      "Confirm the session against the approved access log (Section 3.3.2 jump host / PAM records).",
      "If unconfirmed, do not assume malicious intent yet — check for a missed approval or scheduling error first.",
    ],
    containment: [
      "Revoke the session at the jump host / PAM level — do not touch the downstream OT asset directly unless the containment decision tree indicates isolation is warranted.",
      "Do not disable the jump host itself; it is your control point, not the threat.",
    ],
    eradication: [
      "Rotate credentials used for the session.",
      "Review PAM configuration for the gap that allowed the unapproved session.",
    ],
    recovery: [
      "Restore normal access workflow.",
      "Verify no control-logic changes occurred during the session window by comparing against the golden image.",
    ],
    owner: "Security/SOC (Responsible), OT Engineering (Accountable)",
  },
  {
    id: "unauthorized-control-command",
    trigger: "Write / parameter-change command detected from an unexpected source",
    name: "Unauthorized Control Command",
    initialSeverity: "Critical",
    firstActions: [
      "Confirm against the change-control record — treat as Critical by default given the consequence potential.",
      "Do not wait for full triage before escalating — this trigger has direct physical-consequence potential.",
    ],
    containment: [
      "Run the containment decision tree immediately.",
      "Tier 1/2 assets require a joint OT Engineering / Security decision before any isolation action.",
    ],
    eradication: [
      "Identify and remove the unauthorized access path.",
      "Coordinate with the vendor if the issue is firmware- or logic-level.",
    ],
    recovery: [
      "Restore control logic from the golden image after integrity verification.",
      "Do not resume from the potentially-altered running state.",
    ],
    owner: "OT Engineering (Accountable), Security/SOC (Responsible)",
  },
  {
    id: "inhibit-response-function",
    trigger: "Alarm suppression or acknowledgment detected outside a logged operator session",
    name: "Inhibit Response Function Activity",
    initialSeverity: "Critical",
    firstActions: [
      "Verify against the SCADA/HMI audit log.",
      "Default to Critical given safety-function relevance — this sits at the top of the escalation path regardless of asset tier.",
    ],
    containment: [
      "Escalate to the safety officer immediately.",
      "This trigger mandates the joint safety-officer / IR-lead decision path — no automated or unilateral action.",
    ],
    eradication: [
      "Identify the access path used.",
      "Conduct a full review of SIS-adjacent segmentation for gaps.",
    ],
    recovery: [
      "Verify all safety functions independently before declaring recovery complete.",
      "Do not rely solely on the affected system's own status reporting.",
    ],
    owner: "OT Engineering (Accountable), Security/SOC (Responsible), Safety Officer (Consulted)",
  },
  {
    id: "suspected-discovery",
    trigger: "Reconnaissance-pattern traffic (enumeration across multiple controllers)",
    name: "Suspected Discovery Activity",
    initialSeverity: "Medium",
    firstActions: [
      "Cross-check against scheduled maintenance or inventory activity.",
    ],
    containment: [
      "Increase monitoring on the source host and its accessible zones.",
      "Isolate only if escalation criteria are met — do not isolate on discovery activity alone.",
    ],
    eradication: [
      "Determine the source host's compromise status.",
      "Treat as a potential precursor to a higher-severity event, not a standalone closed issue.",
    ],
    recovery: [
      "Resume normal monitoring posture once the source is confirmed clean or remediated.",
    ],
    owner: "Security/SOC (Responsible), OT Engineering (Consulted)",
  },
  {
    id: "ransomware-spillover",
    trigger: "IT SOC alert: ransomware activity confirmed on the enterprise (Level 4/5) network",
    name: "IT-Originated Ransomware — OT Spillover Precaution",
    initialSeverity: "High to Critical (scales with DMZ exposure)",
    firstActions: [
      "Immediately verify Level 3.5 Industrial DMZ integrity.",
      "Confirm no anomalous traffic has crossed into Level 3, even without confirmed OT impact yet.",
    ],
    containment: [
      "Precautionary isolation of DMZ relay/jump-host functions per a pre-approved procedure — even without confirmed OT impact.",
      "This mirrors the Colonial Pipeline precedent: shutting down proactively is often the correct call under uncertainty.",
    ],
    eradication: [
      "Coordinate with IT IR on enterprise-side eradication.",
      "Do not restore DMZ services until IT confirms enterprise-side containment.",
    ],
    recovery: [
      "Phased DMZ service restoration with OT Engineering sign-off at each step.",
      "Verify golden-image integrity for any Level 3 asset with DMZ-adjacent exposure.",
    ],
    owner: "Security/SOC (Responsible), IT IR (Consulted), OT Engineering (Accountable)",
  },
  {
    id: "sis-adjacent-event",
    trigger: "Any trigger where the affected or adjacent asset is confirmed Tier 1 / SIS-relevant",
    name: "SIS-Adjacent Event",
    initialSeverity: "Critical (by definition)",
    firstActions: [
      "Immediate safety officer notification.",
      "Do not await further confirmation before escalating.",
    ],
    containment: [
      "Mandatory joint decision via the containment decision tree.",
      "No automated or unilateral isolation action, regardless of alert severity.",
    ],
    eradication: [
      "Full independent safety function verification before any further IR action proceeds.",
    ],
    recovery: [
      "Recovery requires explicit safety officer and OT Engineering sign-off.",
      "Independent of standard IT-driven recovery timelines — do not let IT recovery pressure shortcut safety sign-off.",
    ],
    owner: "Safety Officer (Accountable), OT Engineering (Responsible), Security/SOC (Consulted)",
  },
  {
    id: "generic-fallback",
    trigger: "None of the above — this incident doesn't clearly match a specific trigger condition",
    name: "Generic First Response (No Clean Match)",
    initialSeverity: "Assess using the containment decision tree outcome",
    firstActions: [
      "Do not force this into one of the other six playbooks if it genuinely doesn't fit — a bad-fit playbook can misdirect the response.",
      "Confirm the containment decision tree has been completed for this incident; its outcome is your primary guidance until a better-matched playbook is identified.",
    ],
    containment: [
      "Follow the containment decision tree outcome exactly as given — it does not depend on which specific playbook applies.",
      "If new information emerges that matches one of the six specific playbooks, switch to it and note the change in the log.",
    ],
    eradication: [
      "Coordinate with OT Engineering and, where applicable, the vendor/OEM to determine root cause before declaring eradication complete.",
    ],
    recovery: [
      "Restore from a verified golden image where control logic or configuration may have been affected.",
      "Do not resume normal operations until root cause is understood, even if immediate symptoms have cleared.",
    ],
    owner: "IR Lead (Accountable), OT Engineering (Consulted), Security/SOC (Consulted)",
  },
];

if (typeof module !== "undefined") {
  module.exports = { PLAYBOOK_VERSION, PLAYBOOK_DATE, PLAYBOOKS };
}
