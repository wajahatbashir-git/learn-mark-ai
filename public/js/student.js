/**
 * LearnMark AI — Student Portal Logic
 * Handles attendance form, session status checking, and confirmation display.
 */

const socket = io();
let sessionActive = false;
let timerInterval = null;

// ─── Mark Attendance ───────────────────────────────────────

async function markAttendance(e) {
  if (e) e.preventDefault();
  
  const name = document.getElementById('student-name').value.trim();
  const studentId = document.getElementById('student-id').value.trim();

  if (!name || !studentId) {
    showNotification('Please fill in all fields', 'error');
    return false;
  }

  // Error 1 Fix: Strict check for video recording
  if (window.hasRecordedVideo && !window.hasRecordedVideo()) {
    showNotification('Security Verification Required! Please record your 2-second video first.', 'error');
    return false;
  }

  const btn = document.getElementById('btn-mark');
  btn.disabled = true;
  btn.textContent = '⏳ Submitting...';

  try {
    const res = await apiPost('/attendance/mark', { 
      name, 
      studentId
    });

    if (res.success) {
      showConfirmation(res.entry);
      showNotification('Attendance Marked Successfully', 'success');
      
      // Auto-return to form in AI Mode after 3 seconds
      if (window.isAIMode && window.isAIMode()) {
        setTimeout(() => {
          resetForm();
        }, 3000);
      }

      // Error 2 & Mandatory Retake Flow
      if (window.triggerRetake) {
        setTimeout(() => {
          // Reset security flag and hardware
          window.resetRecordingFlag();
          window.triggerRetake(activeStream, mediaRecorder);
          
          // Reset Face AI Engine for next student
          if (window.resetFaceAI) window.resetFaceAI();
        }, 1500);
      }
    } else {
      if (res.warning) {
        showNotification(res.error, 'warning');
      } else if (res.defaulter) {
        showNotification(res.error, 'error');
        showConfirmation({
          name,
          studentId,
          status: 'Invalid',
          timestamp: new Date().toISOString(),
          fraudFlags: ['Persistent Mismatch', 'Defaulter Recorded']
        });
      } else {
        showNotification(res.error || 'Failed to mark attendance', 'error');
      }
      btn.disabled = false;
      btn.textContent = '✋ Mark Attendance';
    }
  } catch (err) {
    showNotification('Connection error. Please try again.', 'error');
    btn.disabled = false;
    btn.textContent = '✋ Mark Attendance';
  }

  return false;
}

// ─── Confirmation Display ──────────────────────────────────

function showConfirmation(entry) {
  document.getElementById('form-section').style.display = 'none';
  document.getElementById('confirmation-section').style.display = '';

  const card = document.getElementById('confirmation-card');
  const status = entry.status.toLowerCase();
  card.className = `confirmation-card ${status}`;

  const icons = { genuine: '✅', suspicious: '⚠️', invalid: '❌' };
  const messages = {
    genuine: 'Attendance Marked Successfully',
    suspicious: 'Attendance Marked — Flagged for Review',
    invalid: 'Attendance Entry Invalid'
  };

  document.getElementById('conf-icon').textContent = icons[status] || '📝';
  document.getElementById('conf-status').textContent = messages[status] || entry.status;
  document.getElementById('conf-name').textContent = entry.name;
  document.getElementById('conf-id').textContent = `ID: ${entry.studentId}`;
  document.getElementById('conf-time').textContent = `Submitted: ${formatTimestamp(entry.timestamp)}`;

  const flagsContainer = document.getElementById('conf-flags');
  if (entry.fraudFlags && entry.fraudFlags.length > 0) {
    flagsContainer.innerHTML = entry.fraudFlags.map(f =>
      `<span class="flag-pill">${f}</span>`
    ).join(' ');
  } else {
    flagsContainer.innerHTML = '';
  }
}

function resetForm() {
  document.getElementById('form-section').style.display = '';
  document.getElementById('confirmation-section').style.display = 'none';
  document.getElementById('attendance-form').reset();

  const btn = document.getElementById('btn-mark');
  btn.disabled = !sessionActive;
  btn.textContent = '✋ Mark Attendance';
}

// ─── Session Status ────────────────────────────────────────

async function checkSession() {
  try {
    const res = await apiGet('/session/active');
    if (res.success && res.active && res.session) {
      setSessionActive(true, res.session.remainingSeconds);
    } else {
      setSessionActive(false);
    }
  } catch {
    setSessionActive(false);
  }
}

function setSessionActive(active, remainingSeconds) {
  sessionActive = active;
  const banner = document.getElementById('session-banner');
  const icon = document.getElementById('session-status-icon');
  const text = document.getElementById('session-status-text');
  const timer = document.getElementById('session-timer');
  const btn = document.getElementById('btn-mark');

  if (active) {
    banner.className = 'session-banner active';
    icon.textContent = '🟢';
    text.textContent = 'Session Active — Mark Now!';
    btn.disabled = false;
    timer.style.display = '';

    // Automatically initialize camera for the session
    if (window.initCamera) {
      window.initCamera();
    }

    if (remainingSeconds !== undefined) {
      startStudentTimer(remainingSeconds);
    }
  } else {
    banner.className = 'session-banner inactive';
    icon.textContent = '⏸️';
    text.textContent = 'No active session — Please wait for your teacher';
    btn.disabled = true;
    timer.style.display = 'none';

    if (timerInterval) {
      clearInterval(timerInterval);
      timerInterval = null;
    }
  }
}

function startStudentTimer(seconds) {
  if (timerInterval) clearInterval(timerInterval);
  let remaining = Math.floor(seconds);
  const timer = document.getElementById('session-timer');
  timer.textContent = formatTime(remaining);

  timerInterval = setInterval(() => {
    remaining--;
    if (remaining <= 0) {
      clearInterval(timerInterval);
      timerInterval = null;
      remaining = 0;
      setSessionActive(false);
      showNotification('Session has ended', 'info');
    }
    timer.textContent = formatTime(remaining);

    if (remaining < 30) timer.style.color = 'var(--invalid)';
    else if (remaining < 60) timer.style.color = 'var(--suspicious)';
    else timer.style.color = 'var(--accent-secondary)';
  }, 1000);
}

// ─── Socket.IO Events ──────────────────────────────────────

socket.on('session:started', (data) => {
  setSessionActive(true, data.windowSeconds);
  showNotification('Attendance session started! Mark now.', 'success');
});

socket.on('session:closed', () => {
  setSessionActive(false);
  showNotification('Attendance session has ended.', 'info');
});

// ─── Init ──────────────────────────────────────────────────
checkSession();
