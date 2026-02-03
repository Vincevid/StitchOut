import { THREAD_LIBRARY } from './threadLibrary.js';

let vizState = {
  parsed: null,
  isPlaying: false,
  isRecording: false,  // Track if we're recording for export
  currentStitch: 0,
  animationId: null,
  speed: 1,
  colors: [],
  bgColor: '#ffffff',
  lastFrameTime: 0,
  stitchesPerSecond: 100, // Base rate: 100 stitches/sec = 60 sec for 6000 stitches
};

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

// Track thread info for each color (null = custom hex)
let vizThreadInfo = [];

function updateColorPickersUI() {
  const container = document.getElementById('vizColors');
  if (!container || !vizState.parsed) return;
  
  // Initialize thread info array if needed
  if (vizThreadInfo.length !== vizState.colors.length) {
    vizThreadInfo = vizState.colors.map(color => {
      // Try to match to a thread
      const thread = THREAD_PALETTE.colors.find(t => t.hex.toLowerCase() === color.toLowerCase());
      return thread || null;
    });
  }
  
  container.innerHTML = vizState.colors.map((color, i) => {
    const threadInfo = vizThreadInfo[i];
    let infoText;
    if (threadInfo) {
      infoText = `#${threadInfo.id} ${threadInfo.name}`;
    } else {
      infoText = color.toUpperCase();
    }
    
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

// ============================================

export { 
  vizState,
  initVisualizer,
  updateColorPickersUI,
  playVisualization,
  pauseVisualization,
  stopVisualization,
  renderVisualizerFrame,
  getColorForStitch,
  updateColorMarkers
};
