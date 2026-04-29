/**
 * LearnMark AI — Fraud Detection Module
 * Detects patterns indicative of attendance fraud:
 * - Burst submissions (many entries in short time)
 * - Sequential similar timing (proxy attendance)
 * - Late mass marking
 * - Script/automation detection
 */

// Detection parameters
const PARAMS = {
  BURST_WINDOW: 2.0,         // seconds — window to detect burst
  BURST_THRESHOLD: 3,        // minimum entries in burst window to flag
  PROXY_TIMING_DELTA: 0.5,   // seconds — max delta for proxy pattern
  PROXY_MIN_SEQUENCE: 3,     // minimum sequential entries for proxy
  LATE_MASS_PERCENT: 0.1,    // last 10% of window
  LATE_MASS_THRESHOLD: 3,    // minimum entries in late zone to flag
};

/**
 * Detect burst submissions — multiple entries arriving in rapid succession
 * @param {object} newEntry - The new entry
 * @param {object[]} allEntries - All entries in session (including new)
 * @returns {string[]} flags
 */
function detectBurst(newEntry, allEntries) {
  const flags = [];
  const recentEntries = allEntries.filter(
    e => Math.abs(e.responseTime - newEntry.responseTime) <= PARAMS.BURST_WINDOW
  );

  if (recentEntries.length >= PARAMS.BURST_THRESHOLD) {
    flags.push(`Suspicious Cluster — ${recentEntries.length} entries within ${PARAMS.BURST_WINDOW}s`);
  }

  return flags;
}

/**
 * Detect proxy attendance pattern — sequential entries with very similar timing deltas
 * Suggests one person marking attendance for multiple students
 * @param {object[]} allEntries - All entries sorted by response time
 * @returns {string[]} flags for the latest entry
 */
function detectProxyPattern(allEntries) {
  const flags = [];
  if (allEntries.length < PARAMS.PROXY_MIN_SEQUENCE) return flags;

  // Look at the last N entries
  const recent = allEntries.slice(-PARAMS.PROXY_MIN_SEQUENCE);
  const deltas = [];
  for (let i = 1; i < recent.length; i++) {
    deltas.push(recent[i].responseTime - recent[i - 1].responseTime);
  }

  // Check if all deltas are very similar (uniform spacing = proxy pattern)
  if (deltas.length >= 2) {
    const avgDelta = deltas.reduce((a, b) => a + b, 0) / deltas.length;
    const allSimilar = deltas.every(d => Math.abs(d - avgDelta) < PARAMS.PROXY_TIMING_DELTA);

    if (allSimilar && avgDelta < 3) {
      flags.push('Proxy Pattern Detected — Uniform submission spacing');
    }
  }

  return flags;
}

/**
 * Detect late mass marking — multiple entries clustering near the end of the window
 * @param {object[]} allEntries - All entries
 * @param {number} windowDuration - Session window in seconds
 * @returns {string[]} flags
 */
function detectLateMassMarking(allEntries, windowDuration) {
  const flags = [];
  const lateThreshold = windowDuration * (1 - PARAMS.LATE_MASS_PERCENT);
  const lateEntries = allEntries.filter(e => e.responseTime >= lateThreshold);

  if (lateEntries.length >= PARAMS.LATE_MASS_THRESHOLD) {
    flags.push(`Late Mass Marking — ${lateEntries.length} entries in final ${PARAMS.LATE_MASS_PERCENT * 100}%`);
  }

  return flags;
}

/**
 * Run all fraud detection checks on an entry
 * @param {object} newEntry - The new attendance entry
 * @param {object[]} allEntries - All entries in the session (including new)
 * @param {number} windowDuration - Session window in seconds
 * @returns {string[]} Combined fraud flags
 */
function detectFraud(newEntry, allEntries, windowDuration) {
  const flags = [];

  // Run all detectors
  flags.push(...detectBurst(newEntry, allEntries));
  flags.push(...detectProxyPattern(allEntries));
  flags.push(...detectLateMassMarking(allEntries, windowDuration));

  // Remove duplicates
  return [...new Set(flags)];
}

module.exports = {
  detectFraud,
  detectBurst,
  detectProxyPattern,
  detectLateMassMarking,
  PARAMS
};
