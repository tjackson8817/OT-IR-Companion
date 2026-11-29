# OT Incident Response Companion

**[Open the live tool →](https://tjackson8817.github.io/OT-IR-Companion/)** · Version 1.1 (November 2026)

A free, web-based guided companion for OT/ICS incident response. No build step, no backend — open `index.html` in a browser or host on GitHub Pages.

Part of the Sale Fish OT tools. Its seven playbooks are the ones the [OT Tabletop Exercise Generator](https://github.com/tjackson8817/OT-Tabletop-Exercise-Generator) scenarios link to, and its "Tier 1/2" question uses the tiers from the [Purdue Level / Criticality Classifier](https://github.com/tjackson8817/OT-Purdue-Criticality-Classifier).

**Built by Sale Fish Marketing and Consulting.**

---

## What it does

- **Guided containment decision tree** — digitizes the safety-first containment logic from the companion OT Cybersecurity Technical Reference (Section 7.2). A few clicks produce a clear containment recommendation, and — where the outcome cleanly implies one — **automatically suggests the matching playbook** (e.g., an SIS-adjacent escalation suggests the SIS-Adjacent Event playbook) so the two features work as one flow rather than two disconnected steps.
- **Seven playbooks** — the original six trigger-based scenarios (Unauthorized Remote Access, Unauthorized Control Command, Inhibit Response Function Activity, Suspected Discovery Activity, IT-Originated Ransomware, SIS-Adjacent Event), plus a **Generic First Response** fallback for incidents that don't cleanly match any specific trigger — so nobody is forced into a bad-fit playbook just because it's the closest of six options.
- **Roles captured at intake** — Incident Commander, Safety Officer, and Security Lead, shown throughout the workspace and included in the exported record's approval block.
- **Live time-to-decision metrics** — an "Elapsed Since Identification" clock and, once the containment decision resolves, a "Time to Containment Decision" figure, both visible throughout the incident and in the export.
- **Regulatory reporting deadline tracking** — live countdowns for NERC CIP-008 and TSA Security Directive Pipeline-2021-01G, with the determination-vs-identification nuance built in correctly (see "On the regulatory deadlines" below). Click **Mark Reported** when a report is submitted to stop the clock and record whether it was on time.
- **Deadline alerts** — an opt-in "Enable Deadline Alerts" button turns on an audible beep and browser-tab-title flash the moment any deadline crosses into its danger zone (under 10% of the total window remaining), plus an optional browser notification — so a silent color change on a background tab can't be the only warning during a multi-hour incident.
- **Post-Incident Review tab** — root cause, lessons learned, and a follow-up action tracker (action / owner / due date / status), closing the loop that the original build stopped short of.
- **Program Metrics on the Dashboard** — once you have two or more incidents logged, an aggregate panel shows average time-to-containment-decision, regulatory deadline compliance rate (reports filed on time, out of deadlines that are reported or overdue), most-used playbook, and a severity breakdown across your whole incident history.
- **Automatic timestamped incident log** plus manual entries.
- **One-click defensible incident record export (.doc)** — now including an auto-generated executive summary paragraph, roles, post-incident review, and everything from the original build (deadline status, decision path, playbook completion, full log, signature block).
- **Works offline.** No external JS dependencies. The only outside request is for web fonts (Google Fonts); offline, it falls back to system fonts. Nothing you enter is ever sent anywhere.
- **All data stays in your browser.** No server, no account, no analytics.

## Quick start

Open the [live tool](https://tjackson8817.github.io/OT-IR-Companion/), or download the repo and open `index.html`. To see it with data, click **Import (.json)** and choose `samples/IR_Sample_Incidents_Import_Me.json` (three closed sample incidents, one each with no reporting, a TSA deadline and a NERC deadline).

Hosting: GitHub Pages, Settings → Pages → Deploy from branch `main`, folder `/ (root)`.

## Project structure

```
index.html              Main app shell (dashboard, intake, workspace)
css/style.css           Design system (same control-room theme as the Assessment Tool, shifted toward urgency)
data/playbooks.js       Six incident playbooks (trigger, severity, first actions, containment, eradication, recovery, owner)
data/deadlines.js       NERC CIP-008 and TSA Pipeline reporting deadline definitions
data/decision-tree.js   The containment decision tree logic (questions, branches, outcomes)
js/app.js               State management, navigation, live deadline countdowns, decision tree/playbook/log rendering
js/export-doc.js        Generates the Word-compatible incident record export
```

## On the regulatory deadlines — read this before relying on it

This tool tracks **your own internal clock** against a reporting deadline you are responsible for meeting. **It does not submit anything on your behalf** — you still report through your organization's actual channel (E-ISAC/CISA for NERC, CISA for TSA).

Two nuances are deliberately built in, because getting them wrong defeats the purpose:

1. **NERC CIP-008's 1-hour clock starts at *determination*, not detection.** The standard is explicit that the clock begins when you determine an incident meets the Reportable Cyber Security Incident criteria — not at the moment something was first noticed. This tool does **not** start that clock automatically at incident creation; you have to explicitly click "Mark NERC Reportable" (or "Mark NERC Attempted Compromise" for the separate, lighter-weight, end-of-next-calendar-day clock) once that determination is actually made.
2. **TSA's 72-hour clock starts at identification**, which the directive treats as essentially the same moment as incident creation — so this tool starts that one automatically when TSA applicability is selected at intake.
3. **A clock stops when you record the report.** Click **Mark Reported** on the deadline (the time defaults to now and can be corrected). The deadline then shows "Reported on time" or "Reported late", and that is what the exported record and the compliance metric use. A deadline that passes with no report recorded shows as overdue.

Current figures (checked November 2026):

| Requirement | Window | Clock starts at |
|---|---|---|
| NERC CIP-008-6 R4 Part 4.2 — Reportable Cyber Security Incident | 1 hour | Determination |
| NERC CIP-008-6 R4 Part 4.2 — Attempt to compromise | End of the next calendar day | Determination |
| TSA Security Directive Pipeline-2021-01G (in force Jan 16, 2026 – Jan 15, 2027) | 72 hours | Identification |

FERC approved CIP-008-7.1 in March 2026 with the same notification timelines. TSA's window was 12 hours in the 2021 directive and 24 hours from 2022 until 01G extended it to 72 hours. CISA's CIRCIA rule (72 hours for covered incidents, 24 hours for ransom payments) had not been published as final when this version was made, so it is not tracked.

**Regulatory reporting requirements are actively revised.** The specific hour counts and citations in `data/deadlines.js` reflect the current primary directive/standard text as of this tool's version date (shown in the app header and every export). Confirm current requirements at nerc.com and tsa.gov/sd-and-ea before relying on this tool for an actual regulatory determination — this is explicitly not legal or regulatory advice.

## What's new in v1.1 (November 2026)

- **TSA deadline corrected to 72 hours** (Security Directive Pipeline-2021-01G, January 2026). Version 1.0 counted down 24 hours.
- **Mark Reported** on every deadline. Before, there was no way to record a submitted report, so every deadline eventually showed as missed, in the Dashboard, the compliance metric and the exported record, even when the report was filed on time.
- **Closed incidents show their total duration** instead of an elapsed clock that kept running.
- **Closing with unreported deadlines** asks for confirmation first.
- **Fixed:** cancelling a new incident left a blank "(unnamed incident)" on the Dashboard.
- **Fixed:** importing an older or damaged record could break the Dashboard; records are now checked on load and import.
- **Program Metrics** appear once two incidents are logged, as documented.
- NERC labels now say CIP-008 (CIP-008-7.1 keeps the same timelines); the generic playbook's text now refers to the six specific playbooks.
- New `samples/` folder with three realistic incident records.

## Known limitations (by design)

- **Single-device, not multi-user.** All incident data lives in one browser's local storage. A real incident often involves several people acting simultaneously (safety officer, SOC analyst, Incident Commander), but only whoever has this specific browser tab open can update the log in real time. Use the JSON export/import to hand off between devices or people, but there is no live shared state. Building real multi-user support would require a backend server — which would break this tool's core design principle that nothing ever leaves your browser. This is a deliberate tradeoff, not an oversight.
- **Deadline alerts require a one-time click.** Browsers block audio and notifications from firing without a prior user interaction, so click "Enable Deadline Alerts" once per session before you need it — it can't be turned on automatically on page load.

## Extending the playbook library

Edit `data/playbooks.js` to add scenarios or refine existing ones — each follows a simple shape (trigger, severity, four action-group arrays, owner). Edit `data/decision-tree.js` to adjust the containment logic if your organization's actual decision criteria differ from the reference document's default tree.

## License / attribution

Prepared by Sale Fish Marketing and Consulting. Adapt freely for your own use.
