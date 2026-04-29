/**
 * LearnMark AI — Teacher Panel Logic
 * Handles session management, real-time dashboard, and Socket.IO events.
 */

const socket = io();
let currentSessionId = null;
let timerInterval = null;
let totalWindowSeconds = 0;

// ─── Session Controls ──────────────────────────────────────

async function startSession() {
  const mins = document.getElementById('window-duration').value;
  const res = await apiPost('/session/start', { windowMinutes: Number(mins) });
  if (res.success) {
    currentSessionId = res.session.id;
    totalWindowSeconds = res.session.windowSeconds;
    activateUI(res.session);
    loadRiskAnalysis(); // AI Prediction
    showNotification(`Session started — ${mins} minute window`, 'success');
  } else {
    showNotification(res.error || 'Failed to start session', 'error');
  }
}

async function endSession() {
  const res = await apiPost('/session/end', {});
  if (res.success) {
    deactivateUI();
    showNotification('Session ended', 'info');
  }
}

async function exportCSV() {
  if (!currentSessionId) return;
  window.open(`/api/export/${currentSessionId}`, '_blank');
}

// ─── UI State Management ───────────────────────────────────

function activateUI(session) {
  document.getElementById('btn-start-session').style.display = 'none';
  document.getElementById('btn-end-session').style.display = '';
  document.getElementById('btn-export').style.display = '';
  document.getElementById('window-duration').disabled = true;
  document.getElementById('timer-section').style.display = '';
  document.getElementById('live-badge').style.display = '';

  const banner = document.getElementById('session-banner');
  banner.className = 'session-banner active';
  document.getElementById('session-status-text').textContent = 'Session Active';
  document.getElementById('session-id-display').textContent = `ID: ${session.id.slice(0, 8)}`;

  // Clear table
  document.getElementById('entries-body').innerHTML =
    '<tr><td colspan="7"><div class="empty-state"><div class="empty-icon">⏳</div><p>Waiting for students...</p></div></td></tr>';

  startTimer(session.windowSeconds || session.remainingSeconds);
  updateStats(session.stats || { total: 0, genuine: 0, suspicious: 0, invalid: 0 });
  
  document.getElementById('risk-heatmap-section').style.display = '';
  document.getElementById('sbgi-section').style.display = '';
  loadSBGIAnalysis();
}

function deactivateUI() {
  document.getElementById('btn-start-session').style.display = '';
  document.getElementById('btn-end-session').style.display = 'none';
  document.getElementById('window-duration').disabled = false;
  document.getElementById('timer-section').style.display = 'none';
  document.getElementById('live-badge').style.display = 'none';

  const banner = document.getElementById('session-banner');
  banner.className = 'session-banner inactive';
  document.getElementById('session-status-text').textContent = 'Session Closed';

  if (timerInterval) { clearInterval(timerInterval); timerInterval = null; }
}

// ─── Timer ─────────────────────────────────────────────────

function startTimer(seconds) {
  if (timerInterval) clearInterval(timerInterval);
  let remaining = Math.floor(seconds);
  totalWindowSeconds = totalWindowSeconds || remaining;

  updateTimerDisplay(remaining);

  timerInterval = setInterval(() => {
    remaining--;
    if (remaining <= 0) {
      clearInterval(timerInterval);
      timerInterval = null;
      remaining = 0;
    }
    updateTimerDisplay(remaining);
  }, 1000);
}

function updateTimerDisplay(remaining) {
  const el = document.getElementById('timer-value');
  const bar = document.getElementById('timer-bar-fill');
  el.textContent = formatTime(remaining);

  const pct = totalWindowSeconds > 0 ? (remaining / totalWindowSeconds) * 100 : 0;
  bar.style.width = pct + '%';

  // Color states
  el.className = 'timer-value';
  bar.className = 'timer-bar-fill';
  if (pct < 10) { el.classList.add('critical'); bar.classList.add('critical'); }
  else if (pct < 30) { el.classList.add('warning'); bar.classList.add('warning'); }
}

// ─── Stats ─────────────────────────────────────────────────

function updateStats(stats) {
  animateCounter('stat-total', stats.total);
  animateCounter('stat-genuine', stats.genuine);
  animateCounter('stat-suspicious', stats.suspicious);
  animateCounter('stat-invalid', stats.invalid);
  animateCounter('stat-defaulters', stats.defaulters || 0);
}

function animateCounter(id, target) {
  const el = document.getElementById(id);
  const current = parseInt(el.textContent) || 0;
  if (current === target) return;
  el.textContent = target;
  el.style.transform = 'scale(1.2)';
  setTimeout(() => { el.style.transform = 'scale(1)'; }, 200);
}

// ─── Entries Table ─────────────────────────────────────────

let entryCount = 0;

function addEntryToTable(entry) {
  const tbody = document.getElementById('entries-body');
  // Clear empty state
  if (tbody.querySelector('.empty-state')) tbody.innerHTML = '';

  entryCount++;
  const cls = entry.status.toLowerCase();
  const row = document.createElement('tr');
  row.className = `${cls}-row`;
  row.innerHTML = `
    <td>${entryCount}</td>
    <td style="color:var(--text-primary);font-weight:500">${entry.name}</td>
    <td>${entry.studentId}</td>
    <td>${getLocationBadge(entry.environment)}</td>
    <td>${formatTimestamp(entry.timestamp)}</td>
    <td>${getTrustIndicator(entry.trustScore)}</td>
    <td>${getStatusBadge(entry.status)}</td>
    <td>${getFlagPills(entry.fraudFlags)}</td>
  `;
  tbody.insertBefore(row, tbody.firstChild);
}

// ─── Defaulters Table ───────────────────────────────────────

let defaulterCount = 0;

function addDefaulterToTable(defaulter) {
  const tbody = document.getElementById('defaulters-body');
  if (tbody.querySelector('.empty-state')) tbody.innerHTML = '';

  defaulterCount++;
  const row = document.createElement('tr');
  row.style.background = 'rgba(255, 23, 68, 0.05)';
  row.innerHTML = `
    <td>${defaulterCount}</td>
    <td style="color:var(--invalid);font-weight:600">${defaulter.name}</td>
    <td>${defaulter.studentId}</td>
    <td>${formatTimestamp(defaulter.timestamp)}</td>
    <td>${getTrustIndicator(defaulter.trustScore || 0)}</td>
    <td style="color:var(--text-secondary);font-size:0.8rem">${defaulter.reason}</td>
  `;
  tbody.insertBefore(row, tbody.firstChild);
}

// ─── Socket.IO Events ──────────────────────────────────────

socket.on('attendance:new', (data) => {
  addEntryToTable(data.entry);
  updateStats(data.stats);
  loadSBGIAnalysis(); // Re-run graph analysis
});

socket.on('session:closed', (data) => {
  deactivateUI();
  showNotification(data.reason === 'auto' ? 'Session auto-closed — time expired' : 'Session closed', 'info');
});

socket.on('session:started', (data) => {
  // If we're on the teacher page, sync
  if (!currentSessionId || currentSessionId !== data.sessionId) {
    currentSessionId = data.sessionId;
    totalWindowSeconds = data.windowSeconds;
    activateUI({ id: data.sessionId, windowSeconds: data.windowSeconds });
  }
});

socket.on('defaulter:new', (data) => {
  console.log('[Real-time] Defaulter received:', data.defaulter);
  addDefaulterToTable(data.defaulter);
  showNotification(`🚩 Defaulter Detected: ${data.defaulter.name}`, 'error');
});

// ─── AI Insights ──────────────────────────────────────────

async function loadRiskAnalysis() {
  const res = await apiGet('/dashboard/risk-analysis');
  if (!res.success) return;

  const heatmap = document.getElementById('risk-heatmap');
  heatmap.innerHTML = res.intervals.map(interval => {
    let color = 'rgba(0, 230, 118, 0.3)'; // Low risk (green)
    if (interval.riskLevel > 70) color = 'var(--invalid)';
    else if (interval.riskLevel > 40) color = 'var(--suspicious)';

    return `<div style="flex: 1; background: ${color}; border-right: 1px solid rgba(0,0,0,0.2); position: relative;" title="Risk: ${interval.riskLevel}%">
      ${interval.riskLevel > 60 ? '<div style="position:absolute; top:-20px; left:50%; transform:translateX(-50%); font-size:10px; color:var(--invalid); font-weight:800;">🔥</div>' : ''}
    </div>`;
  }).join('');
}

function getLocationBadge(env) {
  if (!env) return '<span style="color:var(--text-muted)">Unknown</span>';
  const color = env.mismatch ? 'var(--invalid)' : 'var(--genuine)';
  return `<div style="display:flex; flex-direction:column; gap:2px;">
    <span style="font-weight:700; color:${color}; font-size:0.8rem;">${env.location}</span>
    <span style="font-size:0.65rem; color:var(--text-muted);">Conf: ${Math.round(env.confidence * 100)}%</span>
  </div>`;
}

async function loadSBGIAnalysis() {
  const res = await apiGet('/dashboard/sbgi');
  if (!res.success || !res.clusters.length) {
    document.getElementById('cluster-alerts').innerHTML = '<p style="font-size:0.85rem; color:var(--text-muted);">No coordinated groups detected yet.</p>';
    return;
  }

  const container = document.getElementById('cluster-alerts');
  container.innerHTML = res.clusters.map(cluster => `
    <div style="background: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.08); border-radius: 8px; padding: 1rem;">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.5rem;">
        <span class="badge badge-invalid" style="font-size:0.65rem;">🚨 ${cluster.type}</span>
        <span style="font-size:0.75rem; color:var(--text-muted);">Density: ${cluster.density} subs/sec</span>
      </div>
      <div style="font-size:0.85rem; font-weight:600; margin-bottom:0.25rem;">
        Group of ${cluster.size} students submitted within ${cluster.duration}s
      </div>
      <div style="font-size:0.75rem; color:var(--text-secondary); display:flex; gap:0.5rem; flex-wrap:wrap;">
        ${cluster.members.map(m => `<span style="background:rgba(255,255,255,0.05); padding:2px 6px; border-radius:4px;">${m.name}</span>`).join('')}
      </div>
      <div style="margin-top:0.75rem; color:var(--invalid); font-weight:700; font-size:0.7rem; text-transform:uppercase; letter-spacing:0.05em;">
        ${cluster.riskLevel === 'High' ? '⚠️ HIGH PROBABILITY OF COLLUSION' : 'NOTICE: UNUSUAL PATTERN'}
      </div>
    </div>
  `).join('');
}

// ─── History ───────────────────────────────────────────────

async function loadHistory() {
  const res = await apiGet('/sessions/history');
  if (!res.success || !res.sessions.length) return;

  const container = document.getElementById('history-list');
  const past = res.sessions.filter(s => s.status === 'closed').reverse();
  if (!past.length) return;

  container.innerHTML = past.map(s => `
    <div class="history-item">
      <div>
        <span style="font-weight:600;font-size:0.9rem;">Session ${s.id.slice(0, 8)}</span>
        <span class="badge badge-closed" style="margin-left:0.75rem">Closed</span>
      </div>
      <div class="history-meta">
        <span>📅 ${new Date(s.startTime).toLocaleString()}</span>
        <span>👥 ${s.totalEntries} entries</span>
        <span style="color:var(--genuine)">✓${s.stats.genuine}</span>
        <span style="color:var(--suspicious)">⚠${s.stats.suspicious}</span>
        <span style="color:var(--invalid)">✕${s.stats.invalid}</span>
      </div>
      <button class="btn btn-outline" style="font-size:0.8rem;padding:0.4rem 1rem" onclick="window.open('/api/export/${s.id}')">📥 CSV</button>
    </div>
  `).join('');
}

// ─── Init ──────────────────────────────────────────────────

async function init() {
  const res = await apiGet('/session/active');
  if (res.success && res.active && res.session) {
    currentSessionId = res.session.id;
    totalWindowSeconds = res.session.windowSeconds;
    activateUI(res.session);
    startTimer(res.session.remainingSeconds);
    updateStats(res.session.stats);
    entryCount = 0;
    if (res.session.entries) {
      res.session.entries.forEach(e => addEntryToTable(e));
    }
    defaulterCount = 0;
    if (res.session.defaulters) {
      res.session.defaulters.forEach(d => addDefaulterToTable(d));
    }
  }
  loadHistory();
}

init();
