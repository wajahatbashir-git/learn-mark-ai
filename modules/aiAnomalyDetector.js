/**
 * LearnMark AI — AI Anomaly Detector
 * Uses statistical analysis to detect behavioral anomalies in attendance submissions.
 */

/**
 * Calculate Trust Score for an entry based on session context
 * @param {object} entry - The new entry
 * @param {object[]} allEntries - All entries in the session
 * @param {number} windowSeconds - Total window time
 * @returns {number} Trust Score (0-100)
 */
function calculateTrustScore(entry, allEntries, windowSeconds) {
  let score = 100;

  if (allEntries.length < 3) return score; // Not enough data for statistical analysis

  const responseTimes = allEntries.map(e => e.responseTime);
  const mean = responseTimes.reduce((a, b) => a + b, 0) / responseTimes.length;
  const stdDev = Math.sqrt(responseTimes.map(x => Math.pow(x - mean, 2)).reduce((a, b) => a + b, 0) / responseTimes.length);

  // 1. Z-Score Anomaly (Statistical Outlier)
  if (stdDev > 0) {
    const zScore = Math.abs((entry.responseTime - mean) / stdDev);
    if (zScore > 2.5) score -= 30; // Strong outlier
    else if (zScore > 1.5) score -= 15; // Mild outlier
  }

  // 2. Velocity Analysis (Submission Rate)
  const windowEnd = entry.responseTime;
  const windowStart = entry.responseTime - 2; // Last 2 seconds
  const recentCount = allEntries.filter(e => e.responseTime >= windowStart && e.responseTime <= windowEnd).length;
  
  if (recentCount > 5) score -= 40; // Likely a mass-proxy or script
  else if (recentCount > 3) score -= 20;

  // 3. Precision Timing (Detecting Bots)
  // Bots often have extremely precise or repetitive timing
  const decimalPart = entry.responseTime % 1;
  const repetitiveDecimal = allEntries.some(e => e !== entry && Math.abs((e.responseTime % 1) - decimalPart) < 0.001);
  if (repetitiveDecimal) score -= 25;

  // 4. Initial Burst (Script starting right at window open)
  if (entry.responseTime < 2) score -= 10;

  return Math.max(0, Math.min(100, Math.round(score)));
}

/**
 * Detect if the overall session behavior is anomalous
 * @param {object[]} allEntries 
 * @returns {string[]} overall insights
 */
function getSessionInsights(allEntries) {
  const insights = [];
  if (allEntries.length < 5) return insights;

  const lowTrustCount = allEntries.filter(e => (e.trustScore || 100) < 60).length;
  const percentage = (lowTrustCount / allEntries.length) * 100;

  if (percentage > 30) {
    insights.push("High density of low-trust entries detected. Possible coordinated proxy attempt.");
  }

  return insights;
}

module.exports = {
  calculateTrustScore,
  getSessionInsights
};
