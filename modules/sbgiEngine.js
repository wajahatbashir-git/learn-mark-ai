/**
 * LearnMark AI — Session Behavior Graph Intelligence (SBGI)
 * Analyzes group-based collusion by constructing a behavior similarity graph.
 */

const THRESHOLDS = {
  TIME_GAP: 2.0,      // Seconds between submissions to consider "linked"
  BURST_WINDOW: 1.5,   // Maximum window for a coordinated cluster
  MIN_CLUSTER_SIZE: 3  // Minimum group size to flag as collusion
};

/**
 * Analyze a session's entries to detect coordinated behavior clusters.
 * @param {object[]} entries - All entries in the session
 * @returns {object[]} detected clusters
 */
function analyzeCoordinatedGroups(entries) {
  if (entries.length < THRESHOLDS.MIN_CLUSTER_SIZE) return [];

  // Sort entries by response time
  const sorted = [...entries].sort((a, b) => a.responseTime - b.responseTime);
  
  const clusters = [];
  let currentCluster = [sorted[0]];

  for (let i = 1; i < sorted.length; i++) {
    const prev = sorted[i - 1];
    const curr = sorted[i];

    // Similarity Metric: Response Time Gap
    const gap = curr.responseTime - prev.responseTime;

    if (gap <= THRESHOLDS.TIME_GAP) {
      currentCluster.push(curr);
    } else {
      if (currentCluster.length >= THRESHOLDS.MIN_CLUSTER_SIZE) {
        clusters.push(processCluster(currentCluster));
      }
      currentCluster = [curr];
    }
  }

  // Check last cluster
  if (currentCluster.length >= THRESHOLDS.MIN_CLUSTER_SIZE) {
    clusters.push(processCluster(currentCluster));
  }

  return clusters;
}

/**
 * Process a group of potentially linked students
 */
function processCluster(members) {
  const first = members[0].responseTime;
  const last = members[members.length - 1].responseTime;
  const duration = last - first;
  
  // Calculate "Tightness" (Density of submission)
  const density = members.length / (duration || 1);
  
  // Detect ID patterns (e.g. sequential roll numbers)
  const isSequential = checkSequentialIDs(members);

  return {
    id: `cluster_${Math.round(first)}`,
    size: members.length,
    duration: duration.toFixed(2),
    density: density.toFixed(2),
    isSequential,
    members: members.map(m => ({ name: m.name, id: m.studentId })),
    riskLevel: density > 2 ? 'High' : 'Medium',
    type: isSequential ? 'Sequential Collusion' : 'Burst Collusion'
  };
}

/**
 * Detect if student IDs in a cluster are sequential (e.g. 3316, 3317, 3318)
 */
function checkSequentialIDs(members) {
  const ids = members.map(m => parseInt(m.studentId.replace(/\D/g, ''))).filter(n => !isNaN(n));
  if (ids.length < 2) return false;
  
  let sequenceCount = 0;
  for (let i = 1; i < ids.length; i++) {
    if (Math.abs(ids[i] - ids[i-1]) === 1) sequenceCount++;
  }
  
  return sequenceCount >= 2;
}

module.exports = {
  analyzeCoordinatedGroups
};
