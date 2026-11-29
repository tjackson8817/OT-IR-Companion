/* =====================================================================
   Export the current incident as a Word-compatible .doc file — a
   defensible, timestamped incident record.
   ===================================================================== */

const REPORT_CSS = `
  body { font-family: Calibri, Arial, sans-serif; color: #1a1a1a; font-size: 11pt; }
  h1 { color: #1F3864; font-size: 22pt; margin-bottom: 4pt; }
  h2 { color: #1F3864; font-size: 15pt; margin-top: 22pt; border-bottom: 2pt solid #1F3864; padding-bottom: 4pt; }
  h3 { color: #2C5F8A; font-size: 11pt; margin-top: 14pt; }
  .cover { text-align: center; margin-top: 90pt; }
  .cover .company { font-size: 16pt; font-weight: bold; color: #1F3864; letter-spacing: 1pt; }
  .cover .tagline { font-size: 11pt; color: #595959; font-style: italic; margin-bottom: 40pt; }
  .cover .title { font-size: 24pt; font-weight: bold; color: #7B241C; }
  .meta-table td { padding: 3pt 10pt 3pt 0; font-size: 10.5pt; }
  .meta-label { color: #595959; }
  table.report-table { border-collapse: collapse; width: 100%; margin: 8pt 0 14pt 0; }
  table.report-table th { background: #1F3864; color: white; padding: 6pt 8pt; font-size: 9.5pt; text-align: left; }
  table.report-table td { border: 1pt solid #cccccc; padding: 6pt 8pt; font-size: 9.5pt; }
  .kpi-box { display: inline-block; border: 1pt solid #cccccc; padding: 8pt 14pt; margin: 4pt 8pt 4pt 0; text-align: center; }
  .kpi-box .val { font-size: 16pt; font-weight: bold; color: #1F3864; }
  .kpi-box .lbl { font-size: 8.5pt; color: #595959; text-transform: uppercase; }
  .page-break { page-break-before: always; }
  .note { font-size: 9.5pt; color: #595959; font-style: italic; }
  .status-met { color: #2E7D32; font-weight: bold; }
  .status-missed { color: #C0392B; font-weight: bold; }
  .status-pending { color: #7F8C8D; }
  .approval-table { border-collapse: collapse; margin-top: 20pt; width: 100%; }
  .approval-table td { border-bottom: 1pt solid #999999; padding: 18pt 8pt 4pt 0; font-size: 10pt; }
  .approval-table .al { color: #595959; font-size: 8.5pt; }
`;

function buildExecSummary(inc, deadlineStatuses) {
  const outcome = inc.decisionTree.outcome ? CONTAINMENT_TREE.outcomes[inc.decisionTree.outcome] : null;
  const decisionTimeText = inc.decisionTree.resolvedAt
    ? formatDuration(new Date(inc.decisionTree.resolvedAt) - new Date(inc.createdAt))
    : "not yet resolved";
  const pb = inc.selectedPlaybookId ? PLAYBOOKS.find(p => p.id === inc.selectedPlaybookId) : null;

  const triggered = deadlineStatuses.filter(s => s.markedAt);
  const missedDeadlines = triggered.filter(s => s.state === "missed");
  const lateDeadlines = triggered.filter(s => s.state === "late");
  const metDeadlines = triggered.filter(s => s.state === "met");
  const runningDeadlines = triggered.filter(s => !s.reportedAt && s.state !== "missed");
  let deadlineSentence = "No regulatory reporting applicability was recorded for this incident.";
  if (deadlineStatuses.length) {
    if (triggered.length) {
      const parts = [];
      if (metDeadlines.length) parts.push(`reported on time: ${metDeadlines.map(s => s.def.label).join("; ")}`);
      if (lateDeadlines.length) parts.push(`reported after the deadline: ${lateDeadlines.map(s => s.def.label).join("; ")}`);
      if (missedDeadlines.length) parts.push(`past the deadline with no report recorded: ${missedDeadlines.map(s => s.def.label).join("; ")}`);
      if (runningDeadlines.length) parts.push(`still within the deadline, not yet reported: ${runningDeadlines.map(s => s.def.label).join("; ")}`);
      deadlineSentence = `Regulatory reporting status at report generation — ${parts.join(" · ")}.`;
    } else {
      deadlineSentence = "Regulatory reporting applicability was recorded, but no determination had been made to start a deadline clock as of report generation.";
    }
  }

  return `
    <p>This incident, <strong>${esc(inc.name || "unnamed")}</strong>, was identified on ${new Date(inc.createdAt).toLocaleString()}
    ${inc.roles.incidentCommander ? ` with ${esc(inc.roles.incidentCommander)} serving as Incident Commander` : ""}.
    ${outcome ? `The containment decision tree resolved to <strong>${esc(outcome.label)}</strong> (Severity: ${esc(outcome.severity)}) in ${decisionTimeText}.` : "The containment decision tree was not completed for this incident."}</p>
    <p>${pb ? `The <strong>${esc(pb.name)}</strong> playbook was used to guide the response.` : "No specific playbook was selected for this incident."} ${deadlineSentence}</p>
    <p>Incident status at report generation: <strong>${inc.status === "active" ? "ACTIVE" : "CLOSED"}</strong>${inc.closedAt ? ` (closed ${new Date(inc.closedAt).toLocaleString()}, total duration ${formatDuration(new Date(inc.closedAt) - new Date(inc.createdAt))})` : ""}.</p>
  `;
}

function exportIncidentReport() {
  const inc = activeIncident();
  const dateStr = new Date().toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" });
  const nowStr = new Date().toLocaleString();
  const deadlineStatuses = computeDeadlineStatuses(inc);

  const deadlineRows = deadlineStatuses.map(s => {
    let statusHtml;
    if (!s.markedAt) statusHtml = `<span class="status-pending">Not triggered</span>`;
    else if (s.state === "met") statusHtml = `<span class="status-met">Reported on time — submitted ${new Date(s.reportedAt).toLocaleString()} (due ${s.deadline.toLocaleString()})</span>`;
    else if (s.state === "late") statusHtml = `<span class="status-missed">Reported late — submitted ${new Date(s.reportedAt).toLocaleString()}, ${esc(s.remainingText.replace(/^Reported /, ""))} after the deadline of ${s.deadline.toLocaleString()}</span>`;
    else if (s.state === "missed") statusHtml = `<span class="status-missed">OVERDUE — no report recorded; deadline was ${s.deadline.toLocaleString()}</span>`;
    else statusHtml = `<span class="status-pending">Running — ${s.remainingText} remaining, due ${s.deadline.toLocaleString()}; no report recorded yet</span>`;
    return `<tr><td>${esc(s.def.label)}</td><td>${s.markedAt ? new Date(s.markedAt).toLocaleString() : "—"}</td><td>${statusHtml}</td><td>${esc(s.def.sourceNote)}</td></tr>`;
  }).join("");

  const treeRows = inc.decisionTree.path.map(step => `
    <tr><td>${new Date(step.timestamp).toLocaleString()}</td><td>${esc(step.question)}</td><td>${step.answer.toUpperCase()}</td></tr>
  `).join("");

  let outcomeHtml = "";
  if (inc.decisionTree.outcome) {
    const o = CONTAINMENT_TREE.outcomes[inc.decisionTree.outcome];
    outcomeHtml = `<p><strong>Containment Decision:</strong> ${esc(o.label)} (Severity: ${esc(o.severity)})</p><p>${esc(o.description)}</p>`;
  }

  let playbookHtml = "<p class='note'>No playbook selected for this incident.</p>";
  if (inc.selectedPlaybookId) {
    const pb = PLAYBOOKS.find(p => p.id === inc.selectedPlaybookId);
    const groups = [["First Actions", pb.firstActions, "firstActions"], ["Containment", pb.containment, "containment"],
      ["Eradication", pb.eradication, "eradication"], ["Recovery", pb.recovery, "recovery"]];
    let groupsHtml = "";
    groups.forEach(([label, items, groupKey]) => {
      const rows = items.map((text, i) => {
        const key = `${pb.id}-${groupKey}-${i}`;
        const entry = inc.playbookChecklist[key];
        const status = entry && entry.checked ? `<span class="status-met">✓ ${new Date(entry.timestamp).toLocaleString()}</span>` : `<span class="status-pending">Not completed</span>`;
        return `<tr><td>${esc(text)}</td><td>${status}</td></tr>`;
      }).join("");
      groupsHtml += `<h3>${label}</h3><table class="report-table"><tr><th>Step</th><th>Status</th></tr>${rows}</table>`;
    });
    playbookHtml = `<p><strong>Playbook:</strong> ${esc(pb.name)} (Trigger: ${esc(pb.trigger)})</p><p><strong>Owner:</strong> ${esc(pb.owner)}</p>${groupsHtml}`;
  }

  const followUpRows = inc.postIncident.followUps.map(fu => `
    <tr><td>${esc(fu.action)}</td><td>${esc(fu.owner)}</td><td>${esc(fu.dueDate)}</td><td>${esc(fu.status)}</td></tr>
  `).join("");

  const logRows = inc.log.map(entry => `<tr><td>${new Date(entry.timestamp).toLocaleString()}</td><td>${esc(entry.text)}</td></tr>`).join("");

  const decisionTimeVal = inc.decisionTree.resolvedAt ? formatDuration(new Date(inc.decisionTree.resolvedAt) - new Date(inc.createdAt)) : "—";
  const elapsedVal = formatDuration((inc.closedAt ? new Date(inc.closedAt) : new Date()) - new Date(inc.createdAt));

  const html = `
  <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
  <head><meta charset="utf-8"><title>OT Incident Record</title>
  <!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View></w:WordDocument></xml><![endif]-->
  <style>${REPORT_CSS}</style></head>
  <body>
    <div class="cover">
      <div class="company">SALE FISH MARKETING AND CONSULTING</div>
      <div class="tagline">OT Cybersecurity Practice</div>
      <div class="title">OT Incident Record</div>
      <p style="margin-top:30pt; font-size:13pt; font-weight:bold;">${esc(inc.name || "Unnamed Incident")}</p>
      <p style="font-size:11pt; color:#595959;">Report generated: ${esc(nowStr)}</p>
    </div>

    <div class="page-break"></div>
    <h1>Executive Summary</h1>
    <div style="margin:10pt 0 14pt 0;">
      <div class="kpi-box"><div class="val">${inc.status === "active" ? "ACTIVE" : "CLOSED"}</div><div class="lbl">Status</div></div>
      <div class="kpi-box"><div class="val">${decisionTimeVal}</div><div class="lbl">Time to Containment Decision</div></div>
      <div class="kpi-box"><div class="val">${elapsedVal}</div><div class="lbl">Total Duration</div></div>
    </div>
    ${buildExecSummary(inc, deadlineStatuses)}

    <table class="meta-table" style="margin-top:10pt;">
      <tr><td class="meta-label">Incident Commander:</td><td>${esc(inc.roles.incidentCommander || "—")}</td><td class="meta-label">Safety Officer:</td><td>${esc(inc.roles.safetyOfficer || "—")}</td></tr>
      <tr><td class="meta-label">Security Lead:</td><td>${esc(inc.roles.securityLead || "—")}</td><td class="meta-label">Identified:</td><td>${new Date(inc.createdAt).toLocaleString()}</td></tr>
    </table>
    <p>${esc(inc.description || "No description provided.")}</p>

    <h2>Regulatory Reporting Deadline Status</h2>
    ${deadlineRows ? `<table class="report-table"><tr><th>Requirement</th><th>Clock Started</th><th>Status</th><th>Source</th></tr>${deadlineRows}</table>`
      : "<p class='note'>No regulatory reporting applicability was selected for this incident.</p>"}
    <p class="note">This tool tracks your internal clock against the deadline you are responsible for meeting — it does not submit reports on your behalf. Confirm current requirements against the source before a real regulatory determination.</p>

    <div class="page-break"></div>
    <h1>Containment Decision</h1>
    ${treeRows ? `<table class="report-table"><tr><th>Time</th><th>Question</th><th>Answer</th></tr>${treeRows}</table>` : "<p class='note'>Decision tree not completed for this incident.</p>"}
    ${outcomeHtml}

    <div class="page-break"></div>
    <h1>Playbook &amp; Response Actions</h1>
    ${playbookHtml}

    <div class="page-break"></div>
    <h1>Post-Incident Review</h1>
    <h3>Root Cause</h3>
    <p>${esc(inc.postIncident.rootCause) || "<span class='note'>Not documented.</span>"}</p>
    <h3>Lessons Learned</h3>
    <p>${esc(inc.postIncident.lessonsLearned) || "<span class='note'>Not documented.</span>"}</p>
    <h3>Follow-Up Actions</h3>
    ${followUpRows ? `<table class="report-table"><tr><th>Action</th><th>Owner</th><th>Due Date</th><th>Status</th></tr>${followUpRows}</table>` : "<p class='note'>No follow-up actions recorded.</p>"}

    <div class="page-break"></div>
    <h1>Full Timestamped Log</h1>
    <table class="report-table"><tr><th>Time</th><th>Event</th></tr>${logRows}</table>

    <h2>Approval</h2>
    <table class="approval-table">
      <tr><td style="width:33%;">${esc(inc.roles.incidentCommander)}</td><td style="width:33%;"></td><td style="width:33%;">${esc(dateStr)}</td></tr>
      <tr><td class="al">Incident Commander</td><td class="al">Reviewed By</td><td class="al">Date</td></tr>
    </table>

    <div class="page-break"></div>
    <h1>Methodology Note</h1>
    <p>This record was generated by the Sale Fish Marketing and Consulting OT Incident Response Companion tool, using the containment decision logic and playbook library derived from the companion OT Cybersecurity Technical Reference document (Section 7). Regulatory deadline tracking reflects the tool's own understanding of current NERC CIP-008-6 and TSA Security Directive requirements as of the version date below and does not constitute legal or regulatory advice — confirm applicable requirements with your compliance function.</p>
    <p class="note">Playbook library v${PLAYBOOK_VERSION} (${PLAYBOOK_DATE}) · Deadline data v${DEADLINES_VERSION} (${DEADLINES_DATE})</p>
  </body></html>`;

  const blob = new Blob(["\ufeff", html], { type: "application/msword" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = `IR_Record_${safeName(inc.name || inc.id)}_${new Date().toISOString().slice(0,10)}.doc`;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
