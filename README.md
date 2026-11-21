# Sample incident records

Three closed incidents run through OT Incident Response Companion v1.1. The organizations, people and events are fictional.

| Sample | Playbook | Containment decision | Reporting |
|---|---|---|---|
| 1 · Unauthorized write command — Line 2 blending skid PLC | Unauthorized Control Command | COORDINATE (High), 16 min | None (not a regulated entity) |
| 2 · Alarm suppression — Compressor Station 4 safety system | SIS-Adjacent Event | ESCALATE (Critical), 9 min | TSA Pipeline-2021-01G: reported to CISA at 19 h 50 m, within the 72-hour window |
| 3 · Failed logins to substation jump host | Unauthorized Remote Access | ISOLATE (Medium), 15 min | NERC CIP-008 attempted compromise: reported to E-ISAC and CISA the next afternoon, before the end-of-next-day deadline |

## Files

- **IR_Sample1/2/3 .doc**: the incident record exactly as the tool exports it. Word may warn that the format and extension don't match; click Yes to open it.
- **IR_Sample1/2/3 .pdf**: the same records as PDFs.
- **IR_Sample_Incidents_Import_Me.json**: all three incidents. In the tool, click **Import (.json)** and choose this file to load them; the Program Metrics panel then appears.
- **Dashboard_with_Program_Metrics.png**, **Workspace_Decision_and_Deadline.png**, **Playbook_Tab.png**: screenshots.

Times are US Central.
