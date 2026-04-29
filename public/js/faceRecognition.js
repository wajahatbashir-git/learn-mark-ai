/**
 * LearnMark AI — Face Recognition Engine
 * Handles live recognition and auto-attendance.
 */

let faceMatcher = null;
let recognitionLoop = null;
let isAIMode = false;
const RECOGNITION_THRESHOLD = 0.45; // Lower is stricter

const MODEL_URL = 'https://justadudewhohacks.github.io/face-api.js/models';

async function initFaceAI() {
  try {
    await Promise.all([
      faceapi.nets.ssdMobilenetv1.loadFromUri(MODEL_URL),
      faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
      faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL)
    ]);
    console.log('[FaceAI] Models Loaded');
    await loadRegistry();
    return true;
  } catch (err) {
    console.error('[FaceAI] Init Error:', err);
    return false;
  }
}

async function loadRegistry() {
  try {
    const res = await fetch('/api/face/registry');
    const data = await res.json();
    
    if (data.success && data.students.length > 0) {
      const labeledDescriptors = data.students.map(s => {
        // Convert stored array back to Float32Array
        const descriptors = s.descriptors.map(d => new Float32Array(d));
        return new faceapi.LabeledFaceDescriptors(s.studentId, descriptors);
      });
      
      faceMatcher = new faceapi.FaceMatcher(labeledDescriptors, RECOGNITION_THRESHOLD);
      console.log(`[FaceAI] Registry Loaded: ${data.students.length} students`);
    }
  } catch (err) {
    console.error('[FaceAI] Registry Load Error:', err);
  }
}

function setMode(mode) {
  isAIMode = (mode === 'ai');
  
  // UI Toggles
  document.getElementById('mode-manual').classList.toggle('active', !isAIMode);
  document.getElementById('mode-ai').classList.toggle('active', isAIMode);
  document.getElementById('manual-fields').style.display = isAIMode ? 'none' : 'block';
  document.getElementById('ai-info').style.display = isAIMode ? 'block' : 'none';
  document.getElementById('ai-status-overlay').style.display = isAIMode ? 'block' : 'none';
  document.getElementById('btn-start-record').style.display = isAIMode ? 'none' : 'block';

  if (isAIMode) {
    startRecognitionLoop();
  } else {
    stopRecognitionLoop();
  }
}

async function startRecognitionLoop() {
  if (!faceMatcher) {
    const ready = await initFaceAI();
    if (!ready) return;
  }

  const video = document.getElementById('camera-preview');
  const overlay = document.getElementById('ai-status-overlay');
  
  recognitionLoop = setInterval(async () => {
    if (!isAIMode || window.hasRecordedVideo()) return;

    const detection = await faceapi.detectSingleFace(video)
      .withFaceLandmarks()
      .withFaceDescriptor();

    if (detection) {
      const match = faceMatcher.findBestMatch(detection.descriptor);
      
      if (match.label !== 'unknown') {
        handleMatchFound(match.label);
      } else {
        overlay.textContent = 'Face not recognized';
        overlay.style.color = 'var(--invalid)';
      }
    } else {
      overlay.textContent = 'Scanning for face...';
      overlay.style.color = 'white';
    }
  }, 1000);
}

function stopRecognitionLoop() {
  if (recognitionLoop) clearInterval(recognitionLoop);
  recognitionLoop = null;
}

async function handleMatchFound(studentId) {
  stopRecognitionLoop();
  
  // Fetch name from registry (local cache or re-fetch)
  const res = await fetch('/api/face/registry');
  const data = await res.json();
  const student = data.students.find(s => s.studentId === studentId);
  
  if (student) {
    document.getElementById('student-name').value = student.name;
    document.getElementById('student-id').value = student.studentId;
    
    const resultDiv = document.getElementById('ai-match-result');
    resultDiv.textContent = `✅ Recognized: ${student.name}`;
    
    // Auto-trigger the 2-second security recording
    showNotification(`Face recognized! Starting security capture...`, 'success');
    
    // Trigger the recording (which will eventually mark attendance)
    if (window.startRecording) {
      setTimeout(() => {
        window.startRecording();
      }, 1000);
    }
  }
}

function resetFaceAI() {
  document.getElementById('ai-match-result').textContent = '';
  document.getElementById('ai-status-overlay').textContent = 'Scanning for face...';
  document.getElementById('ai-status-overlay').style.color = 'white';
  document.getElementById('student-name').value = '';
  document.getElementById('student-id').value = '';
  
  if (isAIMode) {
    startRecognitionLoop();
  }
}

window.setMode = setMode;
window.isAIMode = () => isAIMode;
window.resetFaceAI = resetFaceAI;
