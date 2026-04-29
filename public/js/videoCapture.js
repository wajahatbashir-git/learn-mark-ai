/**
 * LearnMark AI — Video Capture Module
 * Handles camera initialization, automated 2-second recording, and state management.
 */

let activeStream = null;
let mediaRecorder = null;
let videoChunks = [];
let isRecording = false;
let hasRecorded = false; // New security flag

const UI_STATES = {
  STANDBY: 'camera-standby',
  RECORDING: 'camera-recording',
  SUCCESS: 'camera-success',
  RETAKE: 'camera-retake',
  ERROR: 'camera-error'
};

/**
 * Request camera and initialize preview
 */
async function initCamera() {
  const container = document.getElementById('camera-container');
  const video = document.getElementById('camera-preview');
  
  try {
    // Reset UI to standby
    updateCameraUI(UI_STATES.STANDBY);
    
    // Request fresh stream
    activeStream = await navigator.mediaDevices.getUserMedia({
      video: { width: 640, height: 480, frameRate: 30 },
      audio: false
    });
    
    video.srcObject = activeStream;
    
    // Initialize Recorder
    mediaRecorder = new MediaRecorder(activeStream, { mimeType: 'video/webm' });
    
    mediaRecorder.ondataavailable = (e) => {
      if (e.data.size > 0) videoChunks.push(e.data);
    };
    
    mediaRecorder.onstop = async () => {
      const blob = new Blob(videoChunks, { type: 'video/webm' });
      const base64 = await blobToBase64(blob);
      await uploadVideo(base64);
    };

    console.log('[Camera] Initialized successfully');
    return true;
  } catch (err) {
    console.error('[Camera] Init failed:', err);
    updateCameraUI(UI_STATES.ERROR);
    showNotification("Camera access required for attendance", "error");
    return false;
  }
}

/**
 * Triggered by the manual "Start Security Recording" button
 */
async function startRecording() {
  const name = document.getElementById('student-name').value.trim();
  const studentId = document.getElementById('student-id').value.trim();
  
  if (!name || !studentId) {
    showNotification('Please enter both Name and Student ID before recording', 'warning');
    if (!name) document.getElementById('student-name').focus();
    else document.getElementById('student-id').focus();
    return;
  }

  if (!mediaRecorder || isRecording) return;
  
  isRecording = true;
  videoChunks = [];
  updateCameraUI(UI_STATES.RECORDING);
  
  // Hide record button during process
  document.getElementById('btn-start-record').style.display = 'none';
  
  // Start native recording
  mediaRecorder.start();
  
  // Wait exactly 2000ms
  setTimeout(() => {
    stopAndSave();
  }, 2000);
}

function stopAndSave() {
  if (mediaRecorder && mediaRecorder.state !== 'inactive') {
    mediaRecorder.stop();
    updateCameraUI(UI_STATES.SUCCESS);
    isRecording = false;
  }
}

/**
 * UI State Helper
 */
function updateCameraUI(state) {
  const container = document.getElementById('camera-container');
  const statusLabel = document.getElementById('camera-status-label');
  
  // Remove all state classes
  Object.values(UI_STATES).forEach(s => container.classList.remove(s));
  
  // Add new state
  container.classList.add(state);
  
  // Update text
  const labels = {
    [UI_STATES.STANDBY]: 'Camera Ready',
    [UI_STATES.RECORDING]: 'Hold Still — Recording Security Clip',
    [UI_STATES.SUCCESS]: 'Recording Saved ✓',
    [UI_STATES.RETAKE]: 'Resetting Camera...',
    [UI_STATES.ERROR]: 'Camera Error — Retry'
  };
  statusLabel.textContent = labels[state];
}

/**
 * Backend Upload
 */
async function uploadVideo(base64) {
  const studentId = document.getElementById('student-id').value.trim();
  if (!studentId) return;

  try {
    const res = await fetch('/api/capture-video', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ 
        studentId, 
        video: base64,
        timestamp: new Date().toISOString()
      })
    });
    
    const data = await res.json();
    if (data.success) {
      console.log('[Upload] Video saved:', data.videoFile);
      hasRecorded = true; // Mark as verified
      
      // Enable Attendance Marking
      const markBtn = document.getElementById('btn-mark');
      markBtn.disabled = false;
      markBtn.innerHTML = '✋ Mark Attendance (Security Verified)';
      
      showNotification('Video security clip recorded successfully', 'success');

      // Auto-trigger marking in AI Mode
      if (window.isAIMode && window.isAIMode()) {
        console.log('[FaceAI] Auto-submitting attendance...');
        if (typeof window.markAttendance === 'function') {
          setTimeout(() => {
            window.markAttendance();
          }, 500);
        }
      }
    }
  } catch (err) {
    console.error('[Upload] Failed:', err);
    updateCameraUI(UI_STATES.ERROR);
  }
}

function blobToBase64(blob) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result);
    reader.readAsDataURL(blob);
  });
}

// Global Exports
window.initCamera = initCamera;
window.startRecording = startRecording;
window.updateCameraUI = updateCameraUI;
window.UI_STATES = UI_STATES;
window.hasRecordedVideo = () => hasRecorded;
window.resetRecordingFlag = () => { hasRecorded = false; };
