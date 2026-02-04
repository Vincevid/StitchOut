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
// GIF Export
// DEV NOTE: Currently creates static image (first frame only).
// See MP4_EXPORT_IMPLEMENTATION.md for gif.js implementation
// that will be added when project is split for production hosting.
// ============================================
async function exportGIF() {
  updateExportOverlay(0, 'Preparing image export...');

  const totalStitches = vizState.parsed.stitches.length;
  const canvas = document.getElementById('canvas');

  vizState.currentStitch = totalStitches - 1;
  renderVisualizerFrame();

  if (exportState.cancelled) return;

  updateExportOverlay(50, 'Capturing frame...');

  const blob = await new Promise((resolve) => {
    canvas.toBlob((b) => resolve(b), 'image/png');
  });

  if (exportState.cancelled) return;

  vizState.currentStitch = exportState.savedStitch;
  renderVisualizerFrame();

  downloadFile(blob, `embroidery-${Date.now()}.png`);
  trackEvent('Export Completed', { format: 'gif', size: blob.size });

  const sizeKB = (blob.size / 1024).toFixed(0);
  updateExportOverlay(100, `✓ Image downloaded! (${sizeKB}KB)`);
  updateProgress(100, `✓ Image downloaded! (${sizeKB}KB) - Note: Animated GIF coming soon`);

  setTimeout(() => {
    hideExportOverlay();
    finishExport();
  }, 1500);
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
  updateExportOverlay(100, `✓ WebM downloaded! (${sizeMB}MB)`);
  updateProgress(100, `✓ WebM downloaded! (${sizeMB}MB)`);

  setTimeout(() => {
    hideExportOverlay();
    finishExport();
  }, 1500);
}

// ============================================
// MP4 Export
// DEV NOTE: Currently uses WebM recording as placeholder.
// See MP4_EXPORT_IMPLEMENTATION.md for FFmpeg.wasm implementation
// that will be added when project is split for production hosting.
// ============================================
async function exportMP4() {
  const webmBlob = await recordWebM();

  if (exportState.cancelled) return;

  downloadFile(webmBlob, `embroidery-${Date.now()}.webm`);
  trackEvent('Export Completed', { format: 'mp4', size: webmBlob.size });

  const sizeMB = (webmBlob.size / 1024 / 1024).toFixed(1);
  updateExportOverlay(100, `✓ Video downloaded! (${sizeMB}MB)`);
  updateProgress(100, `✓ Video downloaded! (${sizeMB}MB) - WebM format, convert to MP4 at cloudconvert.com`);

  setTimeout(() => {
    hideExportOverlay();
    finishExport();
  }, 1500);
}

// ============================================
// Shared WebM Recording Function
// Returns a Promise that resolves with the WebM blob
// Used by both direct WebM export and MP4 export
// ============================================
function recordWebM() {
  return new Promise((resolve, reject) => {
    const canvas = document.getElementById('canvas');
    const totalStitches = vizState.parsed.stitches.length;

    const estimatedDuration = totalStitches / (vizState.stitchesPerSecond * vizState.speed);

    const statusMsg = `Starting recording... (~${Math.ceil(estimatedDuration)}s at ${vizState.speed}x speed)`;
    updateExportOverlay(5, statusMsg);
    updateProgress(5, statusMsg);

    const stream = canvas.captureStream(30);
    const options = {
      mimeType: 'video/webm;codecs=vp9',
      videoBitsPerSecond: 2500000
    };

    if (!MediaRecorder.isTypeSupported(options.mimeType)) {
      options.mimeType = 'video/webm';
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
        resolve(new Blob(chunks, { type: 'video/webm' }));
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
  // Format selection handling
  document.querySelectorAll('.viz-format-option').forEach(option => {
    option.addEventListener('click', (e) => {
      if (e.target.classList.contains('viz-format-info-btn')) return;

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
