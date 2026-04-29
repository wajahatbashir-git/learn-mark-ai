/**
 * LearnMark AI — Video Upload Route
 * Handles secure reception and storage of 2-second security clips.
 */

const express = require('express');
const router = express.Router();
const fs = require('fs');
const path = require('path');

const VIDEOS_DIR = path.join(__dirname, '..', 'data', 'attendance_videos');
const FACE_RECOG_DIR = path.join(__dirname, '..', 'face recognition file');

// Ensure directories exist
[VIDEOS_DIR, FACE_RECOG_DIR].forEach(dir => {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
    console.log(`[Storage] Created directory: ${dir}`);
  }
});

/**
 * POST /api/capture-video
 * Body: { studentId, video (base64), timestamp }
 */
router.post('/capture-video', (req, res) => {
  const { studentId, video, timestamp } = req.body;

  if (!studentId || !video) {
    return res.status(400).json({ success: false, error: 'Missing student metadata' });
  }

  try {
    // 1. Prepare file data
    const base64Data = video.replace(/^data:video\/webm;base64,/, "");
    const cleanId = studentId.replace(/[^a-zA-Z0-9]/g, '_').toUpperCase();
    const ts = new Date(timestamp).getTime();
    const filename = `${cleanId}_${ts}.webm`;

    // 2. Save to Main Evidence Vault
    const vaultPath = path.join(VIDEOS_DIR, filename);
    fs.writeFileSync(vaultPath, base64Data, 'base64');

    // 3. Save to "Face Recognition File" structure (per Roll No)
    const studentFolder = path.join(FACE_RECOG_DIR, cleanId);
    if (!fs.existsSync(studentFolder)) {
      fs.mkdirSync(studentFolder, { recursive: true });
    }
    
    const personalVaultPath = path.join(studentFolder, filename);
    fs.writeFileSync(personalVaultPath, base64Data, 'base64');

    // 4. Log the event
    const logEntry = `[${new Date().toISOString()}] Security Capture: ${cleanId} saved to ${vaultPath}\n`;
    fs.appendFileSync(path.join(__dirname, '..', 'data', 'session.log'), logEntry);

    console.log(`[Security] Video evidence recorded for ${cleanId}`);

    res.json({ 
      success: true, 
      videoFile: filename,
      path: `/data/attendance_videos/${filename}` 
    });
  } catch (err) {
    console.error('[Security] Upload error:', err);
    res.status(500).json({ success: false, error: 'Failed to write video data' });
  }
});

module.exports = router;
