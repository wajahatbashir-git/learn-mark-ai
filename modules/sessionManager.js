/**
 * LearnMark AI — Session Manager
 * Manages attendance sessions: create, track, auto-close, and query.
 */

const { v4: uuidv4 } = require('uuid');
const dataStore = require('./dataStore');

// In-memory active sessions (for fast access)
const activeSessions = new Map();

// Store timer references for cleanup
const sessionTimers = new Map();

// Map to track failed validation attempts: sessionId -> { studentId -> count }
const failedAttempts = new Map();

/**
 * Create and start a new attendance session
 * @param {number} windowMinutes - Attendance window in minutes
 * @param {function} onAutoClose - Callback when session auto-closes
 * @returns {object} The new session
 */
function startSession(windowMinutes, onAutoClose) {
  // Close any existing active session
  const existing = getActiveSession();
  if (existing) {
    endSession(existing.id);
  }

  const session = {
    id: uuidv4(),
    status: 'active',
    windowMinutes: windowMinutes,
    windowSeconds: windowMinutes * 60,
    startTime: new Date().toISOString(),
    startTimestamp: Date.now(),
    endTime: null,
    entries: [],
    defaulters: [],
    stats: {
      total: 0,
      genuine: 0,
      suspicious: 0,
      invalid: 0,
      defaulters: 0
    }
  };

  activeSessions.set(session.id, session);
  dataStore.saveSession(session);

  // Set auto-close timer
  const timer = setTimeout(() => {
    endSession(session.id);
    if (onAutoClose) onAutoClose(session.id);
  }, session.windowSeconds * 1000);

  sessionTimers.set(session.id, timer);

  return session;
}

/**
 * End an active session
 * @param {string} sessionId
 * @returns {object|null} The closed session
 */
function endSession(sessionId) {
  const session = activeSessions.get(sessionId);
  if (!session) {
    // Try from data store
    const stored = dataStore.getSession(sessionId);
    if (stored) {
      stored.status = 'closed';
      stored.endTime = new Date().toISOString();
      dataStore.saveSession(stored);
      return stored;
    }
    return null;
  }

  session.status = 'closed';
  session.endTime = new Date().toISOString();
  activeSessions.delete(sessionId);

  // Clear auto-close timer
  const timer = sessionTimers.get(sessionId);
  if (timer) {
    clearTimeout(timer);
    sessionTimers.delete(sessionId);
  }

  dataStore.saveSession(session);
  return session;
}

/**
 * Get the currently active session (if any)
 * @returns {object|null}
 */
function getActiveSession() {
  for (const [, session] of activeSessions) {
    if (session.status === 'active') return session;
  }
  return null;
}

/**
 * Get a session by ID (active or stored)
 * @param {string} sessionId
 * @returns {object|null}
 */
function getSession(sessionId) {
  return activeSessions.get(sessionId) || dataStore.getSession(sessionId);
}

/**
 * Add a processed entry to a session
 * @param {string} sessionId
 * @param {object} entry
 * @returns {object|null}
 */
function addEntry(sessionId, entry) {
  const session = activeSessions.get(sessionId);
  if (!session) return null;

  session.entries.push(entry);

  // Update stats
  session.stats.total++;
  if (entry.status === 'Genuine') session.stats.genuine++;
  else if (entry.status === 'Suspicious') session.stats.suspicious++;
  else if (entry.status === 'Invalid') session.stats.invalid++;

  // Persist
  dataStore.saveSession(session);
  return entry;
}

/**
 * Get entries for a session
 * @param {string} sessionId
 * @returns {object[]}
 */
function getEntries(sessionId) {
  const session = getSession(sessionId);
  return session ? (session.entries || []) : [];
}

/**
 * Get session statistics
 * @param {string} sessionId
 * @returns {object}
 */
function getStats(sessionId) {
  const session = getSession(sessionId);
  if (!session) return { total: 0, genuine: 0, suspicious: 0, invalid: 0 };
  return session.stats || { total: 0, genuine: 0, suspicious: 0, invalid: 0 };
}

/**
 * Get remaining time for active session in seconds
 * @param {string} sessionId
 * @returns {number}
 */
function getRemainingTime(sessionId) {
  const session = activeSessions.get(sessionId);
  if (!session || session.status !== 'active') return 0;

  const elapsed = (Date.now() - session.startTimestamp) / 1000;
  return Math.max(0, session.windowSeconds - elapsed);
}

/**
 * Get all past sessions summary
 * @returns {object[]}
 */
function getSessionHistory() {
  return dataStore.getAllSessions().map(s => ({
    id: s.id,
    status: s.status,
    startTime: s.startTime,
    endTime: s.endTime,
    windowMinutes: s.windowMinutes,
    totalEntries: s.stats ? s.stats.total : 0,
    stats: s.stats || { total: 0, genuine: 0, suspicious: 0, invalid: 0, defaulters: 0 },
    defaulters: s.defaulters || []
  }));
}

/**
 * Track a failed validation attempt
 * @param {string} sessionId 
 * @param {string} studentId 
 * @returns {number} Current attempt count
 */
function trackFailedAttempt(sessionId, studentId) {
  if (!failedAttempts.has(sessionId)) {
    failedAttempts.set(sessionId, {});
  }
  const sessionAttempts = failedAttempts.get(sessionId);
  sessionAttempts[studentId] = (sessionAttempts[studentId] || 0) + 1;
  return sessionAttempts[studentId];
}

/**
 * Add a student to the defaulter list
 * @param {string} sessionId 
 * @param {object} defaulterInfo 
 */
function addDefaulter(sessionId, defaulterInfo) {
  const session = activeSessions.get(sessionId);
  if (!session) return null;

  if (!session.defaulters) session.defaulters = [];
  
  // Check if already in defaulters
  const exists = session.defaulters.find(d => d.studentId === defaulterInfo.studentId || (d.ip && d.ip === defaulterInfo.ip));
  if (!exists) {
    const newDefaulter = {
      ...defaulterInfo,
      timestamp: defaulterInfo.timestamp || new Date().toISOString()
    };
    session.defaulters.push(newDefaulter);
    session.stats.defaulters = (session.stats.defaulters || 0) + 1;
    dataStore.saveSession(session);
    return newDefaulter;
  }
  return null;
}

/**
 * Get defaulters for a session
 * @param {string} sessionId 
 * @returns {object[]}
 */
function getDefaulters(sessionId) {
  const session = getSession(sessionId);
  return session ? (session.defaulters || []) : [];
}

module.exports = {
  startSession,
  endSession,
  getActiveSession,
  getSession,
  addEntry,
  getEntries,
  getStats,
  getRemainingTime,
  getSessionHistory,
  trackFailedAttempt,
  addDefaulter,
  getDefaulters
};
