/**
 * LearnMark AI — Face Enrollment Logic
 * Uses face-api.js to capture and store biometric descriptors.
 */

let video = document.getElementById('enroll-video');
let descriptors = [];
const SAMPLES_NEEDED = 5;
let isEnrolling = false;

// Load Models from CDN
const MODEL_URL = 'https://justadudewhohacks.github.io/face-api.js/models';

async function initAI() {
  const status = document.getElementById('enroll-status');
  try {
    status.textContent = 'Loading AI Models...';
    await Promise.all([
      faceapi.nets.ssdMobilenetv1.loadFromUri(MODEL_URL),
      faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
      faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL)
    ]);
    status.textContent = 'AI Models Ready';
    return true;
  } catch (err) {
    console.error('AI Init Error:', err);
    status.textContent = 'Error loading models. Check connection.';
    return false;
  }
}

async function startEnrollment() {
  const name = document.getElementById('reg-name').value.trim();
  const id = document.getElementById('reg-id').value.trim();

  if (!name || !id) {
    showNotification('Please enter Name and ID', 'error');
    return;
  }

  document.getElementById('setup-view').style.display = 'none';
  document.getElementById('capture-view').style.display = 'block';

  const aiReady = await initAI();
  if (!aiReady) return;

  // Start Camera
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video: {} });
    video.srcObject = stream;
    
    // Build Progress Dots
    const progress = document.getElementById('capture-progress');
    for (let i = 0; i < SAMPLES_NEEDED; i++) {
      const dot = document.createElement('div');
      dot.className = 'step-dot';
      dot.id = `step-${i}`;
      progress.appendChild(dot);
    }

    startCaptureLoop(name, id);
  } catch (err) {
    showNotification('Camera access denied', 'error');
  }
}

async function startCaptureLoop(name, id) {
  const status = document.getElementById('enroll-status');
  status.textContent = 'Position your face in the circle...';
  
  const interval = setInterval(async () => {
    if (descriptors.length >= SAMPLES_NEEDED) {
      clearInterval(interval);
      saveBiometrics(name, id);
      return;
    }

    const detection = await faceapi.detectSingleFace(video)
      .withFaceLandmarks()
      .withFaceDescriptor();

    if (detection) {
      const currentIdx = descriptors.length;
      descriptors.push(Array.from(detection.descriptor));
      
      const dot = document.getElementById(`step-${currentIdx}`);
      dot.classList.add('done');
      
      status.textContent = `Captured ${descriptors.length}/${SAMPLES_NEEDED}... Keep steady!`;
      
      // Visual feedback
      dot.style.transform = 'scale(1.5)';
      setTimeout(() => dot.style.transform = 'scale(1)', 200);
    } else {
      status.textContent = 'Face not detected. Look at camera.';
    }
  }, 1000);
}

async function saveBiometrics(name, id) {
  const status = document.getElementById('enroll-status');
  status.textContent = 'Processing Biometrics...';

  // Average the descriptors for a more robust "Master Template"
  const averagedDescriptor = descriptors[0].map((_, colIndex) => {
    return descriptors.map(row => row[colIndex]).reduce((a, b) => a + b) / SAMPLES_NEEDED;
  });

  try {
    const res = await fetch('/api/face/enroll', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        studentId: id,
        name: name,
        descriptors: [averagedDescriptor] // Save as array for compatibility
      })
    });

    const result = await res.json();
    if (result.success) {
      document.getElementById('capture-view').style.display = 'none';
      document.getElementById('success-view').style.display = 'block';
      
      // Stop camera
      video.srcObject.getTracks().forEach(track => track.stop());
    } else {
      status.textContent = 'Error: ' + result.error;
    }
  } catch (err) {
    status.textContent = 'Server communication error';
  }
}
