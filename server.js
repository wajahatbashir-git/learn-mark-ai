/**
 * LearnMark AI — Server Entry Point
 * Express + Socket.IO server for the attendance fraud detection system.
 */

const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const createRoutes = require('./routes/api');
const videoUploadRoutes = require('./routes/videoUpload');
const dataStore = require('./modules/dataStore');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*' }
});

const PORT = process.env.PORT || 3000;

// ─── Middleware ─────────────────────────────────────────────────
app.use(express.json({ limit: '10mb' })); // Increase limit for Base64 video
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Serve static frontend files
app.use(express.static(path.join(__dirname, 'public')));

// ─── API Routes ─────────────────────────────────────────────────
app.use('/api', createRoutes(io));
app.use('/api', videoUploadRoutes);

// ─── Socket.IO Connection Handling ──────────────────────────────
io.on('connection', (socket) => {
  console.log(`[Socket] Client connected: ${socket.id}`);

  socket.on('disconnect', () => {
    console.log(`[Socket] Client disconnected: ${socket.id}`);
  });
});

// ─── Initialize & Start ─────────────────────────────────────────
dataStore.init();

server.listen(PORT, () => {
  console.log('');
  console.log('  ╔══════════════════════════════════════════════╗');
  console.log('  ║                                              ║');
  console.log('  ║         🎓  LearnMark AI  v1.0.0             ║');
  console.log('  ║    AI-Powered Attendance Fraud Detection      ║');
  console.log('  ║                                              ║');
  console.log(`  ║    → http://localhost:${PORT}                    ║`);
  console.log('  ║                                              ║');
  console.log('  ╚══════════════════════════════════════════════╝');
  console.log('');
});
