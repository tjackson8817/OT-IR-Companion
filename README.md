# OT Incident Response Companion

A free, web-based guided companion for OT/ICS incident response. No build step, no backend — open `index.html` in a browser or host on GitHub Pages.

**Built by Sale Fish Marketing and Consulting.**

---

## What it does

- **Guided containment decision tree** — digitizes the safety-first containment logic from the companion OT Cybersecurity Technical Reference (Section 7.2). A few clicks produce a clear containment recommendation, and — where the outcome cleanly implies one — **automatically suggests the matching playbook** (e.g., an SIS-adjacent escalation suggests the SIS-Adjacent Event playbook) so the two features work as one flow rather than two disconnected steps.
- **Seven playbooks** — the original six trigger-based scenarios (Unauthorized Remote Access, Unauthorized Control Command, Inhibit Response Function Activity, Suspected Discovery Activity, IT-Originated Ransomware, SIS-Adjacent Event), plus a **Generic First Response** fallback for incidents that don't cleanly match any specific trigger — so nobody is forced into a bad-fit playbook just because it's the closest of six options.
- **Roles captured at intake** — Incident Commander, Safety Officer, and Security Lead, shown throughout the workspace and included in the exported record's approval block.
- **Live time-to-decision metrics** — an "Elapsed Since Identification" clock and, once the containment decision resolves, a "Time to Containment Decision" figure, both visible throughout the incident and in the export.
- **Regulatory reporting deadline tracking** — live countdowns for NERC CIP-008-6 and TSA Pipeline Security Directives, with the determination-vs-identification nuance built in correctly (see "On the regulatory deadlines" below).
- **Deadline alerts** — an opt-in "Enable Deadline Alerts" button turns on an audible beep and browser-tab-title flash the moment any deadline crosses into its danger zone (under 10% of the total window remaining), plus an optional browser notification — so a silent color change on a background tab can't be the only warning during a multi-hour incident.
- **Post-Incident Review tab** — root cause, lessons learned, and a follow-up action tracker (action / owner / due date / status), closing the loop that the original build stopped short of.
- **Program Metrics on the Dashboard** — once you have more than one incident logged, an aggregate panel shows average time-to-containment-decision, regulatory deadline compliance rate, most-used playbook, and a severity breakdown across your whole incident history.
- **Automatic timestamped incident log** plus manual entries.
- **One-click defensible incident record export (.doc)** — now including an auto-generated executive summary paragraph, roles, post-incident review, and everything from the original build (deadline status, decision path, playbook completion, full log, signature block).
- **Works fully offline.** No external JS dependencies at all.
- **All data stays in your browser.** No server, no account, no analytics.

## Quick start

Open `index.html` directly, or host on GitHub Pages the same way as the companion Assessment Tool (see that tool's README for the step-by-step GitHub Pages walkthrough — the process is identical).

## Project structure

```
index.html              Main app shell (dashboard, intake, workspace)
css/style.css           Design system (same control-room theme as the Assessment Tool, shifted toward urgency)
data/playbooks.js       Six incident playbooks (trigger, severity, first actions, containment, eradication, recovery, owner)
data/deadlines.js       NERC CIP-008-6 and TSA Pipeline reporting deadline definitions
data/decision-tree.js   The containment decision tree logic (questions, branches, outcomes)
js/app.js               State management, navigation, live deadline countdowns, decision tree/playbook/log rendering
js/export-doc.js        Generates the Word-compatible incident record export
```

## On the regulatory deadlines — read this before relying on it

This tool tracks **your own internal clock** against a reporting deadline you are responsible for meeting. **It does not submit anything on your behalf** — you still report through your organization's actual channel (E-ISAC/CISA for NERC, CISA for TSA).

Two nuances are deliberately built in, because getting them wrong defeats the purpose:

1. **NERC CIP-008-6's 1-hour clock starts at *determination*, not detection.** The standard is explicit that the clock begins when you determine an incident meets the Reportable Cyber Security Incident criteria — not at the moment something was first noticed. This tool does **not** start that clock automatically at incident creation; you have to explicitly click "Mark NERC Reportable" (or "Mark NERC Attempted Compromise" for the separate, lighter-weight, end-of-next-calendar-day clock) once that determination is actually made.
2. **TSA's 24-hour clock starts at identification**, which the directive treats as essentially the same moment as incident creation — so this tool starts that one automatically when TSA applicability is selected at intake.

**Regulatory reporting requirements are actively revised.** The specific hour counts and citations in `data/deadlines.js` reflect the current primary directive/standard text as of this tool's version date (shown in the app header and every export). Confirm current requirements at nerc.com and tsa.gov/sd-and-ea before relying on this tool for an actual regulatory determination — this is explicitly not legal or regulatory advice.

## Known limitations (by design)

- **Single-device, not multi-user.** All incident data lives in one browser's local storage. A real incident often involves several people acting simultaneously (safety officer, SOC analyst, Incident Commander), but only whoever has this specific browser tab open can update the log in real time. Use the JSON export/import to hand off between devices or people, but there is no live shared state. Building real multi-user support would require a backend server — which would break this tool's core design principle that nothing ever leaves your browser. This is a deliberate tradeoff, not an oversight.
- **Deadline alerts require a one-time click.** Browsers block audio and notifications from firing without a prior user interaction, so click "Enable Deadline Alerts" once per session before you need it — it can't be turned on automatically on page load.

## Extending the playbook library

Edit `data/playbooks.js` to add scenarios or refine existing ones — each follows a simple shape (trigger, severity, four action-group arrays, owner). Edit `data/decision-tree.js` to adjust the containment logic if your organization's actual decision criteria differ from the reference document's default tree.

## License / attribution

Prepared by Sale Fish Marketing and Consulting. Adapt freely for your own use.
