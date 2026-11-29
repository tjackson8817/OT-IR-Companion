/* =====================================================================
   OT Incident Response Companion — Application Logic
   Sale Fish Marketing and Consulting
   ===================================================================== */

const STORAGE_KEY = "otIrCompanion_v2";

const portfolio = { incidents: {}, activeId: null };
let tickInterval = null;
let currentTreeNodeId = null;
let deadlineAlertState = {}; // incidentId -> { [deadlineKey]: lastState } to detect transitions
let alertsEnabled = false;
let titleFlashInterval = null;
const ORIGINAL_TITLE = document.title;

function newIncident() {
  const id = "inc_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7);
  const now = new Date().toISOString();
  return {
    id, name: "", description: "",
    createdAt: now, status: "active", closedAt: null,
    intakeComplete: false,
    roles: { incidentCommander: "", safetyOfficer: "", securityLead: "" },
    applicability: { nerc: false, tsa: false },
    // markedAt = when the clock started; reportedAt = when you recorded that the report was submitted
    deadlines: {
      NERC_REPORTABLE: { markedAt: null, reportedAt: null },
      NERC_ATTEMPTED: { markedAt: null, reportedAt: null },
      TSA_PIPELINE: { markedAt: null, reportedAt: null },
    },
    decisionTree: { path: [], outcome: null, resolvedAt: null },
    selectedPlaybookId: null,
    playbookSelectedAt: null,
    playbookChecklist: {},
    postIncident: { rootCause: "", lessonsLearned: "", followUps: [] },
    log: [{ timestamp: now, text: "Incident record created." }],
  };
}

function savePortfolio() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(portfolio)); } catch (e) {}
}
function loadPortfolio() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      portfolio.incidents = {};
      Object.values(parsed.incidents || {}).forEach(r => {
        const inc = normalizeIncident(r);
        if (inc && inc.intakeComplete) portfolio.incidents[inc.id] = inc; // drop abandoned intake drafts
      });
      portfolio.activeId = null;
    }
  } catch (e) {}
}
function activeIncident() { return portfolio.incidents[portfolio.activeId]; }

/* Fill in missing fields and drop references the current library doesn't know,
   so older, imported or hand-edited records can't break the app. */
function normalizeIncident(raw) {
  if (!raw || typeof raw !== "object" || !raw.id) return null;
  const base = newIncident();
  const inc = Object.assign(base, raw);
  inc.id = String(raw.id);
  if (!inc.createdAt || isNaN(new Date(inc.createdAt))) inc.createdAt = new Date().toISOString();
  if (inc.status !== "closed") { inc.status = "active"; inc.closedAt = null; }
  // Records from v1.0 have no intakeComplete flag; treat any named or logged record as started
  if (raw.intakeComplete === undefined) inc.intakeComplete = !!(raw.name || (Array.isArray(raw.log) && raw.log.length > 1));
  inc.roles = Object.assign({ incidentCommander: "", safetyOfficer: "", securityLead: "" }, raw.roles || {});
  inc.applicability = Object.assign({ nerc: false, tsa: false }, raw.applicability || {});
  const dl = {};
  ["NERC_REPORTABLE", "NERC_ATTEMPTED", "TSA_PIPELINE"].forEach(k => {
    const d = (raw.deadlines && raw.deadlines[k]) || {};
    dl[k] = { markedAt: d.markedAt || null, reportedAt: d.reportedAt || null };
  });
  inc.deadlines = dl;
  const dt = raw.decisionTree || {};
  inc.decisionTree = {
    path: Array.isArray(dt.path) ? dt.path : [],
    outcome: CONTAINMENT_TREE.outcomes[dt.outcome] ? dt.outcome : null,
    resolvedAt: CONTAINMENT_TREE.outcomes[dt.outcome] ? (dt.resolvedAt || null) : null,
  };
  if (!PLAYBOOKS.find(p => p.id === inc.selectedPlaybookId)) { inc.selectedPlaybookId = null; inc.playbookSelectedAt = null; }
  if (!inc.playbookChecklist || typeof inc.playbookChecklist !== "object") inc.playbookChecklist = {};
  const pi = raw.postIncident || {};
  inc.postIncident = { rootCause: pi.rootCause || "", lessonsLearned: pi.lessonsLearned || "", followUps: Array.isArray(pi.followUps) ? pi.followUps : [] };
  if (!Array.isArray(inc.log) || !inc.log.length) inc.log = [{ timestamp: inc.createdAt, text: "Incident record created." }];
  return inc;
}

function logEvent(incident, text) {
  incident.log.push({ timestamp: new Date().toISOString(), text });
}

/* ---------------- Screen navigation ---------------- */
function showScreen(name) {
  document.querySelectorAll(".screen").forEach(el => el.classList.remove("active"));
  document.getElementById("screen-" + name).classList.add("active");
  document.getElementById("deadline-strip").style.display = (name === "workspace") ? "flex" : "none";
  if (name !== "workspace") stopTitleFlash();
}

/* ================= DASHBOARD ================= */
function renderDashboard() {
  const tbody = document.getElementById("dashboard-table-body");
  tbody.innerHTML = "";
  const ids = Object.keys(portfolio.incidents).sort((a, b) =>
    new Date(portfolio.incidents[b].createdAt) - new Date(portfolio.incidents[a].createdAt));

  ids.forEach(id => {
    const inc = portfolio.incidents[id];
    const tr = document.createElement("tr");
    const worst = worstDeadlineStatus(inc);
    tr.innerHTML = `
      <td>${esc(inc.name || "(unnamed incident)")}</td>
      <td>${inc.status === "active" ? '<span class="risk-badge active">ACTIVE</span>' : '<span class="risk-badge closed">CLOSED</span>'}</td>
      <td>${new Date(inc.createdAt).toLocaleString()}</td>
      <td>${worst ? `<span class="risk-badge ${worst.badgeClass}">${worst.text}</span>` : '<span style="color:var(--text-muted);">—</span>'}</td>
      <td style="white-space:nowrap;">
        <button class="btn btn-ghost btn-sm" data-action="open" data-id="${escAttr(id)}">Open</button>
        <button class="btn btn-ghost btn-sm" data-action="delete" data-id="${escAttr(id)}">Delete</button>
      </td>
    `;
    tbody.appendChild(tr);
  });
  document.getElementById("dashboard-empty-note").style.display = ids.length ? "none" : "block";

  tbody.querySelectorAll('[data-action="open"]').forEach(btn => btn.addEventListener("click", () => openIncident(btn.dataset.id)));
  tbody.querySelectorAll('[data-action="delete"]').forEach(btn => btn.addEventListener("click", () => deleteIncident(btn.dataset.id)));

  renderProgramMetrics();
}

function worstDeadlineStatus(inc) {
  const statuses = computeDeadlineStatuses(inc).filter(s => s.applicable && s.markedAt);
  if (!statuses.length) return null;
  const missed = statuses.find(s => s.state === "missed");
  if (missed) return { badgeClass: "critical", text: `${missed.def.label.split("—")[0].trim()}: OVERDUE` };
  const late = statuses.find(s => s.state === "late");
  if (late) return { badgeClass: "high", text: `${late.def.label.split("—")[0].trim()}: REPORTED LATE` };
  const danger = statuses.find(s => s.state === "danger");
  if (danger) return { badgeClass: "high", text: `${danger.def.label.split("—")[0].trim()}: ${danger.remainingText}` };
  const warn = statuses.find(s => s.state === "warn");
  if (warn) return { badgeClass: "medium", text: `${warn.def.label.split("—")[0].trim()}: ${warn.remainingText}` };
  if (statuses.every(s => s.state === "met")) return { badgeClass: "closed", text: "All reports filed on time" };
  return { badgeClass: "closed", text: "Deadlines OK" };
}

/* ---------------- Program Metrics (item #9) ---------------- */
function renderProgramMetrics() {
  const incidents = Object.values(portfolio.incidents);
  const el = document.getElementById("program-metrics");
  // Program-level figures need at least two incidents to mean anything
  if (incidents.length < 2) { el.innerHTML = ""; return; }

  const withDecision = incidents.filter(i => i.decisionTree.resolvedAt);
  const avgDecisionMs = withDecision.length
    ? withDecision.reduce((sum, i) => sum + (new Date(i.decisionTree.resolvedAt) - new Date(i.createdAt)), 0) / withDecision.length
    : null;

  const severityCounts = {};
  withDecision.forEach(i => {
    const sev = CONTAINMENT_TREE.outcomes[i.decisionTree.outcome].severity;
    severityCounts[sev] = (severityCounts[sev] || 0) + 1;
  });

  // Compliance counts deadlines that are decided: reported (on time or late) or overdue.
  // Clocks still running with no report yet are left out until they resolve.
  let deadlineTotal = 0, deadlineMet = 0, deadlineMissed = 0;
  incidents.forEach(i => {
    computeDeadlineStatuses(i).forEach(s => {
      if (!s.markedAt || !["met", "late", "missed"].includes(s.state)) return;
      deadlineTotal++;
      if (s.state === "met") deadlineMet++; else deadlineMissed++;
    });
  });

  const playbookCounts = {};
  incidents.forEach(i => {
    if (i.selectedPlaybookId) {
      const pb = PLAYBOOKS.find(p => p.id === i.selectedPlaybookId);
      if (pb) playbookCounts[pb.name] = (playbookCounts[pb.name] || 0) + 1;
    }
  });
  const topPlaybook = Object.entries(playbookCounts).sort((a, b) => b[1] - a[1])[0];

  el.innerHTML = `
    <div class="panel">
      <div class="panel-header"><div><span class="panel-eyebrow">Program Metrics</span><h2>Across All Incidents (${incidents.length})</h2></div></div>
      <div class="kpi-row">
        <div class="kpi-card"><div class="kpi-label">Avg. Time to Containment Decision</div><div class="kpi-value cyan">${avgDecisionMs !== null ? formatDuration(avgDecisionMs) : "—"}</div></div>
        <div class="kpi-card"><div class="kpi-label">Deadline Compliance</div><div class="kpi-value ${deadlineMissed > 0 ? 'red' : 'green'}">${deadlineTotal ? Math.round((deadlineMet / deadlineTotal) * 100) + "%" : "—"}</div><div class="kpi-label">${deadlineMet}/${deadlineTotal} reported on time</div></div>
        <div class="kpi-card"><div class="kpi-label">Most Common Playbook</div><div class="kpi-value" style="font-size:15px;">${topPlaybook ? esc(topPlaybook[0]) + ` (${topPlaybook[1]})` : "—"}</div></div>
        <div class="kpi-card"><div class="kpi-label">By Severity</div><div class="kpi-value" style="font-size:13px;">${Object.entries(severityCounts).map(([s,c]) => `${esc(s)}: ${c}`).join(" · ") || "—"}</div></div>
      </div>
    </div>
  `;
}

function openIncident(id) {
  if (!portfolio.incidents[id]) return;
  portfolio.activeId = id;
  savePortfolio();
  if (!portfolio.incidents[id].intakeComplete) { renderIntake(); showScreen("intake"); return; }
  showScreen("workspace");
  renderWorkspace();
  startTicking();
}

function deleteIncident(id) {
  if (!confirm("Delete this incident record permanently? This cannot be undone.")) return;
  delete portfolio.incidents[id];
  if (portfolio.activeId === id) portfolio.activeId = null;
  savePortfolio();
  renderDashboard();
}

/* ================= NEW INCIDENT INTAKE ================= */
function openNewIncidentIntake() {
  const inc = newIncident();
  portfolio.incidents[inc.id] = inc;
  portfolio.activeId = inc.id;
  savePortfolio();
  renderIntake();
  showScreen("intake");
}

function renderIntake() {
  const inc = activeIncident();
  document.getElementById("input-incident-name").value = inc.name;
  document.getElementById("input-incident-desc").value = inc.description;
  document.getElementById("input-ic").value = inc.roles.incidentCommander;
  document.getElementById("input-safety-officer").value = inc.roles.safetyOfficer;
  document.getElementById("input-security-lead").value = inc.roles.securityLead;
  document.getElementById("check-nerc").checked = inc.applicability.nerc;
  document.getElementById("check-tsa").checked = inc.applicability.tsa;
}

function commitIntakeAndStart() {
  const inc = activeIncident();
  inc.name = document.getElementById("input-incident-name").value.trim();
  inc.description = document.getElementById("input-incident-desc").value.trim();
  inc.roles.incidentCommander = document.getElementById("input-ic").value.trim();
  inc.roles.safetyOfficer = document.getElementById("input-safety-officer").value.trim();
  inc.roles.securityLead = document.getElementById("input-security-lead").value.trim();
  inc.applicability.nerc = document.getElementById("check-nerc").checked;
  inc.applicability.tsa = document.getElementById("check-tsa").checked;

  if (!inc.name) { alert("Give the incident a short name first."); return; }
  if (inc.applicability.tsa && !inc.deadlines.TSA_PIPELINE.markedAt) {
    inc.deadlines.TSA_PIPELINE.markedAt = inc.createdAt;
    logEvent(inc, `TSA Pipeline reporting clock started automatically at incident identification (${DEADLINE_DEFINITIONS.TSA_PIPELINE.hours}-hour deadline).`);
  }
  inc.intakeComplete = true;
  logEvent(inc, `Incident intake completed: "${inc.name || "(unnamed)"}"`);
  if (inc.roles.incidentCommander) logEvent(inc, `Incident Commander assigned: ${inc.roles.incidentCommander}`);
  savePortfolio();
  showScreen("workspace");
  renderWorkspace();
  startTicking();
}

/* ================= WORKSPACE ================= */
function renderWorkspace() {
  const inc = activeIncident();
  document.getElementById("ws-title").textContent = inc.name || "(unnamed incident)";
  document.getElementById("ws-desc").textContent = inc.description || "";
  document.getElementById("ws-status-badge").innerHTML = inc.status === "active"
    ? '<span class="risk-badge active">ACTIVE</span>' : '<span class="risk-badge closed">CLOSED</span>';

  const roleParts = [];
  if (inc.roles.incidentCommander) roleParts.push(`IC: ${inc.roles.incidentCommander}`);
  if (inc.roles.safetyOfficer) roleParts.push(`Safety: ${inc.roles.safetyOfficer}`);
  if (inc.roles.securityLead) roleParts.push(`Security: ${inc.roles.securityLead}`);
  document.getElementById("ws-roles").textContent = roleParts.join("  ·  ");

  document.getElementById("btn-mark-nerc-reportable").style.display =
    (inc.applicability.nerc && !inc.deadlines.NERC_REPORTABLE.markedAt) ? "inline-block" : "none";
  document.getElementById("btn-mark-nerc-attempted").style.display =
    (inc.applicability.nerc && !inc.deadlines.NERC_ATTEMPTED.markedAt) ? "inline-block" : "none";
  document.getElementById("btn-close-incident").textContent = inc.status === "active" ? "Close Incident" : "Reopen Incident";

  renderDeadlineStrip();
  renderTreeTab();
  renderPlaybookTab();
  renderPostIncidentTab();
  renderLogTab();
}

function markNercReportable() {
  const inc = activeIncident();
  inc.deadlines.NERC_REPORTABLE.markedAt = new Date().toISOString();
  logEvent(inc, "Marked as NERC CIP-008 Reportable Cyber Security Incident — 1-hour E-ISAC/CISA notification clock started.");
  savePortfolio();
  renderWorkspace();
}
function markNercAttempted() {
  const inc = activeIncident();
  inc.deadlines.NERC_ATTEMPTED.markedAt = new Date().toISOString();
  logEvent(inc, "Marked as NERC CIP-008 Attempted Compromise — end-of-next-calendar-day notification clock started.");
  savePortfolio();
  renderWorkspace();
}
/* Record that a regulatory report was submitted. The time defaults to now and can be
   corrected (e.g. when logging a report that was filed a little earlier). */
function markReported(key) {
  const inc = activeIncident();
  const def = DEADLINE_DEFINITIONS[key];
  const d = inc.deadlines[key];
  if (!d.markedAt) return;
  const pad = n => String(n).padStart(2, "0");
  const n = new Date();
  const dflt = `${n.getFullYear()}-${pad(n.getMonth() + 1)}-${pad(n.getDate())} ${pad(n.getHours())}:${pad(n.getMinutes())}`;
  const input = prompt(`When was the report submitted for:\n${def.label}?\n\nEnter local date and time (YYYY-MM-DD HH:MM).`, dflt);
  if (input === null) return;
  const m = input.trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})[ T](\d{1,2}):(\d{2})$/);
  const when = m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) : null;
  if (!when || isNaN(when)) { alert("Couldn't read that date and time. Use the format YYYY-MM-DD HH:MM."); return; }
  if (when > new Date(Date.now() + 60000)) { alert("The report time can't be in the future."); return; }
  if (when < new Date(new Date(d.markedAt).getTime() - 60000)) { alert("The report time can't be before the clock started."); return; }
  // Accepting the suggested time means "now"; never record a time before the clock started
  let rep = input.trim() === dflt ? new Date() : when;
  if (rep < new Date(d.markedAt)) rep = new Date(d.markedAt);
  d.reportedAt = rep.toISOString();
  const st = computeOneDeadline(inc, key);
  logEvent(inc, `Report submitted for ${def.label} at ${rep.toLocaleString()} — ${st.state === "met" ? "on time" : "after the deadline"}.`);
  savePortfolio();
  renderWorkspace();
}

function undoReported(key) {
  const inc = activeIncident();
  const def = DEADLINE_DEFINITIONS[key];
  if (!confirm(`Remove the recorded submission for ${def.label}? The deadline clock will show as running or overdue again.`)) return;
  inc.deadlines[key].reportedAt = null;
  logEvent(inc, `Recorded submission removed for ${def.label}.`);
  savePortfolio();
  renderWorkspace();
}

function toggleCloseIncident() {
  const inc = activeIncident();
  if (inc.status === "active") {
    const open = computeDeadlineStatuses(inc).filter(s => s.markedAt && !s.reportedAt);
    if (open.length && !confirm(`${open.length} reporting deadline(s) have no submission recorded:\n- ${open.map(s => s.def.label).join("\n- ")}\n\nClose the incident anyway? You can still record the submission afterwards.`)) return;
    inc.status = "closed";
    inc.closedAt = new Date().toISOString();
    logEvent(inc, "Incident closed.");
  } else {
    inc.status = "active";
    inc.closedAt = null;
    logEvent(inc, "Incident reopened.");
  }
  savePortfolio();
  renderWorkspace();
}

/* ---------------- Deadline computation & live strip ---------------- */
function computeDeadlineStatuses(inc) {
  const results = [];
  if (inc.applicability.nerc) {
    results.push(computeOneDeadline(inc, "NERC_REPORTABLE"));
    results.push(computeOneDeadline(inc, "NERC_ATTEMPTED"));
  }
  if (inc.applicability.tsa) {
    results.push(computeOneDeadline(inc, "TSA_PIPELINE"));
  }
  return results;
}

function computeOneDeadline(inc, key) {
  const def = DEADLINE_DEFINITIONS[key];
  const markedAt = inc.deadlines[key].markedAt;
  const reportedAt = inc.deadlines[key].reportedAt || null;
  if (!markedAt) {
    return { key, def, applicable: true, markedAt: null, reportedAt: null, state: "pending", remainingText: "Not yet triggered" };
  }
  const start = new Date(markedAt);
  let deadline;
  if (key === "NERC_ATTEMPTED") {
    deadline = new Date(start);
    deadline.setDate(deadline.getDate() + 1);
    deadline.setHours(23, 59, 59, 999);
  } else {
    deadline = new Date(start.getTime() + def.hours * 3600 * 1000);
  }
  // Once a submission is recorded the clock stops: on time ("met") or after the deadline ("late")
  if (reportedAt) {
    const rep = new Date(reportedAt);
    const onTime = rep <= deadline;
    return {
      key, def, applicable: true, markedAt, reportedAt, deadline, state: onTime ? "met" : "late",
      remainingText: onTime ? "Reported on time" : `Reported ${formatDuration(rep - deadline)} late`,
    };
  }
  const now = new Date();
  const totalMs = deadline - start;
  const remainingMs = deadline - now;
  const fractionRemaining = remainingMs / totalMs;

  let state;
  if (remainingMs <= 0) state = "missed";
  else if (fractionRemaining < 0.10) state = "danger";
  else if (fractionRemaining < 0.30) state = "warn";
  else state = "ok";

  return {
    key, def, applicable: true, markedAt, reportedAt: null, deadline, state,
    remainingText: remainingMs <= 0 ? "OVERDUE — no report recorded" : formatDuration(remainingMs),
  };
}

function formatDuration(ms) {
  const totalSeconds = Math.floor(ms / 1000);
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  if (h > 240) {
    const d = Math.floor(h / 24);
    return `${d}d ${h % 24}h`;
  }
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function renderDeadlineStrip() {
  const inc = activeIncident();
  const strip = document.getElementById("deadline-strip");
  strip.innerHTML = "";
  const statuses = computeDeadlineStatuses(inc);

  // Elapsed-time chip (item #3) — always shown in the workspace
  const elapsedChip = document.createElement("div");
  elapsedChip.className = "deadline-chip ok";
  // A closed incident shows its total duration instead of a clock that keeps running
  elapsedChip.innerHTML = inc.status === "closed" && inc.closedAt
    ? `<span class="dl-label">Total Duration (Closed)</span><span class="dl-clock">${formatDuration(new Date(inc.closedAt) - new Date(inc.createdAt))}</span>`
    : `<span class="dl-label">Elapsed Since Identification</span><span class="dl-clock">${formatDuration(new Date() - new Date(inc.createdAt))}</span>`;
  strip.appendChild(elapsedChip);

  if (inc.decisionTree.resolvedAt) {
    const decisionChip = document.createElement("div");
    decisionChip.className = "deadline-chip ok";
    decisionChip.innerHTML = `<span class="dl-label">Time to Containment Decision</span><span class="dl-clock">${formatDuration(new Date(inc.decisionTree.resolvedAt) - new Date(inc.createdAt))}</span>`;
    strip.appendChild(decisionChip);
  }

  if (!statuses.length) {
    const none = document.createElement("span");
    none.style.cssText = "color:var(--text-muted); font-size:12px; padding:8px 0;";
    none.textContent = "No regulatory reporting applicability selected for this incident.";
    strip.appendChild(none);
  }

  statuses.forEach(s => {
    const chip = document.createElement("div");
    const cls = !s.markedAt ? "pending" : s.state === "met" ? "ok" : s.state === "late" ? "missed" : s.state;
    chip.className = "deadline-chip " + cls;
    const action = !s.markedAt ? "" : s.reportedAt
      ? `<button class="dl-action" data-undo="${s.key}" title="Remove the recorded submission">Undo</button>`
      : `<button class="dl-action" data-report="${s.key}">Mark Reported</button>`;
    chip.innerHTML = `<span class="dl-label">${esc(s.def.label)}</span><span class="dl-clock">${s.markedAt ? esc(s.remainingText) : "Not triggered"}</span>${action}`;
    const rb = chip.querySelector("[data-report]"); if (rb) rb.addEventListener("click", () => markReported(s.key));
    const ub = chip.querySelector("[data-undo]"); if (ub) ub.addEventListener("click", () => undoReported(s.key));
    strip.appendChild(chip);
  });

  checkDeadlineAlerts(inc, statuses);
}

/* ---------------- Alerts: tab-title flash + audio beep (item #4) ---------------- */
function checkDeadlineAlerts(inc, statuses) {
  if (!alertsEnabled) return;
  const prevStates = deadlineAlertState[inc.id] || {};
  let anyDanger = false;
  statuses.forEach(s => {
    if (!s.markedAt || s.reportedAt) return;
    if (s.state === "danger" || s.state === "missed") anyDanger = true;
    const prev = prevStates[s.key];
    if (prev !== s.state && (s.state === "danger" || s.state === "missed")) {
      playAlertBeep();
      if (window.Notification && Notification.permission === "granted") {
        new Notification("OT IR Companion — Deadline Alert", {
          body: `${s.def.label}: ${s.state === "missed" ? "deadline has passed" : s.remainingText + " remaining"}`,
        });
      }
    }
    prevStates[s.key] = s.state;
  });
  deadlineAlertState[inc.id] = prevStates;

  if (anyDanger) startTitleFlash(); else stopTitleFlash();
}

function playAlertBeep() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = 880;
    osc.connect(gain);
    gain.connect(ctx.destination);
    gain.gain.setValueAtTime(0.001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.3, ctx.currentTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4);
    osc.start();
    osc.stop(ctx.currentTime + 0.45);
  } catch (e) { /* audio not available */ }
}

function startTitleFlash() {
  if (titleFlashInterval) return;
  let on = false;
  titleFlashInterval = setInterval(() => {
    document.title = on ? ORIGINAL_TITLE : "⚠ DEADLINE — " + ORIGINAL_TITLE;
    on = !on;
  }, 1000);
}
function stopTitleFlash() {
  if (titleFlashInterval) { clearInterval(titleFlashInterval); titleFlashInterval = null; }
  document.title = ORIGINAL_TITLE;
}

function enableAlerts() {
  alertsEnabled = true;
  if (window.Notification && Notification.permission === "default") {
    Notification.requestPermission();
  }
  document.getElementById("btn-enable-alerts").textContent = "Deadline Alerts: ON";
  document.getElementById("btn-enable-alerts").disabled = true;
}

function startTicking() {
  if (tickInterval) clearInterval(tickInterval);
  tickInterval = setInterval(() => {
    if (document.getElementById("screen-workspace").classList.contains("active")) {
      renderDeadlineStrip();
    }
  }, 1000);
}

/* ================= DECISION TREE TAB ================= */
function renderTreeTab() {
  const inc = activeIncident();
  const container = document.getElementById("tree-container");
  container.innerHTML = "";

  if (inc.decisionTree.outcome) {
    const outcome = CONTAINMENT_TREE.outcomes[inc.decisionTree.outcome];
    const box = document.createElement("div");
    box.className = "outcome-box " + outcome.color;
    box.innerHTML = `
      <div class="oc-label">${esc(outcome.label)}</div>
      <div class="oc-severity">Severity: ${esc(outcome.severity)}</div>
      <div class="oc-desc">${esc(outcome.description)}</div>
    `;
    container.appendChild(box);

    const pathDiv = document.createElement("div");
    pathDiv.style.marginTop = "20px";
    pathDiv.innerHTML = "<h3 style='font-size:13px; text-transform:uppercase; color:var(--text-muted);'>Decision Path</h3>";
    inc.decisionTree.path.forEach(step => {
      const p = document.createElement("div");
      p.style.cssText = "font-size:13px; color:var(--text-secondary); margin-bottom:4px;";
      p.textContent = `${new Date(step.timestamp).toLocaleTimeString()} — ${step.question} → ${step.answer.toUpperCase()}`;
      pathDiv.appendChild(p);
    });
    container.appendChild(pathDiv);

    const convDiv = document.createElement("div");
    convDiv.className = "checklist-group";
    convDiv.style.marginTop = "20px";
    convDiv.innerHTML = "<h3>Required Next Steps (All Paths)</h3>";
    CONTAINMENT_TREE.convergence.forEach((text, i) => {
      const key = "convergence-" + i;
      const checked = inc.playbookChecklist[key] && inc.playbookChecklist[key].checked;
      const item = document.createElement("div");
      item.className = "checklist-item" + (checked ? " checked" : "");
      item.innerHTML = `
        <input type="checkbox" id="${key}" ${checked ? "checked" : ""}>
        <label for="${key}">${esc(text)}</label>
        <span class="item-timestamp">${checked ? new Date(inc.playbookChecklist[key].timestamp).toLocaleTimeString() : ""}</span>
      `;
      convDiv.appendChild(item);
      item.querySelector("input").addEventListener("change", (e) => toggleChecklistItem(key, text, e.target.checked));
    });
    container.appendChild(convDiv);

    if (outcome.suggestedPlaybookId) {
      const pb = PLAYBOOKS.find(p => p.id === outcome.suggestedPlaybookId);
      const suggest = document.createElement("div");
      suggest.className = "note-box danger";
      suggest.style.marginTop = "16px";
      suggest.innerHTML = `Suggested playbook based on this outcome: <strong>${esc(pb.name)}</strong>. <a href="#" id="link-goto-suggested-playbook">Go to Playbook tab &rarr;</a>`;
      container.appendChild(suggest);
      suggest.querySelector("#link-goto-suggested-playbook").addEventListener("click", (e) => {
        e.preventDefault();
        document.querySelector('.tab-btn[data-tab="playbook"]').click();
      });
    }

    const resetBtn = document.createElement("button");
    resetBtn.className = "btn btn-secondary";
    resetBtn.style.marginTop = "16px";
    resetBtn.textContent = "Restart Decision Tree";
    resetBtn.onclick = () => {
      if (confirm("Restart the containment decision tree for this incident? The prior path stays in the log.")) {
        inc.decisionTree = { path: [], outcome: null, resolvedAt: null };
        logEvent(inc, "Containment decision tree restarted.");
        savePortfolio();
        renderTreeTab();
        renderLogTab();
      }
    };
    container.appendChild(resetBtn);
    return;
  }

  const nodeId = currentTreeNodeId || CONTAINMENT_TREE.start;
  currentTreeNodeId = nodeId;
  const node = CONTAINMENT_TREE.nodes[nodeId];

  const progress = document.createElement("div");
  progress.className = "tree-progress";
  const totalSteps = 3;
  for (let i = 0; i < totalSteps; i++) {
    const dot = document.createElement("div");
    dot.className = "dot" + (i < inc.decisionTree.path.length ? " done" : "");
    progress.appendChild(dot);
  }
  container.appendChild(progress);

  const qDiv = document.createElement("div");
  qDiv.className = "tree-question";
  qDiv.innerHTML = `
    <h2>${esc(node.question)}</h2>
    <div class="help">${esc(node.help)}</div>
    <div class="tree-choice-row">
      <button class="tree-choice-btn yes" data-answer="yes">YES</button>
      <button class="tree-choice-btn no" data-answer="no">NO</button>
    </div>
  `;
  container.appendChild(qDiv);

  qDiv.querySelectorAll(".tree-choice-btn").forEach(btn => {
    btn.addEventListener("click", () => answerTreeQuestion(nodeId, btn.dataset.answer));
  });
}

function answerTreeQuestion(nodeId, answer) {
  const inc = activeIncident();
  const node = CONTAINMENT_TREE.nodes[nodeId];
  const branch = node[answer];
  inc.decisionTree.path.push({ nodeId, question: node.question, answer, timestamp: new Date().toISOString() });
  logEvent(inc, `Decision tree: "${node.question}" → ${answer.toUpperCase()}`);

  if (branch.outcome) {
    inc.decisionTree.outcome = branch.outcome;
    inc.decisionTree.resolvedAt = new Date().toISOString();
    const outcome = CONTAINMENT_TREE.outcomes[branch.outcome];
    logEvent(inc, `Containment decision: ${outcome.label} (Severity: ${outcome.severity})`);
    if (outcome.suggestedPlaybookId && !inc.selectedPlaybookId) {
      const pb = PLAYBOOKS.find(p => p.id === outcome.suggestedPlaybookId);
      logEvent(inc, `Suggested playbook based on containment outcome: "${pb.name}"`);
    }
    currentTreeNodeId = null;
  } else {
    currentTreeNodeId = branch.next;
  }
  savePortfolio();
  renderTreeTab();
  renderPlaybookTab();
  renderDeadlineStrip();
  renderLogTab();
}

/* ================= PLAYBOOK TAB (with auto-suggestion, item #1; fallback, item #6) ================= */
function renderPlaybookTab() {
  const inc = activeIncident();
  const container = document.getElementById("playbook-container");
  container.innerHTML = "";

  if (!inc.selectedPlaybookId) {
    let suggestedId = null;
    if (inc.decisionTree.outcome) {
      suggestedId = CONTAINMENT_TREE.outcomes[inc.decisionTree.outcome].suggestedPlaybookId;
    }

    const intro = document.createElement("p");
    intro.style.color = "var(--text-secondary)";
    intro.textContent = "Select the playbook matching what you're observing. Organized by trigger condition — start from what you're seeing, not a playbook name.";
    container.appendChild(intro);

    if (suggestedId) {
      const pb = PLAYBOOKS.find(p => p.id === suggestedId);
      const suggestCard = document.createElement("div");
      suggestCard.className = "panel";
      suggestCard.style.cssText = "cursor:pointer; margin-bottom:16px; border-color:var(--accent-red);";
      suggestCard.innerHTML = `
        <span class="panel-eyebrow">Suggested based on your containment decision</span>
        <div style="font-weight:600; margin-bottom:4px;">${esc(pb.name)} <span class="risk-badge ${riskBadgeClass(pb.initialSeverity)}">${esc(pb.initialSeverity)}</span></div>
        <div style="color:var(--text-secondary); font-size:13px;">${esc(pb.trigger)}</div>
      `;
      suggestCard.addEventListener("click", () => selectPlaybook(pb.id));
      container.appendChild(suggestCard);

      const divider = document.createElement("p");
      divider.style.cssText = "color:var(--text-muted); font-size:12px; text-transform:uppercase; letter-spacing:0.05em; margin:20px 0 10px;";
      divider.textContent = "All playbooks";
      container.appendChild(divider);
    }

    PLAYBOOKS.forEach(pb => {
      if (pb.id === suggestedId) return;
      const card = document.createElement("div");
      card.className = "panel";
      card.style.cssText = "cursor:pointer; margin-bottom:12px;";
      const isFallback = pb.id === "generic-fallback";
      card.innerHTML = `
        <div style="font-weight:600; margin-bottom:4px;">${esc(pb.name)}${isFallback ? "" : ` <span class="risk-badge ${riskBadgeClass(pb.initialSeverity)}">${esc(pb.initialSeverity)}</span>`}</div>
        <div style="color:var(--text-secondary); font-size:13px;">${esc(pb.trigger)}</div>
      `;
      card.addEventListener("click", () => selectPlaybook(pb.id));
      container.appendChild(card);
    });
    return;
  }

  const pb = PLAYBOOKS.find(p => p.id === inc.selectedPlaybookId);
  const header = document.createElement("div");
  header.innerHTML = `
    <span class="panel-eyebrow">${esc(pb.trigger)}</span>
    <h2>${esc(pb.name)}</h2>
    <p style="color:var(--text-secondary);">Owner: ${esc(pb.owner)}</p>
  `;
  container.appendChild(header);

  const changeBtn = document.createElement("button");
  changeBtn.className = "btn btn-ghost btn-sm";
  changeBtn.textContent = "Change playbook";
  changeBtn.onclick = () => {
    if (confirm("Change to a different playbook? Progress on this checklist is kept in the log.")) {
      inc.selectedPlaybookId = null;
      logEvent(inc, `Playbook changed away from "${pb.name}".`);
      savePortfolio();
      renderPlaybookTab();
      renderLogTab();
    }
  };
  container.appendChild(changeBtn);

  const groups = [
    ["First Actions", pb.firstActions, "firstActions"],
    ["Containment", pb.containment, "containment"],
    ["Eradication", pb.eradication, "eradication"],
    ["Recovery", pb.recovery, "recovery"],
  ];
  groups.forEach(([label, items, groupKey]) => {
    const g = document.createElement("div");
    g.className = "checklist-group";
    g.innerHTML = `<h3>${label}</h3>`;
    items.forEach((text, i) => {
      const key = `${pb.id}-${groupKey}-${i}`;
      const checked = inc.playbookChecklist[key] && inc.playbookChecklist[key].checked;
      const item = document.createElement("div");
      item.className = "checklist-item" + (checked ? " checked" : "");
      item.innerHTML = `
        <input type="checkbox" id="${key}" ${checked ? "checked" : ""}>
        <label for="${key}">${esc(text)}</label>
        <span class="item-timestamp">${checked ? new Date(inc.playbookChecklist[key].timestamp).toLocaleTimeString() : ""}</span>
      `;
      g.appendChild(item);
      item.querySelector("input").addEventListener("change", (e) => toggleChecklistItem(key, text, e.target.checked));
    });
    container.appendChild(g);
  });
}

function riskBadgeClass(sev) {
  const s = sev.toLowerCase();
  if (s.includes("critical")) return "critical";
  if (s.includes("high")) return "high";
  return "medium";
}

function selectPlaybook(id) {
  const inc = activeIncident();
  inc.selectedPlaybookId = id;
  inc.playbookSelectedAt = new Date().toISOString();
  const pb = PLAYBOOKS.find(p => p.id === id);
  logEvent(inc, `Playbook selected: "${pb.name}" (trigger: ${pb.trigger})`);
  savePortfolio();
  renderPlaybookTab();
  renderLogTab();
}

function toggleChecklistItem(key, text, checked) {
  const inc = activeIncident();
  if (checked) {
    inc.playbookChecklist[key] = { checked: true, timestamp: new Date().toISOString() };
    logEvent(inc, `Completed: ${text}`);
  } else {
    inc.playbookChecklist[key] = { checked: false, timestamp: null };
    logEvent(inc, `Unchecked: ${text}`);
  }
  savePortfolio();
  renderPlaybookTab();
  renderTreeTab();
  renderLogTab();
}

/* ================= POST-INCIDENT REVIEW TAB (item #5) ================= */
function renderPostIncidentTab() {
  const inc = activeIncident();
  const container = document.getElementById("postincident-container");
  container.innerHTML = "";

  const summaryDiv = document.createElement("div");
  summaryDiv.className = "note-box";
  const decisionTime = inc.decisionTree.resolvedAt ? formatDuration(new Date(inc.decisionTree.resolvedAt) - new Date(inc.createdAt)) : "not yet resolved";
  const closedTime = inc.closedAt ? formatDuration(new Date(inc.closedAt) - new Date(inc.createdAt)) : "incident still active";
  summaryDiv.innerHTML = `<strong>Timeline summary:</strong> Time to containment decision: ${decisionTime}. Total incident duration: ${closedTime}.`;
  container.appendChild(summaryDiv);

  const fieldsDiv = document.createElement("div");
  fieldsDiv.style.marginTop = "16px";
  fieldsDiv.innerHTML = `
    <label class="field">Root Cause
      <textarea id="input-root-cause" rows="3" placeholder="What was the underlying cause, once known?">${esc(inc.postIncident.rootCause)}</textarea>
    </label>
    <label class="field" style="margin-top:14px;">Lessons Learned
      <textarea id="input-lessons-learned" rows="3" placeholder="What should change as a result of this incident?">${esc(inc.postIncident.lessonsLearned)}</textarea>
    </label>
  `;
  container.appendChild(fieldsDiv);

  fieldsDiv.querySelector("#input-root-cause").addEventListener("input", (e) => {
    inc.postIncident.rootCause = e.target.value; savePortfolio();
  });
  fieldsDiv.querySelector("#input-lessons-learned").addEventListener("input", (e) => {
    inc.postIncident.lessonsLearned = e.target.value; savePortfolio();
  });

  const followUpDiv = document.createElement("div");
  followUpDiv.className = "checklist-group";
  followUpDiv.style.marginTop = "20px";
  followUpDiv.innerHTML = "<h3>Follow-Up Actions</h3>";
  const table = document.createElement("div");
  table.className = "table-scroll";
  const tbl = document.createElement("table");
  tbl.className = "data-table";
  tbl.innerHTML = `<thead><tr><th>Action</th><th>Owner</th><th>Due Date</th><th>Status</th><th></th></tr></thead><tbody id="followup-body"></tbody>`;
  table.appendChild(tbl);
  followUpDiv.appendChild(table);

  const addBtn = document.createElement("button");
  addBtn.className = "btn btn-secondary btn-sm";
  addBtn.style.marginTop = "10px";
  addBtn.textContent = "+ Add Follow-Up Action";
  addBtn.onclick = () => {
    inc.postIncident.followUps.push({ action: "", owner: "", dueDate: "", status: "Open" });
    savePortfolio();
    renderPostIncidentTab();
  };
  followUpDiv.appendChild(addBtn);
  container.appendChild(followUpDiv);

  const tbody = tbl.querySelector("#followup-body");
  inc.postIncident.followUps.forEach((fu, i) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td><input type="text" data-field="action" data-i="${i}" value="${escAttr(fu.action)}" style="width:100%; background:var(--bg-panel-raised); border:1px solid var(--border-subtle); color:var(--text-primary); border-radius:4px; padding:5px 7px;"></td>
      <td><input type="text" data-field="owner" data-i="${i}" value="${escAttr(fu.owner)}" style="width:100%; background:var(--bg-panel-raised); border:1px solid var(--border-subtle); color:var(--text-primary); border-radius:4px; padding:5px 7px;"></td>
      <td><input type="text" data-field="dueDate" data-i="${i}" value="${escAttr(fu.dueDate)}" placeholder="YYYY-MM-DD" style="width:100%; background:var(--bg-panel-raised); border:1px solid var(--border-subtle); color:var(--text-primary); border-radius:4px; padding:5px 7px;"></td>
      <td>
        <select data-field="status" data-i="${i}" style="background:var(--bg-panel-raised); border:1px solid var(--border-subtle); color:var(--text-primary); border-radius:4px; padding:5px 7px;">
          <option value="Open" ${fu.status === "Open" ? "selected" : ""}>Open</option>
          <option value="In Progress" ${fu.status === "In Progress" ? "selected" : ""}>In Progress</option>
          <option value="Complete" ${fu.status === "Complete" ? "selected" : ""}>Complete</option>
        </select>
      </td>
      <td><button class="btn btn-ghost btn-sm" data-remove="${i}">Remove</button></td>
    `;
    tbody.appendChild(tr);
  });
  tbody.querySelectorAll("input, select").forEach(el => {
    el.addEventListener("change", (e) => {
      const i = parseInt(e.target.dataset.i, 10);
      const field = e.target.dataset.field;
      inc.postIncident.followUps[i][field] = e.target.value;
      savePortfolio();
    });
  });
  tbody.querySelectorAll("[data-remove]").forEach(btn => {
    btn.addEventListener("click", () => {
      inc.postIncident.followUps.splice(parseInt(btn.dataset.remove, 10), 1);
      savePortfolio();
      renderPostIncidentTab();
    });
  });
}

/* ================= TIMELINE / LOG TAB ================= */
function renderLogTab() {
  const inc = activeIncident();
  const container = document.getElementById("log-container");
  container.innerHTML = "";
  [...inc.log].reverse().forEach(entry => {
    const div = document.createElement("div");
    div.className = "log-entry";
    div.innerHTML = `<span class="log-time">${new Date(entry.timestamp).toLocaleString()}</span><span class="log-text">${esc(entry.text)}</span>`;
    container.appendChild(div);
  });
}

function addManualLogEntry() {
  const input = document.getElementById("input-manual-log");
  const text = input.value.trim();
  if (!text) return;
  const inc = activeIncident();
  logEvent(inc, text);
  input.value = "";
  savePortfolio();
  renderLogTab();
}

/* ================= JSON EXPORT / IMPORT ================= */
function exportIncidentJSON() {
  const inc = activeIncident();
  downloadBlob(JSON.stringify(inc, null, 2), "application/json", `IR_Incident_${safeName(inc.name || inc.id)}.json`);
}
function exportAllJSON() {
  downloadBlob(JSON.stringify(portfolio, null, 2), "application/json", `IR_Companion_AllIncidents_${new Date().toISOString().slice(0,10)}.json`);
}
function importJSONFile(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(reader.result);
      let incoming;
      if (data && data.incidents && typeof data.incidents === "object") incoming = Object.values(data.incidents);
      else if (data && data.id) incoming = [data];
      else { alert("This file doesn't look like a valid incident export."); return; }
      let count = 0;
      incoming.forEach(r => {
        const inc = normalizeIncident(r);
        if (inc && inc.intakeComplete) { portfolio.incidents[inc.id] = inc; count++; }
      });
      if (!count) { alert("No valid incidents were found in this file."); return; }
      savePortfolio();
      renderDashboard();
      alert(`Import complete: ${count} incident(s).`);
    } catch (e) { alert("Could not read this file as valid JSON: " + e.message); }
  };
  reader.readAsText(file);
}

function downloadBlob(content, mime, filename) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
function safeName(s) { return String(s).replace(/[^A-Za-z0-9]+/g, "_").slice(0, 60); }
function esc(str) {
  if (str === null || str === undefined) return "";
  return String(str).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
function escAttr(str) { return esc(str).replace(/"/g, "&quot;"); }

/* ================= APP INIT ================= */
function initApp() {
  loadPortfolio();
  document.getElementById("version-tag").textContent = `Playbook library v${PLAYBOOK_VERSION} · Deadline data v${DEADLINES_VERSION}`;
  renderDashboard();
  showScreen("dashboard");

  document.getElementById("btn-new-incident").addEventListener("click", openNewIncidentIntake);
  document.getElementById("btn-intake-cancel").addEventListener("click", () => {
    // Discard a new incident whose intake was never completed, so no blank record is left behind
    const inc = activeIncident();
    if (inc && !inc.intakeComplete) delete portfolio.incidents[inc.id];
    portfolio.activeId = null;
    savePortfolio();
    showScreen("dashboard");
    renderDashboard();
  });
  document.getElementById("btn-intake-start").addEventListener("click", commitIntakeAndStart);
  ["input-incident-name", "input-incident-desc", "input-ic", "input-safety-officer", "input-security-lead"].forEach(id => {
    document.getElementById(id).addEventListener("input", () => {
      const inc = activeIncident();
      inc.name = document.getElementById("input-incident-name").value;
      inc.description = document.getElementById("input-incident-desc").value;
      inc.roles.incidentCommander = document.getElementById("input-ic").value;
      inc.roles.safetyOfficer = document.getElementById("input-safety-officer").value;
      inc.roles.securityLead = document.getElementById("input-security-lead").value;
      savePortfolio();
    });
  });

  document.getElementById("btn-back-to-dashboard").addEventListener("click", () => {
    if (tickInterval) clearInterval(tickInterval);
    showScreen("dashboard");
    renderDashboard();
  });
  document.getElementById("btn-mark-nerc-reportable").addEventListener("click", markNercReportable);
  document.getElementById("btn-mark-nerc-attempted").addEventListener("click", markNercAttempted);
  document.getElementById("btn-close-incident").addEventListener("click", toggleCloseIncident);
  document.getElementById("btn-export-json").addEventListener("click", exportIncidentJSON);
  document.getElementById("btn-export-report").addEventListener("click", exportIncidentReport);
  document.getElementById("btn-enable-alerts").addEventListener("click", enableAlerts);

  document.getElementById("btn-export-all-json").addEventListener("click", exportAllJSON);
  document.getElementById("btn-import-json").addEventListener("click", () => document.getElementById("file-import").click());
  document.getElementById("file-import").addEventListener("change", (e) => {
    if (e.target.files[0]) importJSONFile(e.target.files[0]);
    e.target.value = "";
  });

  document.getElementById("btn-add-log").addEventListener("click", addManualLogEntry);
  document.getElementById("input-manual-log").addEventListener("keydown", (e) => {
    if (e.key === "Enter") addManualLogEntry();
  });

  document.querySelectorAll(".tab-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".tab-btn").forEach(b => b.classList.remove("active"));
      document.querySelectorAll(".tab-panel").forEach(p => p.classList.remove("active"));
      btn.classList.add("active");
      document.getElementById("tab-" + btn.dataset.tab).classList.add("active");
      // Always refresh the tab's content on switch — prevents any render call
      // elsewhere in the app from leaving a hidden tab stale.
      const refreshers = { tree: renderTreeTab, playbook: renderPlaybookTab, postincident: renderPostIncidentTab, log: renderLogTab };
      const fn = refreshers[btn.dataset.tab];
      if (fn) fn();
    });
  });
}

document.addEventListener("DOMContentLoaded", initApp);
