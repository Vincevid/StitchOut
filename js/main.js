import { parseEXP } from './expParser.js';
import { parsePES } from './pesParser.js';
import { parseDST } from './dstParser.js';
import { parseJEF } from './jefParser.js';
import { parseVP3 } from './vp3Parser.js';
import { analyzeEmbroidery } from './analyzer.js';
import { render, setZoom, resetView, updateZoomDisplay, toggleFullscreen, viewState } from './renderer.js';
import { vizState, initVisualizer, updateVizDisplay, playVisualization, pauseVisualization, stopVisualization, renderVisualizerFrame } from './visualizer.js';
import { setupThreadPickerEvents } from './threadPicker.js';
import { setupExportEvents } from './export.js';
import { initAnalytics, trackEvent } from './analytics.js';

const DEFAULT_CANVAS_SIZE = 700;
const FORMSUBMIT_ENDPOINT = 'https://formsubmit.co/ajax/ae569794a868cf383302d385ead519bd';

// ============================================
// Global App State
// ============================================
let currentParsed = null;
let currentReport = null;
let currentView = 'normal';
let lastMouseX = 0;
let lastMouseY = 0;
let problemsFlags = { density: true, issues: true, stacking: true };

// ============================================
// File Handling
// ============================================
function handleFile(file) {
  const ext = file.name.toLowerCase().slice(file.name.lastIndexOf('.'));
  const SUPPORTED = new Set(['.exp', '.pes', '.dst', '.jef', '.vp3']);
  if (!SUPPORTED.has(ext)) {
    trackEvent('Invalid File', { filename: file.name });
    alert('Please select an .EXP, .PES, .DST, .JEF, or .VP3 file');
    return;
  }

  const reader = new FileReader();
  reader.onload = (e) => {
    try {
      const parsers = { '.pes': parsePES, '.dst': parseDST, '.jef': parseJEF, '.vp3': parseVP3 };
      const parsed = (parsers[ext] || parseEXP)(e.target.result);
      const report = analyzeEmbroidery(parsed);
      updateUI(report, parsed, file.name);
      trackEvent('File Upload', {
        stitches: report.summary.totalStitches,
        colors: report.summary.colors,
        score: report.score
      });
      if (report.issues.length > 0) {
        const categories = [...new Set(report.issues.map(i => i.category))];
        trackEvent('Issues Detected', {
          count: report.issues.length,
          categories: categories.join(','),
          errors: report.issues.filter(i => i.severity === 'error').length,
          warnings: report.issues.filter(i => i.severity === 'warning').length
        });
      }
    } catch (err) {
      console.error('Error processing file:', err);
      alert('Error processing file: ' + err.message);
    }
  };
  reader.onerror = (e) => {
    console.error('Error reading file:', e);
    alert('Error reading file. Please try again.');
  };
  reader.readAsArrayBuffer(file);

  // Show compact drop zone in header, hide main drop zone and intro
  document.getElementById('dropZoneMain').style.display = 'none';
  document.getElementById('dropZone').style.display = 'inline-flex';
  const introSection = document.getElementById('introSection');
  if (introSection) introSection.style.display = 'none';
}

// ============================================
// Score Helpers
// ============================================
function getScoreClass(score) {
  if (score >= 80) return 'good';
  if (score >= 60) return 'medium';
  return 'poor';
}

function getScoreLabel(score) {
  if (score >= 80) return 'Well Optimized Design';
  if (score >= 60) return 'Room for Improvement';
  return 'Needs Attention';
}

function renderIssueCard({ issue, recommendation }) {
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
  `;
}

// ============================================
// UI Update
// ============================================
function updateUI(report, parsed, fileName) {
  currentParsed = parsed;
  currentReport = report;

  // Score
  const scoreCircle = document.getElementById('scoreCircle');
  const scoreValue = document.getElementById('scoreValue');
  const scoreSummary = document.getElementById('scoreSummary');

  scoreValue.textContent = report.score;
  scoreCircle.className = 'score-circle ' + getScoreClass(report.score);
  scoreSummary.textContent = getScoreLabel(report.score);

  if (fileName) document.getElementById('analysisFileName').textContent = fileName;

  // Score subtext with issue count
  const issueCount = report.issues.length;
  document.getElementById('scoreSubtext').textContent = issueCount === 0
    ? 'No issues detected'
    : `${issueCount} issue${issueCount > 1 ? 's' : ''} found`;

  // Detailed metrics (data-driven)
  const avgStitch = report.metrics.stitchLengths.avg * 0.1;
  const maxStitch = report.metrics.stitchLengths.max * 0.1;
  const efficiency = report.metrics.pathing.efficiency * 100;
  const density = report.metrics.density.overall;
  const hotspotCount = (report.metrics.hotspots?.warningCount || 0) + (report.metrics.hotspots?.dangerCount || 0);

  const metricCards = [
    { label: 'Stitches', value: report.summary.totalStitches.toLocaleString(), sub: 'total count' },
    { label: 'Colors', value: report.summary.colors, sub: `${report.metrics.trims} trims` },
    { label: 'Size', value: `${report.summary.widthIn}" \u00d7 ${report.summary.heightIn}"`, sub: `${report.summary.width} \u00d7 ${report.summary.height}` },
    { label: 'Avg Stitch', value: `${avgStitch.toFixed(2)}mm`, sub: 'Ideal: 2-4mm', cls: avgStitch < 1.5 || avgStitch > 5 ? 'warning' : '' },
    { label: 'Max Stitch', value: `${maxStitch.toFixed(1)}mm`, sub: 'Wearable max: 7mm', cls: maxStitch > 7 ? 'danger' : maxStitch > 5 ? 'warning' : '' },
    { label: 'Efficiency', value: `${efficiency.toFixed(0)}%`, sub: 'Stitch vs travel', cls: efficiency < 70 ? 'warning' : 'good' },
    { label: 'Density', value: density.toFixed(1), sub: 'stitches/mm\u00b2', cls: density > 5 ? 'danger' : density > 4 ? 'warning' : '' },
    { label: 'Hotspots', value: hotspotCount, sub: `${report.metrics.hotspots?.dangerCount || 0} danger zones`, cls: hotspotCount > 5 ? 'danger' : hotspotCount > 0 ? 'warning' : 'good' },
  ];

  document.getElementById('metricsGrid').innerHTML = metricCards.map(m =>
    `<div class="metric-card"><div class="metric-label">${m.label}</div><div class="metric-value ${m.cls || ''}">${m.value}</div><div class="metric-sub">${m.sub}</div></div>`
  ).join('');

  // Combined Issues & Solutions
  const issuesSolutionsList = document.getElementById('issuesSolutionsList');

  const issueRecommendationPairs = report.issues.map(issue => {
    const relatedRec = report.recommendations.find(r => r.subcategory === issue.subcategory);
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
    issuesSolutionsList.innerHTML = `<div class="issues-list">${issueRecommendationPairs.map(renderIssueCard).join('')}</div>`;
  }

  // Render preview
  render(parsed, document.getElementById('canvas'), 'normal', report);

  // Show results
  document.getElementById('results').classList.add('visible');

  // Enable feedback button after file upload
  document.getElementById('feedbackBtn').disabled = false;

  // Initialize visualizer with parsed data
  initVisualizer(parsed);
}

// ============================================
// Helper: re-render current view
// ============================================
function rerender() {
  if (!currentParsed) return;
  const canvas = document.getElementById('canvas');
  render(currentParsed, canvas, currentView, currentReport, problemsFlags);
}

// ============================================
// Event Setup Functions
// ============================================
function addDropHandlers(element, onDrop) {
  element.addEventListener('dragover', (e) => {
    e.preventDefault();
    element.classList.add('dragover');
  });
  element.addEventListener('dragleave', () => {
    element.classList.remove('dragover');
  });
  element.addEventListener('drop', (e) => {
    e.preventDefault();
    element.classList.remove('dragover');
    if (e.dataTransfer.files.length) onDrop(e.dataTransfer.files[0]);
  });
}

function setupFileUpload() {
  addDropHandlers(document.getElementById('dropZoneMain'), handleFile);
  addDropHandlers(document.getElementById('dropZone'), handleFile);

  document.getElementById('fileInput').addEventListener('change', (e) => {
    if (e.target.files.length) handleFile(e.target.files[0]);
  });

  const fileInput2 = document.getElementById('fileInput2');
  if (fileInput2) {
    fileInput2.addEventListener('change', (e) => {
      if (e.target.files.length) handleFile(e.target.files[0]);
    });
  }
}

const VIEW_DESCRIPTIONS = {
  normal:   "Faithful rendering using the design's original thread colors.",
  sequence: "Stitches colored by sew order — red → magenta traces the embroidery path from start to finish.",
  problems: null, // replaced by toggle checkboxes
  visualize: "Animates the design being sewn stitch by stitch. Use the controls below to play, pause, or export.",
};

function updateViewInfoBar(view) {
  const description = document.getElementById('viewDescription');
  const toggles = document.getElementById('problemsToggles');
  if (!description || !toggles) return;

  if (view === 'problems') {
    description.style.display = 'none';
    toggles.style.display = 'flex';
  } else {
    description.textContent = VIEW_DESCRIPTIONS[view] || '';
    description.style.display = 'block';
    toggles.style.display = 'none';
  }
}

function activateVisualizeMode() {
  document.getElementById('visualizerControls').style.display = 'block';
  document.getElementById('zoomControls').style.display = 'none';
  const zoomHint = document.getElementById('zoomHint');
  if (zoomHint) zoomHint.style.display = 'none';
  const problemsLegend = document.getElementById('problemsLegend');
  if (problemsLegend) problemsLegend.style.display = 'none';

  const canvas = document.getElementById('canvas');
  canvas.width = DEFAULT_CANVAS_SIZE;
  canvas.height = DEFAULT_CANVAS_SIZE;

  const vizSize = document.getElementById('vizSize');
  if (vizSize) vizSize.value = 'square';

  document.getElementById('canvasWrap').style.cursor = 'default';
  if (currentParsed) renderVisualizerFrame();
}

function activateAnalysisMode() {
  document.getElementById('visualizerControls').style.display = 'none';
  document.getElementById('zoomControls').style.display = 'flex';
  const zoomHint = document.getElementById('zoomHint');
  if (zoomHint) zoomHint.style.display = 'block';

  if (vizState.isPlaying) pauseVisualization();

  const canvas = document.getElementById('canvas');
  canvas.width = DEFAULT_CANVAS_SIZE;
  canvas.height = DEFAULT_CANVAS_SIZE;

  document.getElementById('canvasWrap').style.cursor = 'grab';
  rerender();
}

function setupViewControls() {
  document.querySelectorAll('.view-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.view-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      currentView = btn.dataset.view;
      trackEvent('View Mode', { mode: currentView });
      updateViewInfoBar(currentView);

      if (currentView === 'visualize') {
        activateVisualizeMode();
      } else {
        activateAnalysisMode();
      }
    });
  });
}

function setupVisualizerControls() {
  document.getElementById('vizPlayPause').addEventListener('click', () => {
    if (vizState.isPlaying) {
      pauseVisualization();
      trackEvent('Visualizer', { action: 'pause' });
    } else {
      if (vizState.parsed && vizState.currentStitch >= vizState.parsed.stitches.length - 1) {
        vizState.currentStitch = 0;
      }
      playVisualization();
      trackEvent('Visualizer', { action: 'play' });
    }
  });

  document.getElementById('vizStop').addEventListener('click', stopVisualization);

  document.getElementById('vizSpeed').addEventListener('change', (e) => {
    vizState.speed = parseFloat(e.target.value);
    updateVizDisplay();
    trackEvent('Speed Changed', { speed: e.target.value });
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
        canvas.width = DEFAULT_CANVAS_SIZE; canvas.height = DEFAULT_CANVAS_SIZE; break;
      case 'vertical':
        canvas.width = 394; canvas.height = DEFAULT_CANVAS_SIZE; break;
      case 'landscape':
        canvas.width = DEFAULT_CANVAS_SIZE; canvas.height = 394; break;
    }
    if (!vizState.isPlaying) renderVisualizerFrame();
    trackEvent('Canvas Size', { size: e.target.value });
  });
}

function setupZoomControls() {
  document.getElementById('zoomIn').addEventListener('click', () => {
    setZoom(viewState.zoom * 1.5);
    rerender();
  });

  document.getElementById('zoomOut').addEventListener('click', () => {
    setZoom(viewState.zoom / 1.5);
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
    trackEvent('Fullscreen Toggled');
  });
  document.getElementById('closeFullscreen').addEventListener('click', () => {
    toggleFullscreen();
    rerender();
  });

  setupMouseWheelZoom();
  setupPanDrag();
}

function setupMouseWheelZoom() {
  document.getElementById('canvasWrap').addEventListener('wheel', (e) => {
    e.preventDefault();
    if (currentView === 'visualize') return;
    const delta = e.deltaY > 0 ? 0.9 : 1.1;
    setZoom(viewState.zoom * delta, e.clientX, e.clientY);
    rerender();
  }, { passive: false });
}

function setupPanDrag() {
  const canvasWrap = document.getElementById('canvasWrap');

  canvasWrap.addEventListener('mousedown', (e) => {
    if (currentView === 'visualize') return;
    if (e.button === 0) {
      viewState.isPanning = true;
      lastMouseX = e.clientX;
      lastMouseY = e.clientY;
      canvasWrap.style.cursor = 'grabbing';
    }
  });

  document.addEventListener('mousemove', (e) => {
    if (viewState.isPanning && currentView !== 'visualize') {
      const dx = e.clientX - lastMouseX;
      const dy = e.clientY - lastMouseY;
      viewState.panX += dx;
      viewState.panY += dy;
      lastMouseX = e.clientX;
      lastMouseY = e.clientY;
      rerender();
    }
  });

  document.addEventListener('mouseup', () => {
    viewState.isPanning = false;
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
    if (e.key === 'Escape') {
      if (viewState.isFullscreen) {
        toggleFullscreen();
        rerender();
      } else if (document.getElementById('feedbackOverlay').classList.contains('active')) {
        closeFeedbackModal();
      }
    } else if (e.key === '+' || e.key === '=') {
      setZoom(viewState.zoom * 1.2);
      rerender();
    } else if (e.key === '-') {
      setZoom(viewState.zoom / 1.2);
      rerender();
    } else if (e.key === '0') {
      resetView();
      rerender();
    }
  });

  window.addEventListener('resize', () => {
    if (viewState.isFullscreen && currentParsed) {
      const canvas = document.getElementById('canvas');
      canvas.width = window.innerWidth - 40;
      canvas.height = window.innerHeight - 40;
      rerender();
    }
  });
}

// ============================================
// Problems View Controls
// ============================================
function setupProblemsControls() {
  const toggleMap = { toggleDensity: 'density', toggleIssues: 'issues', toggleStacking: 'stacking' };
  for (const [id, key] of Object.entries(toggleMap)) {
    document.getElementById(id)?.addEventListener('change', (e) => {
      problemsFlags[key] = e.target.checked;
      if (currentView === 'problems') rerender();
    });
  }
}

// ============================================
// Feedback Modal
// ============================================
function openFeedbackModal() {
  const overlay = document.getElementById('feedbackOverlay');
  const form = document.getElementById('feedbackForm');
  const success = document.getElementById('feedbackSuccess');

  form.style.display = 'block';
  success.style.display = 'none';
  document.getElementById('feedbackMessage').value = '';
  overlay.classList.add('active');
  document.getElementById('feedbackMessage').focus();
  trackEvent('Feedback', { action: 'open' });
}

function closeFeedbackModal() {
  document.getElementById('feedbackOverlay').classList.remove('active');
}

async function submitFeedback(e) {
  e.preventDefault();

  const submitBtn = document.getElementById('feedbackSubmit');
  const message = document.getElementById('feedbackMessage').value.trim();

  if (!message) return;

  submitBtn.disabled = true;
  submitBtn.textContent = 'Sending...';

  try {
    const response = await fetch(FORMSUBMIT_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      },
      body: JSON.stringify({
        message: message,
        _subject: 'EXP Analyzer Feedback'
      })
    });

    if (response.ok) {
      document.getElementById('feedbackForm').style.display = 'none';
      document.getElementById('feedbackSuccess').style.display = 'block';
      trackEvent('Feedback', { action: 'sent' });
    } else {
      throw new Error('Failed to send');
    }
  } catch (err) {
    console.error('Feedback submission error:', err);
    alert('Failed to send feedback. Please try again.');
    submitBtn.disabled = false;
    submitBtn.textContent = 'Send Feedback';
  }
}

function setupFeedbackEvents() {
  document.getElementById('donateBtn').addEventListener('click', () => {
    if (window.umami) umami.track('Donate', { action: 'click' });
  });

  document.getElementById('feedbackBtn').addEventListener('click', openFeedbackModal);
  document.getElementById('feedbackClose').addEventListener('click', closeFeedbackModal);
  document.getElementById('feedbackCancel').addEventListener('click', closeFeedbackModal);
  document.getElementById('feedbackDone').addEventListener('click', closeFeedbackModal);
  document.getElementById('feedbackForm').addEventListener('submit', submitFeedback);

  // Close on overlay click
  document.getElementById('feedbackOverlay').addEventListener('click', (e) => {
    if (e.target.id === 'feedbackOverlay') {
      closeFeedbackModal();
    }
  });
}

// ============================================
// Initialize App
// ============================================
document.addEventListener('DOMContentLoaded', () => {
  initAnalytics();
  setupFileUpload();
  setupViewControls();
  setupProblemsControls();
  setupVisualizerControls();
  setupZoomControls();
  setupKeyboardShortcuts();
  setupThreadPickerEvents();
  setupExportEvents();
  setupFeedbackEvents();
});
