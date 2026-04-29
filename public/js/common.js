/**
 * LearnMark AI — Common Utilities
 */

const API_BASE = '/api';

async function apiGet(url) {
  const res = await fetch(API_BASE + url);
  return res.json();
}

async function apiPost(url, data) {
  const res = await fetch(API_BASE + url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  });
  return res.json();
}

function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function formatTimestamp(iso) {
  return new Date(iso).toLocaleTimeString('en-US', {
    hour: '2-digit', minute: '2-digit', second: '2-digit'
  });
}

function getStatusBadge(status) {
  const cls = status.toLowerCase();
  const icons = { genuine: '✓', suspicious: '⚠', invalid: '✕' };
  return `<span class="badge badge-${cls}">${icons[cls] || ''} ${status}</span>`;
}

function getFlagPills(flags) {
  if (!flags || flags.length === 0) return '<span style="color:var(--text-muted)">—</span>';
  return flags.map(f => {
    const severe = f.includes('Invalid') || f.includes('Duplicate') || f.includes('Script');
    return `<span class="flag-pill${severe ? ' severe' : ''}">${f}</span>`;
  }).join(' ');
}

function showNotification(message, type = 'info') {
  const existing = document.querySelector('.notification');
  if (existing) existing.remove();

  const div = document.createElement('div');
  div.className = `notification notification-${type}`;
  div.textContent = message;
  div.style.cssText = `
    position:fixed;top:80px;right:20px;padding:0.85rem 1.5rem;border-radius:12px;
    font-size:0.9rem;font-weight:500;z-index:1000;animation:slideUp 0.3s ease;
    font-family:'Inter',sans-serif;max-width:350px;
  `;
  if (type === 'success') div.style.cssText += 'background:rgba(0,230,118,0.15);color:#00e676;border:1px solid rgba(0,230,118,0.3);';
  else if (type === 'error') div.style.cssText += 'background:rgba(255,23,68,0.15);color:#ff1744;border:1px solid rgba(255,23,68,0.3);';
  else if (type === 'warning') div.style.cssText += 'background:rgba(255,171,0,0.15);color:#ffab00;border:1px solid rgba(255,171,0,0.3);';
  else div.style.cssText += 'background:rgba(99,102,241,0.15);color:#818cf8;border:1px solid rgba(99,102,241,0.3);';

  document.body.appendChild(div);
  setTimeout(() => div.remove(), 4000);
}

function getTrustIndicator(score) {
  const s = score !== undefined ? score : 100;
  const color = s >= 80 ? 'var(--genuine)' : s >= 50 ? 'var(--suspicious)' : 'var(--invalid)';
  return `<div style="display:flex;align-items:center;gap:0.5rem">
    <div style="width:40px;height:4px;background:rgba(255,255,255,0.05);border-radius:2px;overflow:hidden">
      <div style="width:${s}%;height:100%;background:${color}"></div>
    </div>
    <span style="font-weight:700;color:${color}">${s}%</span>
  </div>`;
}
