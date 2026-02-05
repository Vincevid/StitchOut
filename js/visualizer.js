import { THREAD_LIBRARY } from './threadLibrary.js';
import { openThreadPicker } from './threadPicker.js';

const VISUALIZER_PADDING = 40;
const DEFAULT_STITCHES_PER_SECOND = 100;

// Default palette for color changes (when no specific color is set)
const DEFAULT_COLOR_SEQUENCE = [
  '#2d5a27', // Forest Green
  '#e67e22', // Orange
  '#c0392b', // Red
  '#8e44ad', // Purple
  '#2980b9', // Blue
  '#16a085', // Teal
  '#d35400', // Dark Orange
  '#27ae60', // Green
  '#e74c3c', // Light Red
  '#9b59b6', // Violet
];

let vizState = {
  parsed: null,
  isPlaying: false,
  isRecording: false,
  currentStitch: 0,
  animationId: null,
  speed: 1,
  colors: [],
  bgColor: '#ffffff',
  lastFrameTime: 0,
  stitchesPerSecond: DEFAULT_STITCHES_PER_SECOND,
};

// Track thread info for each color (null = custom hex)
let vizThreadInfo = [];

function initVisualizer(parsed) {
  vizState.parsed = parsed;
  vizState.currentStitch = 0;
  vizState.isPlaying = false;

  // Determine colors for each section
  const colorChanges = [0, ...parsed.colorChanges];
  vizState.colors = colorChanges.map((_, i) => DEFAULT_COLOR_SEQUENCE[i % DEFAULT_COLOR_SEQUENCE.length]);

  // Reset thread info tracking
  vizThreadInfo = vizState.colors.map(() => null);

  // Update color pickers UI
  updateColorPickersUI();

  // Add color markers to timeline
  updateColorMarkers();

  // Update stitch count display
  updateVizDisplay();
}

function updateColorPickersUI() {
  const container = document.getElementById('vizColors');
  if (!container || !vizState.parsed) return;

  // Initialize thread info array if needed
  if (vizThreadInfo.length !== vizState.colors.length) {
    vizThreadInfo = vizState.colors.map(color => {
      // Try to match to a thread from the library
      const thread = THREAD_LIBRARY.allColors.find(t => t.hex.toLowerCase() === color.toLowerCase());
      return thread || null;
    });
  }

  container.innerHTML = vizState.colors.map((color, i) => {
    const threadInfo = vizThreadInfo[i];
    const infoText = threadInfo ? `#${threadInfo.number} ${threadInfo.name}` : color.toUpperCase();

    return `
    <div class="viz-color-item">
      <div class="viz-color-swatch" style="background: ${color}" data-color-index="${i}"></div>
      <div class="viz-color-info">
        <span class="viz-color-label">Color ${i + 1}</span>
        <span class="viz-color-thread">${infoText}</span>
      </div>
    </div>
  `}).join('');

  // Add event listeners for custom thread picker
  container.querySelectorAll('.viz-color-swatch').forEach(swatch => {
    swatch.addEventListener('click', (e) => {
      const idx = parseInt(e.target.dataset.colorIndex);
      openThreadPicker(idx, vizState.colors[idx]);
    });
  });
}

function updateColorMarkers() {
  const container = document.getElementById('vizColorMarkers');
  if (!container || !vizState.parsed) return;

  const totalStitches = vizState.parsed.stitches.length;
  const colorChanges = vizState.parsed.colorChanges;

  container.innerHTML = colorChanges.map(idx => {
    const percent = (idx / totalStitches) * 100;
    return `<div class="viz-color-marker" style="left: ${percent}%"></div>`;
  }).join('');

  // Also update progress bar segments with thread colors
  updateProgressSegments();
}

function updateProgressSegments() {
  const container = document.getElementById('vizProgressSegments');
  if (!container || !vizState.parsed) return;

  const totalStitches = vizState.parsed.stitches.length;
  const colorChanges = [0, ...vizState.parsed.colorChanges, totalStitches];

  // Build segments with actual thread colors
  const segments = [];
  for (let i = 0; i < colorChanges.length - 1; i++) {
    const startIdx = colorChanges[i];
    const endIdx = colorChanges[i + 1];
    const width = ((endIdx - startIdx) / totalStitches) * 100;
    const color = vizState.colors[i] || DEFAULT_COLOR_SEQUENCE[i % DEFAULT_COLOR_SEQUENCE.length];

    segments.push(`<div class="viz-progress-segment" style="width: ${width}%; background: ${color};"></div>`);
  }

  container.innerHTML = segments.join('');
}

function updateVizDisplay() {
  if (!vizState.parsed) return;

  const total = vizState.parsed.stitches.length;
  const current = vizState.currentStitch;

  // Update stitch count
  const stitchCountEl = document.getElementById('vizStitchCount');
  if (stitchCountEl) {
    stitchCountEl.textContent = `${current.toLocaleString()} / ${total.toLocaleString()} stitches`;
  }

  // Update progress bar
  const progressBar = document.getElementById('vizProgressBar');
  if (progressBar) {
    progressBar.style.width = `${(current / total) * 100}%`;
  }

  // Update scrubber
  const scrubber = document.getElementById('vizScrubber');
  if (scrubber) {
    scrubber.value = (current / total) * 100;
  }

  // Update time display
  const timeEl = document.getElementById('vizTime');
  if (timeEl) {
    const totalSeconds = total / (vizState.stitchesPerSecond * vizState.speed);
    const currentSeconds = current / (vizState.stitchesPerSecond * vizState.speed);
    timeEl.textContent = `${formatTime(currentSeconds)} / ${formatTime(totalSeconds)}`;
  }
}

function formatTime(seconds) {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function getColorForStitch(stitchIndex) {
  if (!vizState.parsed) return vizState.colors[0] || '#000000';

  const colorChanges = [0, ...vizState.parsed.colorChanges];

  // Binary search for the color segment containing stitchIndex
  let lo = 0, hi = colorChanges.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >>> 1;
    if (colorChanges[mid] <= stitchIndex) lo = mid;
    else hi = mid - 1;
  }

  return vizState.colors[lo] || DEFAULT_COLOR_SEQUENCE[lo % DEFAULT_COLOR_SEQUENCE.length];
}

function renderVisualizerFrame() {
  const canvas = document.getElementById('canvas');
  if (!canvas || !vizState.parsed) return;

  const ctx = canvas.getContext('2d');
  const { bounds, stitches } = vizState.parsed;

  // Clear with background color
  ctx.fillStyle = vizState.bgColor;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Calculate scale to fit design with padding
  const padding = VISUALIZER_PADDING;
  const scaleX = (canvas.width - padding * 2) / bounds.width;
  const scaleY = (canvas.height - padding * 2) / bounds.height;
  const scale = Math.min(scaleX, scaleY);

  // Center the design
  const offsetX = (canvas.width - bounds.width * scale) / 2 - bounds.minX * scale;
  const offsetY = (canvas.height - bounds.height * scale) / 2 - bounds.minY * scale;

  // Transform Y to flip coordinate system
  const transformY = (y) => canvas.height - (y * scale + offsetY);

  // Draw stitches up to current point
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(2, scale * 0.3);

  let currentColor = getColorForStitch(0);
  ctx.strokeStyle = currentColor;
  ctx.beginPath();

  let penDown = false;
  let lastX = 0, lastY = 0;

  for (let i = 0; i <= vizState.currentStitch && i < stitches.length; i++) {
    const stitch = stitches[i];
    const sx = stitch.x * scale + offsetX;
    const sy = transformY(stitch.y);

    // Check for color change
    const newColor = getColorForStitch(i);
    if (newColor !== currentColor) {
      ctx.stroke();
      currentColor = newColor;
      ctx.strokeStyle = currentColor;
      ctx.beginPath();
      if (penDown) {
        ctx.moveTo(lastX, lastY);
      }
    }

    if (stitch.type === 'stitch') {
      if (penDown) {
        ctx.lineTo(sx, sy);
      } else {
        ctx.moveTo(sx, sy);
        penDown = true;
      }
      lastX = sx;
      lastY = sy;
    } else if (stitch.type === 'jump' || stitch.type === 'trim' || stitch.type === 'stop') {
      if (penDown) {
        ctx.stroke();
        ctx.beginPath();
      }
      ctx.moveTo(sx, sy);
      lastX = sx;
      lastY = sy;
      penDown = stitch.type !== 'stop';
    }
  }

  ctx.stroke();
}

function playVisualization() {
  if (!vizState.parsed) return;

  vizState.isPlaying = true;
  const btn = document.getElementById('vizPlayPause');
  if (btn) {
    btn.textContent = '\u23F8';
    btn.classList.add('playing');
  }

  vizState.lastFrameTime = performance.now();
  animateVisualization();
}

function pauseVisualization() {
  vizState.isPlaying = false;
  const btn = document.getElementById('vizPlayPause');
  if (btn) {
    btn.textContent = '\u25B6';
    btn.classList.remove('playing');
  }

  if (vizState.animationId) {
    cancelAnimationFrame(vizState.animationId);
    vizState.animationId = null;
  }
}

function stopVisualization() {
  pauseVisualization();
  vizState.currentStitch = 0;
  updateVizDisplay();
  renderVisualizerFrame();
}

function animateVisualization() {
  if (!vizState.isPlaying || !vizState.parsed) return;

  const now = performance.now();
  const deltaTime = (now - vizState.lastFrameTime) / 1000;
  vizState.lastFrameTime = now;

  // Calculate how many stitches to advance
  const stitchesToAdd = Math.floor(deltaTime * vizState.stitchesPerSecond * vizState.speed);

  if (stitchesToAdd > 0) {
    vizState.currentStitch = Math.min(
      vizState.currentStitch + stitchesToAdd,
      vizState.parsed.stitches.length - 1
    );

    updateVizDisplay();
    renderVisualizerFrame();

    // Check if finished - but keep playing if recording (export in progress)
    if (vizState.currentStitch >= vizState.parsed.stitches.length - 1 && !vizState.isRecording) {
      pauseVisualization();
      return;
    }
  }

  vizState.animationId = requestAnimationFrame(animateVisualization);
}

export {
  vizState,
  vizThreadInfo,
  DEFAULT_COLOR_SEQUENCE,
  initVisualizer,
  updateColorPickersUI,
  updateColorMarkers,
  updateProgressSegments,
  updateVizDisplay,
  formatTime,
  getColorForStitch,
  renderVisualizerFrame,
  playVisualization,
  pauseVisualization,
  stopVisualization,
  animateVisualization
};
