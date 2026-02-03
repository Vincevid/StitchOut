import { parseEXP, getColorGroups } from './expParser.js';
import { analyzeEmbroidery } from './analyzer.js';
import { render, setZoom, resetView, updateZoomDisplay, toggleFullscreen, getZoom, setPanX, setPanY, setIsPanning } from './renderer.js';
import { vizState, initVisualizer, playVisualization, pauseVisualization, stopVisualization, renderVisualizerFrame } from './visualizer.js';
import { THREAD_LIBRARY } from './threadLibrary.js';
import { openThreadPicker } from './threadPicker.js';

// ============================================
// Global App State
// ============================================
let currentParsed = null;
let currentReport = null;
let currentView = 'normal';
let lastMouseX = 0;
let lastMouseY = 0;

// ============================================
// File Handling
// ============================================
function handleFile(file) {
  if (!file.name.endsWith('.exp') && !file.name.endsWith('.EXP')) {
    alert('Please select a valid .EXP file');
    return;
  }

  const reader = new FileReader();
  reader.onload = (e) => {
    try {
      const buffer = e.target.result;
      const parsed = parseEXP(buffer);

      if (!parsed) {
        alert('Failed to parse EXP file');
        return;
      }

      currentParsed = parsed;
      const report = analyzeEmbroidery(parsed);
      currentReport = report;

      updateUI(report, parsed);

      // Show results
      document.getElementById('results').classList.add('visible');
      document.getElementById('dropZone').style.display = 'inline-flex';
    } catch (error) {
      console.error('Error parsing file:', error);
      alert('Error parsing file: ' + error.message);
    }
  };
  reader.readAsArrayBuffer(file);
}

// ============================================
// UI Update
// ============================================
function updateUI(report, parsed) {
  // Update score display
  const scoreCircle = document.getElementById('scoreCircle');
  const scoreValue = document.getElementById('scoreValue');
  const scoreSummary = document.getElementById('scoreSummary');
  const scoreSubtext = document.getElementById('scoreSubtext');

  scoreValue.textContent = Math.round(report.score);
  scoreSummary.textContent = report.summary;
  scoreSubtext.textContent = report.subtext;

  // Update score circle color
  scoreCircle.className = 'score-circle';
  if (report.score >= 80) scoreCircle.classList.add('good');
  else if (report.score >= 60) scoreCircle.classList.add('medium');
  else scoreCircle.classList.add('poor');

  // Update metrics grid
  const metricsGrid = document.getElementById('metricsGrid');
  metricsGrid.innerHTML = '';
  report.metrics.forEach(metric => {
    const card = document.createElement('div');
    card.className = 'metric-card';
    card.innerHTML = `
      <div class="metric-label">${metric.label}</div>
      <div class="metric-value ${metric.status}">${metric.value}</div>
      <div class="metric-sub">${metric.sublabel || ''}</div>
    `;
    metricsGrid.appendChild(card);
  });

  // Update issues/solutions
  const issuesList = document.querySelector('.issues-list') ||
    (() => {
      const el = document.createElement('div');
      el.className = 'issues-list';
      const panel = document.querySelector('.issues-solutions-panel');
      panel.innerHTML = '';
      panel.appendChild(el);
      return el;
    })();

  if (report.issues && report.issues.length > 0) {
    issuesList.innerHTML = report.issues.map(issue => `
      <div class="issue-solution-card ${issue.type}">
        <div class="issue-section">
          <div class="issue-section-header">
            <div class="issue-section-icon">${issue.icon}</div>
            <div class="issue-section-title">${issue.title}</div>
          </div>
          <div class="issue-section-desc">${issue.description}</div>
          <div class="issue-section-impact">${issue.impact}</div>
        </div>
        <div class="solution-section">
          <div class="solution-header">
            <span class="solution-header-icon">💡</span>
            Solution
          </div>
          <div class="solution-action">${issue.solution}</div>
          <div class="solution-benefit">✓ ${issue.benefit}</div>
        </div>
      </div>
    `).join('');
  } else {
    issuesList.innerHTML = `
      <div class="no-issues-card">
        <div class="icon">✨</div>
        <div class="message">Perfect Embroidery!</div>
        <div class="sub-message">No issues detected in this design</div>
      </div>
    `;
  }

  // Render canvas
  const canvas = document.getElementById('canvas');
  if (canvas) {
    render(parsed, canvas, currentView, report);
  }

  // Initialize visualizer
  initVisualizer(parsed);
}

// ============================================
// Event Setup Functions
// ============================================
function setupFileUpload() {
  const dropZoneMain = document.getElementById('dropZoneMain');
  const dropZone = document.getElementById('dropZone');
  const fileInput = document.getElementById('fileInput');
  const fileInput2 = document.getElementById('fileInput2');

  // Main drop zone
  if (dropZoneMain) {
    dropZoneMain.addEventListener('dragover', (e) => {
      e.preventDefault();
      dropZoneMain.classList.add('dragover');
    });
    dropZoneMain.addEventListener('dragleave', () => {
      dropZoneMain.classList.remove('dragover');
    });
    dropZoneMain.addEventListener('drop', (e) => {
      e.preventDefault();
      dropZoneMain.classList.remove('dragover');
      const files = e.dataTransfer.files;
      if (files.length > 0) {
        handleFile(files[0]);
      }
    });
  }

  // File input
  if (fileInput) {
    fileInput.addEventListener('change', (e) => {
      if (e.target.files.length > 0) {
        handleFile(e.target.files[0]);
      }
    });
  }

  // Header drop zone
  if (dropZone && fileInput2) {
    dropZone.addEventListener('dragover', (e) => {
      e.preventDefault();
      dropZone.classList.add('dragover');
    });
    dropZone.addEventListener('dragleave', () => {
      dropZone.classList.remove('dragover');
    });
    dropZone.addEventListener('drop', (e) => {
      e.preventDefault();
      dropZone.classList.remove('dragover');
      const files = e.dataTransfer.files;
      if (files.length > 0) {
        handleFile(files[0]);
      }
    });

    fileInput2.addEventListener('change', (e) => {
      if (e.target.files.length > 0) {
        handleFile(e.target.files[0]);
      }
    });
  }
}

function setupViewControls() {
  document.querySelectorAll('.view-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      if (!currentParsed) return;

      document.querySelectorAll('.view-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');

      currentView = btn.dataset.view;

      if (currentView === 'visualize') {
        // Handle visualizer mode
      } else {
        const canvas = document.getElementById('canvas');
        if (canvas) {
          render(currentParsed, canvas, currentView, currentReport);
        }
      }
    });
  });
}

function setupVisualizerControls() {
  const vizPlayPause = document.getElementById('vizPlayPause');
  const vizStop = document.getElementById('vizStop');
  const vizSpeed = document.getElementById('vizSpeed');

  if (vizPlayPause) {
    vizPlayPause.addEventListener('click', () => {
      if (vizState.isPlaying) {
        pauseVisualization();
        vizPlayPause.textContent = '▶';
      } else {
        playVisualization();
        vizPlayPause.textContent = '⏸';
      }
    });
  }

  if (vizStop) {
    vizStop.addEventListener('click', () => {
      stopVisualization();
      if (vizPlayPause) vizPlayPause.textContent = '▶';
    });
  }

  if (vizSpeed) {
    vizSpeed.addEventListener('change', (e) => {
      vizState.speed = parseFloat(e.target.value);
    });
  }
}

function setupZoomControls() {
  const zoomIn = document.getElementById('zoomIn');
  const zoomOut = document.getElementById('zoomOut');
  const zoomReset = document.getElementById('zoomReset');
  const fullscreenBtn = document.getElementById('fullscreenBtn');
  const canvasWrap = document.querySelector('.canvas-wrap');
  const canvas = document.getElementById('canvas');

  if (zoomIn) {
    zoomIn.addEventListener('click', () => {
      if (currentParsed && canvas) {
        const newZoom = getZoom() * 1.2;
        setZoom(newZoom, canvas.width / 2, canvas.height / 2);
        render(currentParsed, canvas, currentView, currentReport);
      }
    });
  }

  if (zoomOut) {
    zoomOut.addEventListener('click', () => {
      if (currentParsed && canvas) {
        const newZoom = getZoom() / 1.2;
        setZoom(newZoom, canvas.width / 2, canvas.height / 2);
        render(currentParsed, canvas, currentView, currentReport);
      }
    });
  }

  if (zoomReset) {
    zoomReset.addEventListener('click', () => {
      resetView();
      if (currentParsed && canvas) {
        render(currentParsed, canvas, currentView, currentReport);
      }
    });
  }

  if (fullscreenBtn) {
    fullscreenBtn.addEventListener('click', () => {
      toggleFullscreen();
    });
  }

  // Zoom with mouse wheel
  if (canvasWrap) {
    canvasWrap.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (!currentParsed || !canvas) return;

      const delta = e.deltaY > 0 ? 0.9 : 1.1;
      const newZoom = getZoom() * delta;
      setZoom(newZoom, e.clientX - canvasWrap.getBoundingClientRect().left,
                       e.clientY - canvasWrap.getBoundingClientRect().top);
      render(currentParsed, canvas, currentView, currentReport);
    });

    // Pan
    canvasWrap.addEventListener('mousedown', (e) => {
      if (e.button === 0) {
        setIsPanning(true);
        lastMouseX = e.clientX;
        lastMouseY = e.clientY;
      }
    });

    document.addEventListener('mousemove', (e) => {
      if (!currentParsed || !canvas) return;
      const canvasWrap = document.querySelector('.canvas-wrap');
      if (!canvasWrap) return;

      if (getIsPanning) {
        const dx = e.clientX - lastMouseX;
        const dy = e.clientY - lastMouseY;
        setPanX(getPanX + dx);
        setPanY(getPanY + dy);
        lastMouseX = e.clientX;
        lastMouseY = e.clientY;
        render(currentParsed, canvas, currentView, currentReport);
      }
    });

    document.addEventListener('mouseup', () => {
      setIsPanning(false);
    });
  }
}

function setupKeyboardShortcuts() {
  document.addEventListener('keydown', (e) => {
    // ESC to exit fullscreen
    if (e.key === 'Escape') {
      const canvasWrap = document.querySelector('.canvas-wrap.fullscreen');
      if (canvasWrap) {
        toggleFullscreen();
      }
    }

    // Spacebar to play/pause visualizer
    if (e.code === 'Space' && currentView === 'visualize') {
      e.preventDefault();
      const vizPlayPause = document.getElementById('vizPlayPause');
      if (vizPlayPause) vizPlayPause.click();
    }
  });

  window.addEventListener('resize', () => {
    if (currentParsed && document.querySelector('.canvas-wrap.fullscreen')) {
      const canvas = document.getElementById('canvas');
      if (canvas) {
        render(currentParsed, canvas, currentView, currentReport);
      }
    }
  });
}

// ============================================
// Initialize App
// ============================================
document.addEventListener('DOMContentLoaded', () => {
  console.log('StitchOut initialized');

  // Create canvas if it doesn't exist
  const previewContainer = document.querySelector('.preview-container');
  if (previewContainer && !document.getElementById('canvas')) {
    const canvas = document.createElement('canvas');
    canvas.id = 'canvas';
    canvas.style.maxWidth = '100%';
    canvas.style.maxHeight = '100%';
    const canvasWrap = previewContainer.querySelector('.canvas-wrap');
    if (canvasWrap) {
      canvasWrap.appendChild(canvas);
    }
  }

  // Setup all event listeners
  setupFileUpload();
  setupViewControls();
  setupVisualizerControls();
  setupZoomControls();
  setupKeyboardShortcuts();
});
