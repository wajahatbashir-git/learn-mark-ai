/**
 * LearnMark AI — Retake Manager
 * Handles the teardown and re-initialization of camera hardware.
 * Forces a fresh getUserMedia call to prevent loop/replay attacks.
 */

async function triggerRetake(oldStream, oldRecorder) {
  console.log('[Retake] Initiating hardware reset...');
  
  // 1. Update UI to retake state
  if (window.updateCameraUI) {
    window.updateCameraUI(window.UI_STATES.RETAKE);
  }

  // 2. Reset buttons
  document.getElementById('btn-start-record').style.display = '';
  const markBtn = document.getElementById('btn-mark');
  markBtn.disabled = true;
  markBtn.innerHTML = '✋ Mark Attendance';

  // 3. Stop all active tracks (Kill hardware access)
  if (oldStream) {
    oldStream.getTracks().forEach(track => {
      track.stop();
      console.log(`[Retake] Track stopped: ${track.kind}`);
    });
  }

  // 3. Clear references
  oldRecorder = null;
  
  // 4. Artificial delay for hardware release
  await new Promise(resolve => setTimeout(resolve, 800));

  // 5. Re-initialize fresh
  if (window.initCamera) {
    const success = await window.initCamera();
    if (success) {
      console.log('[Retake] Camera rebuilt successfully');
      // Emit event for other modules
      const event = new CustomEvent('camera:ready');
      document.dispatchEvent(event);
    }
  }
}

// Export to window
window.triggerRetake = triggerRetake;
