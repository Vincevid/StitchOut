import { parseEXP } from './expParser.js';
import { analyzeEmbroidery } from './analyzer.js';
import { render, setZoom, resetView, updateZoomDisplay, toggleFullscreen, getZoom, getPanX, setPanX, getPanY, setPanY, getIsPanning, setIsPanning, getIsFullscreen } from './renderer.js';
import { vizState, initVisualizer, updateVizDisplay, playVisualization, pauseVisualization, stopVisualization, renderVisualizerFrame } from './visualizer.js';
import { setupThreadPickerEvents } from './threadPicker.js';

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
  if (!file.name.toLowerCase().endsWith('.exp')) {
    alert('Please select an .EXP file');
    return;
  }

  const reader = new FileReader();
  reader.onload = (e) => {
    const parsed = parseEXP(e.target.result);
    const report = analyzeEmbroidery(parsed);
    updateUI(report, parsed);
  };
  reader.readAsArrayBuffer(file);

  // Show compact drop zone in header, hide main drop zone
  document.getElementById('dropZoneMain').style.display = 'none';
  document.getElementById('dropZone').style.display = 'inline-flex';
}

// ============================================
// UI Update
// ============================================
function updateUI(report, parsed) {
  currentParsed = parsed;
  currentReport = report;

  // Score
  const scoreCircle = document.getElementById('scoreCircle');
  const scoreValue = document.getElementById('scoreValue');
  const scoreSummary = document.getElementById('scoreSummary');

  scoreValue.textContent = report.score;
  scoreCircle.className = 'score-circle ' +
    (report.score >= 80 ? 'good' : report.score >= 60 ? 'medium' : 'poor');

  scoreSummary.textContent = report.score >= 80 ? 'Well Optimized Design' :
    report.score >= 60 ? 'Room for Improvement' : 'Needs Attention';

  // Score subtext with issue count
  const issueCount = report.issues.length;
  document.getElementById('scoreSubtext').textContent = issueCount === 0
    ? 'No issues detected'
    : `${issueCount} issue${issueCount > 1 ? 's' : ''} found`;

  // Detailed metrics
  const avgStitch = report.metrics.stitchLengths.avg * 0.1;
  const maxStitch = report.metrics.stitchLengths.max * 0.1;
  const efficiency = report.metrics.pathing.efficiency * 100;
  const density = report.metrics.density.overall;
  const hotspotCount = (report.metrics.hotspots?.warningCount || 0) + (report.metrics.hotspots?.dangerCount || 0);

  document.getElementById('metricsGrid').innerHTML = `
    <div class="metric-card">
      <div class="metric-label">Stitches</div>
      <div class="metric-value">${report.summary.totalStitches.toLocaleString()}</div>
      <div class="metric-sub">total count</div>
    </div>
    <div class="metric-card">
      <div class="metric-label">Colors</div>
      <div class="metric-value">${report.summary.colors}</div>
      <div class="metric-sub">${report.metrics.trims} trims</div>
    </div>
    <div class="metric-card">
      <div class="metric-label">Size</div>
      <div class="metric-value">${report.summary.widthIn}" \u00d7 ${report.summary.heightIn}"</div>
      <div class="metric-sub">${report.summary.width} \u00d7 ${report.summary.height}</div>
    </div>
    <div class="metric-card">
      <div class="metric-label">Avg Stitch</div>
      <div class="metric-value ${avgStitch < 1.5 || avgStitch > 5 ? 'warning' : ''}">${avgStitch.toFixed(2)}mm</div>
      <div class="metric-sub">Ideal: 2-4mm</div>
    </div>
    <div class="metric-card">
      <div class="metric-label">Max Stitch</div>
      <div class="metric-value ${maxStitch > 7 ? 'danger' : maxStitch > 5 ? 'warning' : ''}">${maxStitch.toFixed(1)}mm</div>
      <div class="metric-sub">Wearable max: 7mm</div>
    </div>
    <div class="metric-card">
      <div class="metric-label">Efficiency</div>
      <div class="metric-value ${efficiency < 70 ? 'warning' : 'good'}">${efficiency.toFixed(0)}%</div>
      <div class="metric-sub">Stitch vs travel</div>
    </div>
    <div class="metric-card">
      <div class="metric-label">Density</div>
      <div class="metric-value ${density > 5 ? 'danger' : density > 4 ? 'warning' : ''}">${density.toFixed(1)}</div>
      <div class="metric-sub">stitches/mm\u00b2</div>
    </div>
    <div class="metric-card">
      <div class="metric-label">Hotspots</div>
      <div class="metric-value ${hotspotCount > 5 ? 'danger' : hotspotCount > 0 ? 'warning' : 'good'}">${hotspotCount}</div>
      <div class="metric-sub">${report.metrics.hotspots?.dangerCount || 0} danger zones</div>
    </div>
  `;

  // Combined Issues & Solutions
  const issuesSolutionsList = document.getElementById('issuesSolutionsList');

  const issueRecommendationPairs = report.issues.map(issue => {
    let relatedRec = report.recommendations.find(rec => rec.category === issue.category);

    if (issue.category === 'stitch_length' && relatedRec) {
      const stitchRecs = report.recommendations.filter(r => r.category === 'stitch_length');
      if (issue.title.toLowerCase().includes('short')) {
        relatedRec = stitchRecs.find(r => r.title.toLowerCase().includes('minimum'));
      } else if (issue.title.toLowerCase().includes('long')) {
        relatedRec = stitchRecs.find(r => r.title.toLowerCase().includes('auto-split'));
      }
    }

    if (issue.category === 'color' && relatedRec) {
      const colorRecs = report.recommendations.filter(r => r.category === 'color');
      const issueTitle = issue.title.toLowerCase();
      if (issueTitle.includes('short')) {
        relatedRec = colorRecs.find(r => r.title.toLowerCase().includes('short'));
      } else if (issueTitle.includes('ping-pong') || issueTitle.includes('alternating')) {
        relatedRec = colorRecs.find(r => r.title.toLowerCase().includes('combine') || r.title.toLowerCase().includes('alternating'));
      } else if (issueTitle.includes('spatial') || issueTitle.includes('duplicate')) {
        relatedRec = colorRecs.find(r => r.title.toLowerCase().includes('group') || r.title.toLowerCase().includes('nearby'));
      }
    }

    return { issue, recommendation: relatedRec };
  });

  if (report.issues.length === 0) {
    issuesSolutionsList.innerHTML = `
      <div class="no-issues-card">
        <div class="icon">\u2713</div>
        <div class="message">No issues detected!</div>
        <div class="sub-message">This design looks ready for production</div>
      </div>
    `;
  } else {
    issuesSolutionsList.innerHTML = `<div class="issues-list">` + issueRecommendationPairs.map(({ issue, recommendation }) => {
      let stitchIndices = '';
      if (issue.locations && issue.locations.length > 0) {
        const indices = issue.locations.slice(0, 8).map(loc => `#${loc.index}`);
        const more = issue.locations.length > 8 ? ` +${issue.locations.length - 8} more` : '';
        stitchIndices = `<div class="issue-stitch-indices">\uD83D\uDCCD ${indices.join(', ')}${more}</div>`;
      }

      return `
      <div class="issue-solution-card ${issue.severity}">
        <div class="issue-section">
          <div class="issue-section-header">
            <div class="issue-section-icon">${issue.severity === 'error' ? '\u2715' : issue.severity === 'warning' ? '!' : 'i'}</div>
            <div class="issue-section-title">${issue.title}</div>
          </div>
          <div class="issue-section-desc">${issue.description}</div>
          ${stitchIndices}
          <div class="issue-section-impact">\u26A1 ${issue.impact}</div>
        </div>
        ${recommendation ? `
          <div class="solution-section">
            <div class="solution-header">
              <span class="solution-header-icon">\uD83D\uDCA1</span>
              <span>Solution</span>
            </div>
            <div class="solution-action">${recommendation.action}</div>
            <div class="solution-benefit">\u2713 ${recommendation.benefit}</div>
          </div>
        ` : ''}
      </div>
    `}).join('') + `</div>`;
  }

  // Render preview
  render(parsed, document.getElementById('canvas'), 'normal', report);

  // Show results
  document.getElementById('results').classList.add('visible');

  // Initialize visualizer with parsed data
  initVisualizer(parsed);
}

// ============================================
// Helper: re-render current view
// ============================================
function rerender() {
  if (!currentParsed) return;
  const canvas = document.getElementById('canvas');
  render(currentParsed, canvas, currentView, currentReport);
}

// ============================================
// Event Setup Functions
// ============================================
function setupFileUpload() {
  const dropZoneMain = document.getElementById('dropZoneMain');
  const dropZone = document.getElementById('dropZone');
  const fileInput = document.getElementById('fileInput');
  const fileInput2 = document.getElementById('fileInput2');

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
    if (e.dataTransfer.files.length) handleFile(e.dataTransfer.files[0]);
  });

  fileInput.addEventListener('change', (e) => {
    if (e.target.files.length) handleFile(e.target.files[0]);
  });

  // Compact drop zone in header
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
    if (e.dataTransfer.files.length) handleFile(e.dataTransfer.files[0]);
  });

  if (fileInput2) {
    fileInput2.addEventListener('change', (e) => {
      if (e.target.files.length) handleFile(e.target.files[0]);
    });
  }
}

function setupViewControls() {
  document.querySelectorAll('.view-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.view-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      currentView = btn.dataset.view;

      const vizControls = document.getElementById('visualizerControls');
      const zoomControls = document.getElementById('zoomControls');
      const zoomHint = document.getElementById('zoomHint');

      if (currentView === 'visualize') {
        vizControls.style.display = 'block';
        zoomControls.style.display = 'none';
        if (zoomHint) zoomHint.style.display = 'none';

        const canvas = document.getElementById('canvas');
        canvas.width = 700;
        canvas.height = 700;

        const vizSize = document.getElementById('vizSize');
        if (vizSize) vizSize.value = 'square';

        document.getElementById('canvasWrap').style.cursor = 'default';

        if (currentParsed) renderVisualizerFrame();
      } else {
        vizControls.style.display = 'none';
        zoomControls.style.display = 'flex';
        if (zoomHint) zoomHint.style.display = 'block';

        if (vizState.isPlaying) pauseVisualization();

        const canvas = document.getElementById('canvas');
        canvas.width = 700;
        canvas.height = 700;

        document.getElementById('canvasWrap').style.cursor = 'grab';

        rerender();
      }
    });
  });
}

function setupVisualizerControls() {
  document.getElementById('vizPlayPause').addEventListener('click', () => {
    if (vizState.isPlaying) {
      pauseVisualization();
    } else {
      if (vizState.parsed && vizState.currentStitch >= vizState.parsed.stitches.length - 1) {
        vizState.currentStitch = 0;
      }
      playVisualization();
    }
  });

  document.getElementById('vizStop').addEventListener('click', stopVisualization);

  document.getElementById('vizSpeed').addEventListener('change', (e) => {
    vizState.speed = parseFloat(e.target.value);
    updateVizDisplay();
  });

  document.getElementById('vizScrubber').addEventListener('input', (e) => {
    if (!vizState.parsed) return;
    const percent = parseFloat(e.target.value);
    vizState.currentStitch = Math.floor((percent / 100) * (vizState.parsed.stitches.length - 1));
    updateVizDisplay();
    renderVisualizerFrame();
  });

  document.getElementById('vizBgColor').addEventListener('input', (e) => {
    vizState.bgColor = e.target.value;
    if (!vizState.isPlaying) renderVisualizerFrame();
  });

  document.getElementById('vizSize').addEventListener('change', (e) => {
    const canvas = document.getElementById('canvas');
    switch (e.target.value) {
      case 'square':
        canvas.width = 700; canvas.height = 700; break;
      case 'vertical':
        canvas.width = 394; canvas.height = 700; break;
      case 'landscape':
        canvas.width = 700; canvas.height = 394; break;
    }
    if (!vizState.isPlaying) renderVisualizerFrame();
  });
}

function setupZoomControls() {
  document.getElementById('zoomIn').addEventListener('click', () => {
    setZoom(getZoom() * 1.5);
    rerender();
  });

  document.getElementById('zoomOut').addEventListener('click', () => {
    setZoom(getZoom() / 1.5);
    rerender();
  });

  document.getElementById('zoomReset').addEventListener('click', () => {
    resetView();
    rerender();
  });

  // Fullscreen
  document.getElementById('fullscreenBtn').addEventListener('click', () => {
    toggleFullscreen();
    rerender();
  });
  document.getElementById('closeFullscreen').addEventListener('click', () => {
    toggleFullscreen();
    rerender();
  });

  // Mouse wheel zoom
  document.getElementById('canvasWrap').addEventListener('wheel', (e) => {
    e.preventDefault();
    if (currentView === 'visualize') return;
    const delta = e.deltaY > 0 ? 0.9 : 1.1;
    setZoom(getZoom() * delta, e.clientX, e.clientY);
    rerender();
  }, { passive: false });

  // Pan with mouse drag
  const canvasWrap = document.getElementById('canvasWrap');

  canvasWrap.addEventListener('mousedown', (e) => {
    if (currentView === 'visualize') return;
    if (e.button === 0) {
      setIsPanning(true);
      lastMouseX = e.clientX;
      lastMouseY = e.clientY;
      canvasWrap.style.cursor = 'grabbing';
    }
  });

  document.addEventListener('mousemove', (e) => {
    if (getIsPanning() && currentView !== 'visualize') {
      const dx = e.clientX - lastMouseX;
      const dy = e.clientY - lastMouseY;
      setPanX(getPanX() + dx);
      setPanY(getPanY() + dy);
      lastMouseX = e.clientX;
      lastMouseY = e.clientY;
      rerender();
    }
  });

  document.addEventListener('mouseup', () => {
    setIsPanning(false);
    if (currentView !== 'visualize') {
      canvasWrap.style.cursor = 'grab';
    }
  });

  // Double-click to reset
  canvasWrap.addEventListener('dblclick', () => {
    if (currentView !== 'visualize') {
      resetView();
      rerender();
    }
  });
}

function setupKeyboardShortcuts() {
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && getIsFullscreen()) {
      toggleFullscreen();
      rerender();
    } else if (e.key === '+' || e.key === '=') {
      setZoom(getZoom() * 1.2);
      rerender();
    } else if (e.key === '-') {
      setZoom(getZoom() / 1.2);
      rerender();
    } else if (e.key === '0') {
      resetView();
      rerender();
    }
  });

  window.addEventListener('resize', () => {
    if (getIsFullscreen() && currentParsed) {
      const canvas = document.getElementById('canvas');
      canvas.width = window.innerWidth - 40;
      canvas.height = window.innerHeight - 40;
      rerender();
    }
  });
}

// ============================================
// Initialize App
// ============================================
document.addEventListener('DOMContentLoaded', () => {
  setupFileUpload();
  setupViewControls();
  setupVisualizerControls();
  setupZoomControls();
  setupKeyboardShortcuts();
  setupThreadPickerEvents();
});
