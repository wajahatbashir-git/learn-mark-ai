/**
 * LearnMark AI — API Routes
 * REST endpoints for session management, attendance marking, and data export.
 */

const express = require('express');
const router = express.Router();
const sessionManager = require('../modules/sessionManager');
const aiEngine = require('../modules/aiEngine');
const fraudDetector = require('../modules/fraudDetector');
const dataStore = require('../modules/dataStore');
const studentRegistry = require('../modules/studentRegistry');
const aiAnomalyDetector = require('../modules/aiAnomalyDetector');
const sbgiEngine = require('../modules/sbgiEngine');

/**
 * Initialize routes with Socket.IO instance for real-time broadcasts
 * @param {object} io - Socket.IO server instance
 * @returns {express.Router}
 */
function createRoutes(io) {

  // ─── Session Endpoints ───────────────────────────────────────

  /**
   * POST /api/session/start
   * Start a new attendance session
   * Body: { windowMinutes: number }
   */
  router.post('/session/start', (req, res) => {
    const { windowMinutes = 3 } = req.body;
    const mins = Math.max(1, Math.min(10, Number(windowMinutes)));

    const session = sessionManager.startSession(mins, (sessionId) => {
      // Auto-close callback
      io.emit('session:closed', { sessionId, reason: 'auto' });
      console.log(`[Session] Auto-closed: ${sessionId}`);
    });

    io.emit('session:started', {
      sessionId: session.id,
      windowMinutes: mins,
      windowSeconds: session.windowSeconds,
      startTime: session.startTime
    });

    console.log(`[Session] Started: ${session.id} (${mins} min window)`);
    res.json({ success: true, session });
  });

  /**
   * POST /api/session/end
   * Manually end the active session
   */
  router.post('/session/end', (req, res) => {
    const active = sessionManager.getActiveSession();
    if (!active) {
      return res.status(404).json({ success: false, error: 'No active session' });
    }

    const session = sessionManager.endSession(active.id);
    io.emit('session:closed', { sessionId: active.id, reason: 'manual' });
    console.log(`[Session] Manually closed: ${active.id}`);
    res.json({ success: true, session });
  });

  /**
   * GET /api/session/active
   * Get the currently active session info
   */
  router.get('/session/active', (req, res) => {
    const active = sessionManager.getActiveSession();
    if (!active) {
      return res.json({ success: true, active: false, session: null });
    }

    const remaining = sessionManager.getRemainingTime(active.id);
    res.json({
      success: true,
      active: true,
      session: {
        id: active.id,
        windowMinutes: active.windowMinutes,
        windowSeconds: active.windowSeconds,
        startTime: active.startTime,
        remainingSeconds: remaining,
        stats: active.stats,
        entries: active.entries
      }
    });
  });

  // ─── Attendance Endpoints ────────────────────────────────────

  /**
   * POST /api/attendance/mark
   * Mark attendance for a student
   * Body: { name: string, studentId: string }
   */
  router.post('/attendance/mark', (req, res) => {
    const { name, studentId } = req.body;

    // Validate input
    if (!name || !studentId) {
      return res.status(400).json({
        success: false,
        error: 'Name and Student ID are required'
      });
    }

    // Check for active session
    const active = sessionManager.getActiveSession();
    if (!active) {
      return res.status(400).json({
        success: false,
        error: 'No active attendance session. Please wait for your teacher to start a session.'
      });
    }

    // Normalize inputs
    const sName = name.trim().toUpperCase();
    const sId = studentId.trim().toUpperCase();

    // ─── Block Defaulter IDs/IPs ───
    const clientIp = req.ip || req.headers['x-forwarded-for'] || req.socket.remoteAddress || req.connection.remoteAddress;
    const defaulters = sessionManager.getDefaulters(active.id);
    
    const isDefaulter = defaulters.some(d => d.studentId === sId || d.ip === clientIp);
    if (isDefaulter) {
      console.log(`[Security] Blocked attempt from Defaulter: ${sId} (IP: ${clientIp})`);
      return res.status(403).json({
        success: false,
        error: "ACCESS REVOKED: You have been permanently blocked for this session due to multiple security violations."
      });
    }

    // Calculate response time
    const now = Date.now();
    const responseTime = (now - active.startTimestamp) / 1000;

    // Create entry
    const entry = {
      name: name.trim(),
      studentId: studentId.trim(),
      timestamp: new Date(now).toISOString(),
      responseTime: responseTime,
      status: 'Genuine',
      fraudFlags: []
    };

    // Run AI classification
    const aiResult = aiEngine.analyzeEntry(entry, active.entries, active.windowSeconds);
    entry.status = aiResult.status;
    entry.fraudFlags = [...aiResult.flags];

    // ─── AI Behavioral Trust Scoring ───
    entry.trustScore = aiAnomalyDetector.calculateTrustScore(entry, active.entries, active.windowSeconds);
    
    // ─── AI Environment/Location Verification ───
    const envResult = aiEngine.analyzeEnvironment(clientIp, entry.responseTime);
    entry.environment = envResult;
    if (envResult.mismatch) {
      entry.status = 'Suspicious';
      entry.fraudFlags.push(`Location Mismatch: Detected as ${envResult.location}`);
    }

    if (entry.trustScore < 50 && entry.status === 'Genuine') {
      entry.status = 'Suspicious';
      entry.fraudFlags.push('Low Behavioral Trust Score');
    }

    // ─── SBGI Group Analysis ───
    const clusters = sbgiEngine.analyzeCoordinatedGroups([...active.entries, entry]);
    const myCluster = clusters.find(c => c.members.some(m => m.id === entry.studentId));
    if (myCluster && myCluster.riskLevel === 'High') {
      entry.status = 'Suspicious';
      entry.fraudFlags.push(`Group Collusion Detected (${myCluster.type})`);
    }

    // ─── Student Validation ───
    const validation = studentRegistry.validateStudent(sName, sId);
    if (!validation.valid) {
      const clientIp = req.ip || req.headers['x-forwarded-for'] || req.connection.remoteAddress;
      const attempts = sessionManager.trackFailedAttempt(active.id, clientIp);
      
      if (attempts === 1) {
        return res.json({
          success: false,
          warning: true,
          error: `Access Denied! ${validation.error} Roll number is either invalid or name doesn't match.`
        });
      } else {
        // Persistent mismatch - Record as defaulter
        entry.status = 'Invalid';
        entry.trustScore = 0;
        if (!entry.fraudFlags.includes('Persistent Mismatch')) {
          entry.fraudFlags.push('Persistent Mismatch');
        }
        
        const defaulterInfo = {
          name: sName,
          studentId: sId,
          reason: validation.error,
          trustScore: 0,
          ip: clientIp,
          timestamp: new Date().toISOString()
        };
        
        console.log(`[Security] Adding to Defaulter List: ${sName} (${sId}) - Reason: ${validation.error}`);
        const added = sessionManager.addDefaulter(active.id, defaulterInfo);
        
        // Save dedicated report file
        dataStore.saveDefaulterReport(defaulterInfo);
        
        if (added) {
          // Broadcast defaulter to teacher
          io.emit('defaulter:new', {
            defaulter: added,
            stats: active.stats,
            sessionId: active.id
          });
        }
        
        // Save the entry as invalid attendance too
        sessionManager.addEntry(active.id, entry);
        io.emit('attendance:new', {
          entry,
          stats: active.stats,
          sessionId: active.id
        });

        return res.json({
          success: false,
          defaulter: true,
          error: "SECURITY ALERT: Persistent unauthorized access detected. Your ID and details have been recorded on the DEFAULTER LIST."
        });
      }
    }

    // Add entry to session (needed for fraud detection context)
    sessionManager.addEntry(active.id, entry);

    // Run fraud detection with full context
    const fraudFlags = fraudDetector.detectFraud(entry, active.entries, active.windowSeconds);
    entry.fraudFlags = [...new Set([...entry.fraudFlags, ...fraudFlags])];

    // Upgrade status if fraud detected
    if (fraudFlags.length > 0 && entry.status === 'Genuine') {
      entry.status = 'Suspicious';
    }

    // Re-save with updated flags
    dataStore.saveSession(active);

    // Broadcast to dashboard
    io.emit('attendance:new', {
      entry,
      stats: active.stats,
      sessionId: active.id
    });

    console.log(`[Attendance] ${entry.name} (${entry.studentId}): ${entry.status} [${entry.fraudFlags.join(', ') || 'Clean'}]`);

    res.json({
      success: true,
      entry: {
        name: entry.name,
        studentId: entry.studentId,
        status: entry.status,
        fraudFlags: entry.fraudFlags,
        timestamp: entry.timestamp
      }
    });
  });

  /**
   * GET /api/attendance/:sessionId
   * Get all attendance entries for a session
   */
  router.get('/attendance/:sessionId', (req, res) => {
    const entries = sessionManager.getEntries(req.params.sessionId);
    const stats = sessionManager.getStats(req.params.sessionId);
    res.json({ success: true, entries, stats });
  });

  // ─── Dashboard Endpoints ─────────────────────────────────────

  /**
   * GET /api/dashboard/stats
   * Get current dashboard statistics
   */
  router.get('/dashboard/stats', (req, res) => {
    const active = sessionManager.getActiveSession();
    if (!active) {
      return res.json({
        success: true,
        active: false,
        stats: { total: 0, genuine: 0, suspicious: 0, invalid: 0 }
      });
    }

    res.json({
      success: true,
      active: true,
      sessionId: active.id,
      remaining: sessionManager.getRemainingTime(active.id),
      stats: active.stats,
      defaulters: active.defaulters || []
    });
  });

  /**
   * GET /api/dashboard/risk-analysis
   * Predicts high-risk intervals for the current session based on history
   */
  router.get('/dashboard/risk-analysis', (req, res) => {
    const active = sessionManager.getActiveSession();
    if (!active) return res.status(404).json({ success: false, error: 'No active session' });

    const history = sessionManager.getSessionHistory();
    const riskIntervals = aiEngine.predictRiskIntervals(history, active.windowSeconds);
    
    res.json({ success: true, intervals: riskIntervals });
  });

  /**
   * GET /api/dashboard/sbgi
   * Performs Graph Intelligence analysis to find behavior clusters
   */
  router.get('/dashboard/sbgi', (req, res) => {
    const active = sessionManager.getActiveSession();
    if (!active) return res.status(404).json({ success: false, error: 'No active session' });

    const clusters = sbgiEngine.analyzeCoordinatedGroups(active.entries);
    res.json({ success: true, clusters });
  });

  /**
   * POST /api/face/enroll
   * Enroll a student's face descriptors
   */
  router.post('/face/enroll', (req, res) => {
    const { studentId, name, descriptors } = req.body;
    if (!studentId || !name || !descriptors) {
      return res.status(400).json({ success: false, error: 'Missing enrollment data' });
    }

    dataStore.saveFaceEmbeddings(studentId, name, descriptors);
    res.json({ success: true, message: `Face biometric registered for ${name}` });
  });

  /**
   * GET /api/face/registry
   * Get all registered faces for client-side recognition
   */
  router.get('/face/registry', (req, res) => {
    const students = dataStore.getFaceRegistry();
    res.json({ success: true, students });
  });

  /**
   * GET /api/defaulters/:sessionId
   * Get all defaulters for a session
   */
  router.get('/defaulters/:sessionId', (req, res) => {
    const defaulters = sessionManager.getDefaulters(req.params.sessionId);
    res.json({ success: true, defaulters });
  });

  // ─── Export Endpoints ────────────────────────────────────────

  /**
   * GET /api/export/:sessionId
   * Download CSV of session attendance
   */
  router.get('/export/:sessionId', (req, res) => {
    const csv = dataStore.exportCSV(req.params.sessionId);
    if (!csv) {
      return res.status(404).json({ success: false, error: 'Session not found' });
    }

    const session = sessionManager.getSession(req.params.sessionId);
    const filename = `learnmark_attendance_${req.params.sessionId.slice(0, 8)}.csv`;

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(csv);
  });

  // ─── History Endpoints ───────────────────────────────────────

  /**
   * GET /api/sessions/history
   * Get all past sessions
   */
  router.get('/sessions/history', (req, res) => {
    const history = sessionManager.getSessionHistory();
    res.json({ success: true, sessions: history });
  });

  return router;
}

module.exports = createRoutes;
