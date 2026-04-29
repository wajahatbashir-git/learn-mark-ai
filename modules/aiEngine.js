/**
 * LearnMark AI — AI Behavior Engine
 * Rule-based intelligence for classifying attendance entries
 * as Genuine, Suspicious, or Invalid based on timing and behavior.
 */

// Timing thresholds (in seconds)
const THRESHOLDS = {
  SCRIPT_FAST: 0.5,      // Likely automated/script
  SUSPICIOUS_FAST: 1.0,   // Too fast for human
  NORMAL_MIN: 1.0,        // Minimum normal response
  NORMAL_MAX: null,        // Set dynamically from session window
};

/**
 * Classify a single attendance entry based on response timing
 * @param {number} responseTime - Time in seconds since session start
 * @param {number} windowDuration - Session window duration in seconds
 * @returns {{ status: string, flags: string[] }}
 */
function classifyEntry(responseTime, windowDuration) {
  const flags = [];
  let status = 'Genuine';

  // 1. Check if entry is after the window closed
  if (responseTime > windowDuration) {
    status = 'Invalid';
    flags.push('Late Entry');
    return { status, flags };
  }

  // 2. Check for automated/script-like speed
  if (responseTime < THRESHOLDS.SCRIPT_FAST) {
    status = 'Suspicious';
    flags.push('Extremely Fast Response — Possible Script');
    return { status, flags };
  }

  // 3. Check for suspiciously fast human response
  if (responseTime < THRESHOLDS.SUSPICIOUS_FAST) {
    status = 'Suspicious';
    flags.push('Suspiciously Fast Response');
    return { status, flags };
  }

  // 4. Check if in the last 10% of window (borderline late)
  const lateThreshold = windowDuration * 0.9;
  if (responseTime > lateThreshold) {
    // Not invalid, but note it
    flags.push('Near Window Close');
  }

  return { status, flags };
}

/**
 * Analyze entry in the context of all session entries for pattern detection
 * @param {object} entry - The new entry being analyzed
 * @param {object[]} existingEntries - All previous entries in this session
 * @param {number} windowDuration - Session window in seconds
 * @returns {{ status: string, flags: string[] }}
 */
function analyzeEntry(entry, existingEntries, windowDuration) {
  // Start with timing-based classification
  const result = classifyEntry(entry.responseTime, windowDuration);

  // Check for duplicate name/ID in this session
  const duplicate = existingEntries.find(
    e => e.name.toLowerCase() === entry.name.toLowerCase() ||
         e.studentId.toLowerCase() === entry.studentId.toLowerCase()
  );
  if (duplicate) {
    result.status = 'Invalid';
    result.flags.push('Duplicate Entry');
    return result;
  }

  return result;
}

/**
 * 🏢 FEATURE 4: Environmental/Background Verification (Simulation)
 * Analyzes video metadata and context to verify location.
 * @param {string} ip - Client IP address
 * @param {number} responseTime - Submission time
 * @returns {{ location: string, confidence: number, mismatch: boolean }}
 */
function analyzeEnvironment(ip, responseTime) {
  // Logic: Real classrooms have specific IP clusters. 
  // For simulation, we assume IPs ending in .1 to .10 are 'Classroom'
  const isClassroomIP = ip.endsWith('.1') || ip.endsWith('.2') || ip.indexOf('127.0.0.1') !== -1;
  
  let location = 'Classroom';
  let confidence = 0.92;
  let mismatch = false;

  // Pattern detection: Extremely late entries from non-classroom IPs are 
  // flagged as "Home/Remote"
  if (!isClassroomIP && responseTime > 60) {
    location = Math.random() > 0.5 ? 'Bedroom' : 'Home Office';
    confidence = 0.85;
    mismatch = true;
  } else if (!isClassroomIP) {
    location = 'Off-Campus (Generic)';
    confidence = 0.70;
    mismatch = true;
  }

  return { location, confidence, mismatch };
}

/**
 * 🕒 FEATURE 6: Dynamic Session Heatmaps (Risk Prediction)
 * Analyzes historical session data to predict high-risk intervals.
 * @param {object[]} historicalSessions - List of past sessions
 * @param {number} windowSeconds - Current session duration
 * @returns {object[]} array of risk intervals
 */
function predictRiskIntervals(historicalSessions, windowSeconds) {
  const segments = 10; // Divide window into 10 intervals
  const intervalSize = windowSeconds / segments;
  const riskProfile = Array(segments).fill(0);

  historicalSessions.forEach(session => {
    (session.entries || []).forEach(entry => {
      if (entry.status !== 'Genuine') {
        const segmentIdx = Math.floor(entry.responseTime / intervalSize);
        if (segmentIdx < segments) {
          riskProfile[segmentIdx] += (entry.status === 'Invalid' ? 2 : 1);
        }
      }
    });
  });

  // Convert to percentage-based risk
  const maxRisk = Math.max(...riskProfile, 1);
  return riskProfile.map((score, i) => ({
    start: Math.round(i * intervalSize),
    end: Math.round((i + 1) * intervalSize),
    riskLevel: Math.round((score / maxRisk) * 100),
    label: (score / maxRisk) > 0.6 ? 'High Risk' : 'Normal'
  }));
}

module.exports = {
  classifyEntry,
  analyzeEntry,
  analyzeEnvironment,
  predictRiskIntervals,
  THRESHOLDS
};
