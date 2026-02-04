import { vizState, pauseVisualization, playVisualization, renderVisualizerFrame } from './visualizer.js';
import { trackEvent } from './analytics.js';

// ============================================
// Export Functionality - Three Formats
// ============================================

let selectedExportFormat = 'gif';

// Export state for cancellation and UI control
let exportState = {
  isExporting: false,
  cancelled: false,
  mediaRecorder: null,
  checkInterval: null,
  gifEncoder: null,
  savedStitch: 0,
  savedPlaying: false
};

// ============================================
// Export UI Control Functions
// ============================================

function showExportOverlay(message = 'Preparing...') {
  exportState.isExporting = true;
  exportState.cancelled = false;

  document.getElementById('exportOverlay').classList.add('active');
  document.getElementById('exportOverlayStatus').textContent = message;
  document.getElementById('exportOverlayProgress').style.width = '0%';

  document.getElementById('visualizerControls').classList.add('export-active');
}

function updateExportOverlay(percent, message) {
  if (exportState.cancelled) return;

  document.getElementById('exportOverlayStatus').textContent = message;
  document.getElementById('exportOverlayProgress').style.width = `${percent}%`;

  updateProgress(percent, message);
}

function hideExportOverlay() {
  exportState.isExporting = false;

  document.getElementById('exportOverlay').classList.remove('active');

  document.getElementById('visualizerControls').classList.remove('export-active');
}

function cancelExport() {
  if (!exportState.isExporting) return;

  exportState.cancelled = true;

  if (exportState.checkInterval) {
    clearInterval(exportState.checkInterval);
    exportState.checkInterval = null;
  }

  if (exportState.mediaRecorder && exportState.mediaRecorder.state === 'recording') {
    exportState.mediaRecorder.stop();
  }

  // Abort GIF encoder if running
  if (exportState.gifEncoder) {
    try { exportState.gifEncoder.abort(); } catch (e) { /* ignore */ }
    exportState.gifEncoder = null;
  }

  pauseVisualization();

  vizState.currentStitch = exportState.savedStitch;
  vizState.isRecording = false;
  renderVisualizerFrame();

  hideExportOverlay();
  document.getElementById('vizExportProgress').style.display = 'none';

  updateProgress(0, 'Export cancelled');
}

// ============================================
// Main Export Handler
// ============================================

async function startExport() {
  if (!vizState.parsed) {
    alert('Please load a file first');
    return;
  }

  trackEvent('Export Started', { format: selectedExportFormat });

  exportState.savedStitch = vizState.currentStitch;
  exportState.savedPlaying = vizState.isPlaying;

  if (vizState.isPlaying) {
    pauseVisualization();
  }

  showExportOverlay('Preparing export...');

  document.getElementById('vizExportProgress').style.display = 'block';
  document.getElementById('vizExportProgressFill').style.width = '0%';
  document.getElementById('vizExportProgressFill').classList.remove('encoding');
  document.getElementById('vizExportSpinner').style.display = 'inline-block';

  try {
    switch (selectedExportFormat) {
      case 'gif':
        await exportGIF();
        break;
      case 'webm':
        await exportWebM();
        break;
      case 'mp4':
        await exportMP4();
        break;
    }
  } catch (err) {
    console.error('Export error:', err);
    if (!exportState.cancelled) {
      alert('Error exporting: ' + err.message);
    }
    hideExportOverlay();
    document.getElementById('vizExportProgress').style.display = 'none';
  }
}

// ============================================
// GIF Export (Animated) using gif.js
// ============================================
async function exportGIF() {
  updateExportOverlay(0, 'Preparing GIF export...');

  const totalStitches = vizState.parsed.stitches.length;
  const canvas = document.getElementById('canvas');
  const fps = 20;

  const duration = totalStitches / (vizState.stitchesPerSecond * vizState.speed);
  const frameCount = Math.max(1, Math.ceil(duration * fps));
  const frameDelay = Math.round(1000 / fps);

  // Check gif.js is available
  if (typeof GIF === 'undefined') {
    alert('GIF library failed to load. Please check your internet connection and reload the page.');
    hideExportOverlay();
    finishExport();
    return;
  }

  // Scale down for smaller file size (half resolution)
  const scale = 0.5;
  const gifWidth = Math.floor(canvas.width * scale);
  const gifHeight = Math.floor(canvas.height * scale);

  const scaledCanvas = document.createElement('canvas');
  scaledCanvas.width = gifWidth;
  scaledCanvas.height = gifHeight;
  const scaledCtx = scaledCanvas.getContext('2d');

  // Fetch worker script and create same-origin blob URL (cross-origin Workers are blocked)
  const workerResponse = await fetch('https://cdnjs.cloudflare.com/ajax/libs/gif.js/0.2.0/gif.worker.js');
  const workerText = await workerResponse.text();
  const workerBlob = new Blob([workerText], { type: 'application/javascript' });
  const workerUrl = URL.createObjectURL(workerBlob);

  const gif = new GIF({
    workers: 4,
    quality: 10,
    width: gifWidth,
    height: gifHeight,
    workerScript: workerUrl
  });

  exportState.gifEncoder = gif;

  // Capture frames by stepping through the animation
  const renderStart = Date.now();

  for (let i = 0; i < frameCount; i++) {
    if (exportState.cancelled) {
      try { gif.abort(); } catch (e) { /* ignore */ }
      exportState.gifEncoder = null;
      return;
    }

    // Set animation to this frame's position
    vizState.currentStitch = Math.min(
      Math.floor((i / frameCount) * totalStitches),
      totalStitches - 1
    );
    renderVisualizerFrame();

    // Draw scaled frame
    scaledCtx.drawImage(canvas, 0, 0, gifWidth, gifHeight);

    // Add frame to GIF
    gif.addFrame(scaledCtx, { copy: true, delay: frameDelay });

    // Update progress (0-60% for frame capture)
    const progress = ((i + 1) / frameCount) * 60;
    const elapsed = (Date.now() - renderStart) / 1000;
    const eta = elapsed > 0 ? Math.ceil((elapsed / (i + 1)) * (frameCount - i - 1)) : 0;

    updateExportOverlay(progress, `Capturing frame ${i + 1}/${frameCount} (${eta}s remaining)`);

    // Yield to browser every 5 frames to prevent freezing
    if (i % 5 === 0) {
      await new Promise(r => setTimeout(r, 0));
    }
  }

  // Restore visualization state
  vizState.currentStitch = exportState.savedStitch;
  renderVisualizerFrame();

  if (exportState.cancelled) {
    try { gif.abort(); } catch (e) { /* ignore */ }
    exportState.gifEncoder = null;
    return;
  }

  // Encode GIF
  updateExportOverlay(60, 'Encoding GIF (this may take a moment)...');
  document.getElementById('vizExportProgressFill').classList.add('encoding');

  gif.on('progress', (p) => {
    if (exportState.cancelled) return;
    const percent = 60 + (p * 35);
    updateExportOverlay(percent, `Encoding GIF... ${Math.round(p * 100)}%`);
  });

  return new Promise((resolve) => {
    gif.on('finished', (blob) => {
      exportState.gifEncoder = null;

      if (exportState.cancelled) {
        resolve();
        return;
      }

      downloadFile(blob, `embroidery-${Date.now()}.gif`);
      trackEvent('Export Completed', { format: 'gif', size: blob.size });

      const sizeMB = (blob.size / 1024 / 1024).toFixed(1);
      updateExportOverlay(100, `GIF downloaded! (${sizeMB}MB)`);
      updateProgress(100, `GIF downloaded! (${sizeMB}MB)`);

      setTimeout(() => {
        hideExportOverlay();
        finishExport();
      }, 1500);

      resolve();
    });

    gif.render();
  });
}

// ============================================
// WebM Export (fast, native browser)
// ============================================
async function exportWebM() {
  const webmBlob = await recordWebM();

  if (exportState.cancelled) return;

  downloadFile(webmBlob, `embroidery-${Date.now()}.webm`);
  trackEvent('Export Completed', { format: 'webm', size: webmBlob.size });

  const sizeMB = (webmBlob.size / 1024 / 1024).toFixed(1);
  updateExportOverlay(100, `WebM downloaded! (${sizeMB}MB)`);
  updateProgress(100, `WebM downloaded! (${sizeMB}MB)`);

  setTimeout(() => {
    hideExportOverlay();
    finishExport();
  }, 1500);
}

// ============================================
// MP4 Export (Native MediaRecorder with fallback)
// Chrome/Edge 114+ support native MP4 recording.
// Older browsers fall back to WebM download.
// ============================================
async function exportMP4() {
  // Check for native MP4 MediaRecorder support
  const canRecordMP4 = typeof MediaRecorder !== 'undefined' &&
    MediaRecorder.isTypeSupported('video/mp4;codecs=avc1');

  if (canRecordMP4) {
    // Record natively as MP4 — no conversion needed
    const mp4Blob = await recordVideo({
      mimeType: 'video/mp4;codecs=avc1',
      fallbackMimeType: 'video/mp4',
      outputType: 'video/mp4'
    });

    if (exportState.cancelled) return;

    downloadFile(mp4Blob, `embroidery-${Date.now()}.mp4`);
    trackEvent('Export Completed', { format: 'mp4', size: mp4Blob.size });

    const sizeMB = (mp4Blob.size / 1024 / 1024).toFixed(1);
    updateExportOverlay(100, `MP4 downloaded! (${sizeMB}MB)`);
    updateProgress(100, `MP4 downloaded! (${sizeMB}MB)`);

    setTimeout(() => {
      hideExportOverlay();
      finishExport();
    }, 1500);
  } else {
    // Browser doesn't support native MP4 recording, fall back to WebM
    const webmBlob = await recordWebM();
    if (exportState.cancelled) return;

    downloadFile(webmBlob, `embroidery-${Date.now()}.webm`);
    trackEvent('Export Completed', { format: 'mp4-fallback-webm', size: webmBlob.size });

    const sizeMB = (webmBlob.size / 1024 / 1024).toFixed(1);
    updateExportOverlay(100, `WebM downloaded! (${sizeMB}MB)`);
    updateProgress(100, `WebM downloaded! (${sizeMB}MB) - Your browser doesn't support MP4 recording. Convert at cloudconvert.com`);

    setTimeout(() => {
      hideExportOverlay();
      finishExport();
    }, 1500);
  }
}

// ============================================
// Shared Video Recording Function
// Records the canvas animation using MediaRecorder.
// Accepts format config for WebM or MP4 output.
// ============================================
function recordVideo({ mimeType = 'video/webm;codecs=vp9', fallbackMimeType = 'video/webm', outputType = 'video/webm' } = {}) {
  return new Promise((resolve, reject) => {
    const canvas = document.getElementById('canvas');
    const totalStitches = vizState.parsed.stitches.length;

    const estimatedDuration = totalStitches / (vizState.stitchesPerSecond * vizState.speed);

    const statusMsg = `Starting recording... (~${Math.ceil(estimatedDuration)}s at ${vizState.speed}x speed)`;
    updateExportOverlay(5, statusMsg);
    updateProgress(5, statusMsg);

    const stream = canvas.captureStream(30);
    const options = {
      mimeType: mimeType,
      videoBitsPerSecond: 2500000
    };

    if (!MediaRecorder.isTypeSupported(options.mimeType)) {
      options.mimeType = fallbackMimeType;
    }

    const mediaRecorder = new MediaRecorder(stream, options);
    const chunks = [];

    exportState.mediaRecorder = mediaRecorder;

    mediaRecorder.ondataavailable = (e) => chunks.push(e.data);

    mediaRecorder.onstop = () => {
      vizState.isRecording = false;
      exportState.mediaRecorder = null;

      if (exportState.cancelled) {
        reject(new Error('Export cancelled'));
      } else {
        resolve(new Blob(chunks, { type: outputType }));
      }
    };

    mediaRecorder.onerror = (e) => {
      vizState.isRecording = false;
      exportState.mediaRecorder = null;
      reject(e);
    };

    mediaRecorder.start();
    updateExportOverlay(10, 'Recording video...');
    updateProgress(10, 'Recording video...');

    vizState.currentStitch = 0;
    vizState.isRecording = true;

    const startTime = Date.now();

    const checkCompletion = setInterval(() => {
      if (exportState.cancelled) {
        clearInterval(checkCompletion);
        exportState.checkInterval = null;
        return;
      }

      const currentStitch = vizState.currentStitch;
      const progress = (currentStitch / totalStitches) * 100;
      const elapsed = (Date.now() - startTime) / 1000;

      const progressMsg = `Recording... ${currentStitch.toLocaleString()} / ${totalStitches.toLocaleString()} stitches (${Math.floor(elapsed)}s)`;
      const progressPercent = Math.min(95, 10 + (progress * 0.85));

      updateExportOverlay(progressPercent, progressMsg);
      updateProgress(progressPercent, progressMsg);

      if (currentStitch >= totalStitches - 1) {
        clearInterval(checkCompletion);
        exportState.checkInterval = null;

        setTimeout(() => {
          pauseVisualization();
          mediaRecorder.stop();
        }, 500);
      }
    }, 100);

    exportState.checkInterval = checkCompletion;

    playVisualization();
  });
}

// WebM convenience wrapper
function recordWebM() {
  return recordVideo();
}

// ============================================
// Helper Functions
// ============================================

function updateProgress(percent, message) {
  document.getElementById('vizExportProgressFill').style.width = `${percent}%`;
  document.getElementById('vizExportProgressText').textContent = message;
}

function finishExport() {
  document.getElementById('vizExportProgressFill').classList.remove('encoding');
  document.getElementById('vizExportSpinner').style.display = 'none';

  setTimeout(() => {
    document.getElementById('vizExportProgress').style.display = 'none';
    document.getElementById('vizExportSpinner').style.display = 'inline-block';
  }, 3000);
}

function downloadFile(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// ============================================
// Event Setup
// ============================================

function setupExportEvents() {
  // Detect MP4 support and disable option if unavailable
  const canRecordMP4 = typeof MediaRecorder !== 'undefined' &&
    MediaRecorder.isTypeSupported('video/mp4;codecs=avc1');

  if (!canRecordMP4) {
    const mp4Option = document.querySelector('.viz-format-option[data-format="mp4"]');
    if (mp4Option) {
      mp4Option.classList.add('unsupported');
      const desc = mp4Option.querySelector('.viz-format-desc');
      if (desc) desc.textContent = 'Not supported in this browser';
    }
  }

  // Format selection handling
  document.querySelectorAll('.viz-format-option').forEach(option => {
    option.addEventListener('click', (e) => {
      if (e.target.classList.contains('viz-format-info-btn')) return;
      if (option.classList.contains('unsupported')) return;

      document.querySelectorAll('.viz-format-option').forEach(opt => {
        opt.classList.remove('selected');
      });
      option.classList.add('selected');
      selectedExportFormat = option.dataset.format;
    });
  });

  // Prevent info button from selecting format
  document.querySelectorAll('.viz-format-info-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
    });
  });

  // Cancel button
  document.getElementById('exportCancelBtn').addEventListener('click', cancelExport);

  // Export start button
  document.getElementById('vizExportStart').addEventListener('click', startExport);
}

export { setupExportEvents };
