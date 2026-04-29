/**
 * LearnMark AI — CIA Level Liveness Detection
 * Uses MediaPipe Face Mesh and 2-second video evidence capture.
 */

let livenessVerified = false;
let currentStep = 0; // 0: Left, 1: Right, 2: Video, 3: Success
let stepStartTime = null;
let capturedPhoto = null;
let capturedVideo = null;
let mediaRecorder = null;
let videoChunks = [];

const STEPS = [
  { name: 'LEFT', instruction: 'Turn your head slightly LEFT', threshold: 1000 },
  { name: 'RIGHT', instruction: 'Turn your head slightly RIGHT', threshold: 1000 },
  { name: 'VIDEO', instruction: 'Capturing 2s Security Video...', threshold: 2000 }
];

let currentStepDuration = 0;

const videoElement = document.getElementById('webcam');
const livenessSection = document.getElementById('liveness-section');
const videoWrapper = document.querySelector('.video-wrapper');
const progressFill = document.getElementById('liveness-progress');
const statusText = document.getElementById('liveness-text');
const overlay = document.getElementById('verification-overlay');
const attendanceForm = document.getElementById('attendance-form');

/**
 * Initialize MediaPipe Face Mesh
 */
const faceMesh = new FaceMesh({
  locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh/${file}`
});

faceMesh.setOptions({
  maxNumFaces: 1,
  refineLandmarks: true,
  minDetectionConfidence: 0.7,
  minTrackingConfidence: 0.7
});

faceMesh.onResults(onResults);

/**
 * Handle Face Mesh Results
 */
function onResults(results) {
  if (livenessVerified) return;

  if (!results.multiFaceLandmarks || results.multiFaceLandmarks.length === 0) {
    statusText.textContent = "FACE NOT DETECTED";
    statusText.style.color = "var(--invalid)";
    livenessSection.classList.add('error');
    videoWrapper.classList.add('error');
    stepStartTime = null;
    return;
  }

  // Face found - clear error state
  livenessSection.classList.remove('error');
  videoWrapper.classList.remove('error');
  statusText.style.color = "var(--accent-secondary)";

  const landmarks = results.multiFaceLandmarks[0];
  const step = STEPS[currentStep];

  let actionDetected = false;

  if (currentStep === 0) {
    // LEFT TURN DETECTION
    const faceWidth = landmarks[454].x - landmarks[234].x;
    const nosePos = (landmarks[4].x - landmarks[234].x) / faceWidth;
    if (nosePos < 0.35) actionDetected = true;
  } else if (currentStep === 1) {
    // RIGHT TURN DETECTION
    const faceWidth = landmarks[454].x - landmarks[234].x;
    const nosePos = (landmarks[4].x - landmarks[234].x) / faceWidth;
    if (nosePos > 0.65) actionDetected = true;
  } else if (currentStep === 2) {
    // VIDEO RECORDING PHASE
    actionDetected = true; // Auto-detect while recording
    if (!mediaRecorder || mediaRecorder.state === 'inactive') {
      startRecording();
    }
  }

  if (actionDetected) {
    if (!stepStartTime) {
      stepStartTime = Date.now();
    } else {
      currentStepDuration += (Date.now() - stepStartTime);
      stepStartTime = Date.now();
    }
    statusText.textContent = step.instruction;
  } else {
    stepStartTime = null;
    statusText.textContent = step.instruction;
  }

  // Update Progress
  const progress = Math.min(100, (currentStepDuration / step.threshold) * 100);
  progressFill.style.width = `${progress}%`;

  if (currentStepDuration >= step.threshold) {
    if (currentStep === 2) {
      stopRecording();
    } else {
      nextStep();
    }
  }
}

function nextStep() {
  currentStepDuration = 0;
  stepStartTime = null;
  currentStep++;

  if (currentStep >= STEPS.length) {
    captureFrame();
    completeVerification();
  } else {
    statusText.textContent = STEPS[currentStep].instruction;
    showNotification(`Step ${currentStep} complete. Next: ${STEPS[currentStep].name}`, 'info');
  }
}

function startRecording() {
  videoChunks = [];
  const stream = videoElement.srcObject;
  mediaRecorder = new MediaRecorder(stream, { mimeType: 'video/webm' });
  mediaRecorder.ondataavailable = (e) => {
    if (e.data.size > 0) videoChunks.push(e.data);
  };
  mediaRecorder.onstop = async () => {
    const blob = new Blob(videoChunks, { type: 'video/webm' });
    capturedVideo = await blobToBase64(blob);
    nextStep();
  };
  mediaRecorder.start();
}

function stopRecording() {
  if (mediaRecorder && mediaRecorder.state !== 'inactive') {
    mediaRecorder.stop();
  }
}

function blobToBase64(blob) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result);
    reader.readAsDataURL(blob);
  });
}

function captureFrame() {
  const canvas = document.createElement('canvas');
  canvas.width = videoElement.videoWidth;
  canvas.height = videoElement.videoHeight;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(videoElement, 0, 0, canvas.width, canvas.height);
  capturedPhoto = canvas.toDataURL('image/jpeg', 0.8);
}

function completeVerification() {
  livenessVerified = true;
  statusText.textContent = "CIA-LEVEL VERIFIED: VIDEO RECORDED ✓";
  statusText.style.color = "#00e676";
  overlay.classList.add('active');
  
  attendanceForm.style.display = 'block';
  attendanceForm.style.animation = 'slideUp 0.5s ease forwards';
  
  const event = new CustomEvent('liveness:verified');
  document.dispatchEvent(event);

  setTimeout(() => {
    if (videoElement.srcObject) {
      videoElement.srcObject.getTracks().forEach(track => track.stop());
    }
    document.getElementById('liveness-section').style.opacity = '0.5';
    document.getElementById('liveness-section').style.pointerEvents = 'none';
  }, 1000);
}

async function startLiveness() {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video: true });
    videoElement.srcObject = stream;
    
    const camera = new Camera(videoElement, {
      onFrame: async () => {
        await faceMesh.send({ image: videoElement });
      },
      width: 640,
      height: 480
    });
    camera.start();
    statusText.textContent = STEPS[0].instruction;
  } catch (err) {
    statusText.textContent = "Camera access denied";
    showNotification("Camera access is required for AI verification", "error");
  }
}

window.startLiveness = startLiveness;
window.isLivenessVerified = () => livenessVerified;
window.getCapturedPhoto = () => capturedPhoto;
window.getCapturedVideo = () => capturedVideo;


