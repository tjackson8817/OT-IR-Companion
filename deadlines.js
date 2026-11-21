/* =====================================================================
   Regulatory reporting deadline definitions.
   Sale Fish Marketing and Consulting

   IMPORTANT: These figures reflect the current primary directive/
   standard text as of this tool's version date (see below). Reporting
   deadlines are actively revised — confirm the current requirement
   against the source before relying on this for an actual determination.
   This tool does not submit reports on your behalf; it tracks your own
   internal clock against the deadline you are responsible for meeting.
   ===================================================================== */

const DEADLINES_VERSION = "1.1.0";
const DEADLINES_DATE = "2026-11-21";

const DEADLINE_DEFINITIONS = {
  NERC_REPORTABLE: {
    id: "NERC_REPORTABLE",
    label: "NERC CIP-008 — Reportable Cyber Security Incident",
    hours: 1,
    clockStartsAt: "determination",
    description: "Initial notification to the E-ISAC and CISA (successor to NCCIC/ICS-CERT) is required within 1 hour of determining an incident meets the Reportable Cyber Security Incident criteria.",
    criticalNote: "The clock starts at the moment you DETERMINE the incident is reportable — not at initial detection. Use the \"Mark as Reportable\" action below once that determination is made; do not start this clock automatically at incident creation.",
    sourceNote: "Per NERC CIP-008-6, Requirement R4, Part 4.2 (as approved by FERC). CIP-008-7.1, approved by FERC in March 2026, keeps the same timelines. Confirm current requirement at nerc.com before relying on this for a real determination.",
  },
  NERC_ATTEMPTED: {
    id: "NERC_ATTEMPTED",
    label: "NERC CIP-008 — Attempted Compromise",
    hours: null, // special-cased: "end of next calendar day", not a simple hour count
    clockStartsAt: "determination",
    description: "For an incident determined to be an attempt to compromise a system in the Applicable Systems column (but not a full Reportable Cyber Security Incident), notification is required by the end of the next calendar day.",
    criticalNote: "This is a calendar-day deadline, not an hour count — the tool computes it as 23:59 on the day following the determination date, in this computer's time zone.",
    sourceNote: "Per NERC CIP-008-6, Requirement R4, Part 4.2. CIP-008-7.1, approved by FERC in March 2026, keeps the same timelines. Confirm current requirement at nerc.com before relying on this for a real determination.",
  },
  TSA_PIPELINE: {
    id: "TSA_PIPELINE",
    label: "TSA Security Directive Pipeline-2021-01G — Cybersecurity Incident Reporting",
    hours: 72,
    clockStartsAt: "identification",
    description: "Owner/operators must report cybersecurity incidents to CISA as soon as practicable, but no later than 72 hours after the incident is identified.",
    criticalNote: "Unlike the NERC reportable clock, this one starts at identification of the incident itself, not a separate determination step. This tool starts it automatically at incident creation if TSA applicability is selected.",
    sourceNote: "Per TSA Security Directive Pipeline-2021-01G, in force January 16, 2026 to January 15, 2027. The window was 12 hours in the original 2021 directive and 24 hours from Pipeline-2021-01B (2022); 01G extended it to 72 hours. TSA reissues these directives every year — confirm the current directive letter and deadline at tsa.gov/sd-and-ea before relying on this for a real determination.",
  },
};

if (typeof module !== "undefined") {
  module.exports = { DEADLINES_VERSION, DEADLINES_DATE, DEADLINE_DEFINITIONS };
}
