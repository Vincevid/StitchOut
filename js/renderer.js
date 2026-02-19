import { getColorGroups } from './stitchUtils.js';
import { DEFAULT_COLOR_SEQUENCE } from './visualizer.js';

// Named constants
const CANVAS_PADDING = 20;
const ZOOM_MIN = 0.5;
const ZOOM_MAX = 20;
const DEFAULT_CANVAS_SIZE = 700;
const GRID_UNITS_PER_MM = 10;
const LEGEND_LINE_HEIGHT = 15;
const ZOOM_THRESHOLD_GRID = 2;
const ZOOM_THRESHOLD_DETAIL = 2;
const ZOOM_THRESHOLD_LABELS = 3;

// Renderer state
export const viewState = { zoom: 1, panX: 0, panY: 0, isPanning: false, isFullscreen: false };

function calcStitchLineWidth() {
  return Math.max(0.5, Math.min(2, viewState.zoom * 0.8));
}

function render(parsed, canvas, view = 'normal', report = null, flags = null) {
  const ctx = canvas.getContext('2d');
  const { bounds } = parsed;
  const padding = CANVAS_PADDING;

  // Base scale to fit design in canvas
  const scaleX = (canvas.width - padding * 2) / bounds.width;
  const scaleY = (canvas.height - padding * 2) / bounds.height;
  const baseScale = Math.min(scaleX, scaleY);

  // Apply zoom
  const scale = baseScale * viewState.zoom;

  // Center offset with pan
  // Note: We flip Y by negating it and adjusting the offset
  const offsetX = (canvas.width / 2) - ((bounds.minX + bounds.width / 2) * scale) + viewState.panX;
  const offsetY = (canvas.height / 2) + ((bounds.minY + bounds.height / 2) * scale) + viewState.panY;

  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Draw grid at high zoom levels
  if (viewState.zoom >= ZOOM_THRESHOLD_GRID) {
    drawGrid(ctx, canvas, scale, offsetX, offsetY, bounds);
  }

  if (view === 'sequence') {
    renderSequenceView(ctx, parsed, scale, offsetX, offsetY);
  } else if (view === 'problems' && report) {
    renderProblemsView(ctx, parsed, report, scale, offsetX, offsetY, bounds, flags);
  } else {
    renderNormalView(ctx, parsed, scale, offsetX, offsetY);
  }

  // Hide DOM legend when not in problems view
  if (view !== 'problems') {
    const legendEl = document.getElementById('problemsLegend');
    if (legendEl) legendEl.style.display = 'none';
  }

  // Draw zoom indicator
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  ctx.font = '11px sans-serif';
  ctx.fillText(`${Math.round(viewState.zoom * 100)}%`, 8, canvas.height - 8);
}

// Helper to transform Y coordinate (flip vertically)
function transformY(y, scale, offsetY) {
  return -y * scale + offsetY;
}

// ============================================
// Shared Drawing Helpers
// ============================================

function drawColorGroups(ctx, groups, scale, offsetX, offsetY, options = {}) {
  const { alpha = 1, lineWidth, color } = options;
  if (alpha !== 1) ctx.globalAlpha = alpha;

  groups.forEach((group, colorIndex) => {
    ctx.strokeStyle = color || DEFAULT_COLOR_SEQUENCE[colorIndex % DEFAULT_COLOR_SEQUENCE.length];
    ctx.lineWidth = lineWidth;
    ctx.beginPath();
    let penDown = false;

    for (const stitch of group) {
      const sx = stitch.x * scale + offsetX;
      const sy = transformY(stitch.y, scale, offsetY);

      if (stitch.type === 'stitch') {
        if (penDown) ctx.lineTo(sx, sy);
        else { ctx.moveTo(sx, sy); penDown = true; }
      } else {
        if (penDown) { ctx.stroke(); ctx.beginPath(); }
        ctx.moveTo(sx, sy);
        penDown = stitch.type !== 'stop';
      }
    }
    ctx.stroke();
  });

  if (alpha !== 1) ctx.globalAlpha = 1;
}

function drawHotspotMarkers(ctx, hotspots, scale, offsetX, offsetY) {
  for (const hotspot of hotspots) {
    const hx = hotspot.x * scale + offsetX;
    const hy = transformY(hotspot.y, scale, offsetY);
    const size = Math.max(8, viewState.zoom * 4);

    // Red circle with X for danger
    ctx.strokeStyle = 'rgba(220, 38, 38, 1)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(hx, hy, size, 0, Math.PI * 2);
    ctx.stroke();

    // X mark
    ctx.beginPath();
    ctx.moveTo(hx - size * 0.5, hy - size * 0.5);
    ctx.lineTo(hx + size * 0.5, hy + size * 0.5);
    ctx.moveTo(hx + size * 0.5, hy - size * 0.5);
    ctx.lineTo(hx - size * 0.5, hy + size * 0.5);
    ctx.stroke();

    // Show density value at high zoom
    if (viewState.zoom >= ZOOM_THRESHOLD_DETAIL) {
      ctx.font = `bold ${Math.max(10, viewState.zoom * 3)}px sans-serif`;
      ctx.fillStyle = '#991b1b';
      ctx.fillText(`${hotspot.density.toFixed(1)}`, hx + size + 3, hy + 4);
    }
  }
}

// Legend swatch renderers — each returns true if it handles the label itself (skips default label)
const LEGEND_RENDERERS = {
  'circle': (ctx, item, yPos) => {
    ctx.fillStyle = item.color;
    ctx.beginPath();
    ctx.arc(18, yPos, 6, 0, Math.PI * 2);
    ctx.fill();
  },
  'stroke-circle': (ctx, item, yPos) => {
    ctx.strokeStyle = item.color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(18, yPos, 5, 0, Math.PI * 2);
    ctx.stroke();
    if (item.fillColor) { ctx.fillStyle = item.fillColor; ctx.fill(); }
  },
  'stroke-circle-x': (ctx, item, yPos) => {
    LEGEND_RENDERERS['stroke-circle'](ctx, item, yPos);
    ctx.strokeStyle = item.xColor || item.color;
    ctx.beginPath();
    ctx.moveTo(15, yPos - 3); ctx.lineTo(21, yPos + 3);
    ctx.moveTo(21, yPos - 3); ctx.lineTo(15, yPos + 3);
    ctx.stroke();
  },
  'rect': (ctx, item, yPos) => {
    ctx.fillStyle = item.color;
    ctx.fillRect(10, yPos - 6, 30, 12);
    if (item.xMark) {
      ctx.strokeStyle = item.xColor || item.color;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(18, yPos - 3); ctx.lineTo(28, yPos + 3);
      ctx.moveTo(28, yPos - 3); ctx.lineTo(18, yPos + 3);
      ctx.stroke();
    }
  },
  'fill-rect': (ctx, item, yPos) => {
    ctx.fillStyle = item.color;
    ctx.fillRect(12, yPos - 5, 16, 12);
  },
  'stroke-rect': (ctx, item, yPos) => {
    ctx.strokeStyle = item.color;
    ctx.lineWidth = 2;
    ctx.strokeRect(12, yPos - 5, 16, 12);
  },
  'text-only': (ctx, item, yPos) => {
    ctx.fillStyle = item.textColor || '#666';
    ctx.font = item.font || '9px sans-serif';
    ctx.fillText(item.label, 10, yPos + 4);
    ctx.font = '11px sans-serif';
    return true;
  },
  'header': (ctx, item, yPos) => {
    ctx.font = 'bold 11px sans-serif';
    ctx.fillStyle = '#333';
    ctx.fillText(item.label, 10, yPos + 4);
    ctx.font = '11px sans-serif';
    return true;
  },
};

function drawLegend(ctx, items) {
  const legendHeight = 10 + items.length * LEGEND_LINE_HEIGHT + 5;
  const legendWidth = Math.max(145, ...items.map(item => item.label.length * 6.5 + 45));

  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  ctx.fillRect(5, 5, legendWidth, legendHeight);
  ctx.strokeStyle = '#ccc';
  ctx.strokeRect(5, 5, legendWidth, legendHeight);

  ctx.font = '11px sans-serif';
  let yPos = 20;

  for (const item of items) {
    const renderer = LEGEND_RENDERERS[item.type];
    if (renderer) {
      const handledLabel = renderer(ctx, item, yPos);
      if (!handledLabel) {
        ctx.fillStyle = '#333';
        ctx.fillText(item.label, 30, yPos + 4);
      }
    }
    yPos += LEGEND_LINE_HEIGHT;
  }
}

function drawIssueLabels(ctx, locations, stitches, scale, offsetX, offsetY, options) {
  const { color, bgColor, labelFn } = options;
  ctx.font = `${Math.max(10, viewState.zoom * 3)}px sans-serif`;

  for (const loc of locations) {
    const idx = loc.index;
    if (idx <= 0) continue;

    const { x: labelX, y: labelY } = labelFn(loc, stitches, scale, offsetX, offsetY);
    const label = options.formatLabel(loc);
    const textWidth = ctx.measureText(label).width;

    ctx.fillStyle = bgColor || 'rgba(255, 255, 255, 0.85)';
    ctx.fillRect(labelX, labelY - 14, textWidth + 4, 16);
    ctx.fillStyle = color;
    ctx.fillText(label, labelX + 2, labelY - 2);
  }
}

// ============================================
// View Renderers
// ============================================

function drawGrid(ctx, canvas, scale, offsetX, offsetY, bounds) {
  ctx.strokeStyle = 'rgba(0,0,0,0.1)';
  ctx.lineWidth = 0.5;

  // Draw 1mm grid lines
  const gridSpacing = GRID_UNITS_PER_MM * scale;

  if (gridSpacing > 10) { // Only draw if grid lines are reasonably spaced
    ctx.beginPath();

    // Vertical lines
    const startX = Math.floor((bounds.minX * scale + offsetX) / gridSpacing) * gridSpacing;
    for (let x = startX; x < canvas.width; x += gridSpacing) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, canvas.height);
    }

    // Horizontal lines
    for (let y = 0; y < canvas.height; y += gridSpacing) {
      ctx.moveTo(0, y);
      ctx.lineTo(canvas.width, y);
    }

    ctx.stroke();
  }
}

function renderNormalView(ctx, parsed, scale, offsetX, offsetY) {
  const groups = getColorGroups(parsed);
  drawColorGroups(ctx, groups, scale, offsetX, offsetY, { lineWidth: calcStitchLineWidth() });

  // Draw stitch points at high zoom
  if (viewState.zoom >= 4) {
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    for (const stitch of parsed.stitches) {
      if (stitch.type === 'stitch') {
        const sx = stitch.x * scale + offsetX;
        const sy = transformY(stitch.y, scale, offsetY);
        ctx.beginPath();
        ctx.arc(sx, sy, 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

function renderSequenceView(ctx, parsed, scale, offsetX, offsetY) {
  const stitches = parsed.stitches.filter(s => s.type === 'stitch');
  const total = stitches.length;

  ctx.lineWidth = calcStitchLineWidth();

  for (let i = 1; i < stitches.length; i++) {
    const prev = stitches[i - 1];
    const curr = stitches[i];
    const progress = i / total;

    // Rainbow gradient based on sequence
    const hue = progress * 300; // 0 to 300 (red to magenta)
    ctx.strokeStyle = `hsl(${hue}, 80%, 50%)`;
    ctx.beginPath();
    ctx.moveTo(prev.x * scale + offsetX, transformY(prev.y, scale, offsetY));
    ctx.lineTo(curr.x * scale + offsetX, transformY(curr.y, scale, offsetY));
    ctx.stroke();
  }

  // Draw sequence numbers at very high zoom
  if (viewState.zoom >= 6) {
    ctx.font = '9px sans-serif';
    ctx.fillStyle = '#333';
    for (let i = 0; i < stitches.length; i += Math.max(1, Math.floor(50 / viewState.zoom))) {
      const s = stitches[i];
      ctx.fillText(i, s.x * scale + offsetX + 3, transformY(s.y, scale, offsetY) - 3);
    }
  }
}

function renderDensityView(ctx, parsed, report, scale, offsetX, offsetY, canvas) {
  // Draw base design faintly
  ctx.globalAlpha = 0.2;
  renderNormalView(ctx, parsed, scale, offsetX, offsetY);
  ctx.globalAlpha = 1;

  // Overlay density heatmap (higher resolution - 25x25)
  const grid = report.metrics.densityGrid;
  const gridSize = report.metrics.densityGridSize || 25;
  const { bounds } = parsed;
  const cellWidth = bounds.width / gridSize;
  const cellHeight = bounds.height / gridSize;

  // Get thresholds
  const warnThreshold = report.metrics.hotspots?.warningThreshold || 4.0;
  const dangerThreshold = report.metrics.hotspots?.dangerThreshold || 5.0;

  // Calculate density per cell for coloring
  const cellAreaMM2 = (cellWidth * 0.1) * (cellHeight * 0.1);

  // Draw heatmap with threshold-based coloring
  for (let y = 0; y < gridSize; y++) {
    for (let x = 0; x < gridSize; x++) {
      if (grid[y][x] > 0) {
        const density = grid[y][x] / cellAreaMM2;

        let r, g, b, alpha;
        if (density >= dangerThreshold) {
          // Danger: Red
          r = 220; g = 38; b = 38;
          alpha = 0.6;
        } else if (density >= warnThreshold) {
          // Warning: Orange/Yellow
          const t = (density - warnThreshold) / (dangerThreshold - warnThreshold);
          r = 251; g = Math.floor(146 - t * 80); b = 60;
          alpha = 0.4 + t * 0.2;
        } else if (density >= 2.5) {
          // Moderate: Light yellow-green
          const t = (density - 2.5) / (warnThreshold - 2.5);
          r = Math.floor(100 + t * 151); g = Math.floor(180 - t * 34); b = 60;
          alpha = 0.15 + t * 0.25;
        } else {
          // Low: Green (barely visible)
          r = 34; g = 197; b = 94;
          alpha = 0.1;
        }

        ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha})`;
        const rx = (bounds.minX + x * cellWidth) * scale + offsetX;
        const ry = transformY(bounds.minY + (y + 1) * cellHeight, scale, offsetY);
        ctx.fillRect(rx, ry, cellWidth * scale, cellHeight * scale);
      }
    }
  }

  // Highlight danger hotspots with markers
  const hotspots = report.metrics.hotspots?.locations || [];
  const dangerSpots = hotspots.filter(h => h.severity === 'danger');

  if (dangerSpots.length > 0) {
    drawHotspotMarkers(ctx, dangerSpots, scale, offsetX, offsetY);
  }

  // Legend
  drawLegend(ctx, [
    { type: 'header', label: 'Density (stitches/mm\u00b2)' },
    { type: 'rect', color: 'rgba(34, 197, 94, 0.4)', label: '< 2.5 OK' },
    { type: 'rect', color: 'rgba(180, 180, 60, 0.5)', label: '2.5-4.0 Moderate' },
    { type: 'rect', color: 'rgba(251, 146, 60, 0.6)', label: `4.0-5.0 Warning (${hotspots.filter(h => h.severity === 'warning').length})` },
    { type: 'rect', color: 'rgba(220, 38, 38, 0.7)', xMark: true, xColor: 'rgba(220, 38, 38, 1)', label: `> 5.0 DANGER (${dangerSpots.length})` },
  ]);
}

function renderStackingView(ctx, parsed, report, scale, offsetX, offsetY, bounds) {
  // Draw base design with each color clearly visible
  const groups = getColorGroups(parsed);
  drawColorGroups(ctx, groups, scale, offsetX, offsetY, { alpha: 0.4, lineWidth: calcStitchLineWidth() });

  // Highlight stacked regions
  const stackedCells = report.metrics.stacking?.stackedCells || [];

  if (stackedCells.length > 0) {
    const overlapGridSize = 20;
    const cellWidth = bounds.width / overlapGridSize;
    const cellHeight = bounds.height / overlapGridSize;

    // Find max density for color scaling
    const maxDensity = Math.max(...stackedCells.map(c => c.density));

    for (const cell of stackedCells) {
      const intensity = Math.min(1, cell.density / maxDensity);
      // Use purple/magenta for stacking (distinct from red density)
      ctx.fillStyle = `rgba(168, 85, 247, ${0.3 + intensity * 0.5})`;

      const rx = (bounds.minX + cell.x * cellWidth) * scale + offsetX;
      const ry = transformY(bounds.minY + (cell.y + 1) * cellHeight, scale, offsetY);
      ctx.fillRect(rx, ry, cellWidth * scale, cellHeight * scale);

      // Add warning stripes for severe stacking (3+ colors)
      if (cell.colors >= 3) {
        ctx.strokeStyle = 'rgba(255, 0, 0, 0.7)';
        ctx.lineWidth = 2;
        ctx.strokeRect(rx + 2, ry + 2, cellWidth * scale - 4, cellHeight * scale - 4);
      }

      // Show density at high zoom
      if (viewState.zoom >= ZOOM_THRESHOLD_DETAIL) {
        ctx.fillStyle = '#fff';
        ctx.font = `${Math.max(8, viewState.zoom * 3)}px sans-serif`;
        ctx.fillText(
          `${cell.colors}c`,
          rx + 3,
          ry + cellHeight * scale - 3
        );
      }
    }
  }

  // Legend
  drawLegend(ctx, [
    { type: 'fill-rect', color: 'rgba(168, 85, 247, 0.6)', label: `Stacked regions (${stackedCells.length})` },
    { type: 'stroke-rect', color: 'rgba(255, 0, 0, 0.7)', label: '3+ color layers' },
    { type: 'text-only', textColor: '#666', font: '9px sans-serif', label: 'Purple = multiple colors overlap' },
    { type: 'text-only', textColor: '#666', font: '9px sans-serif', label: '"Nc" = N colors stacking' },
  ]);
}

// ============================================
// Overlay-Only Helpers (no base draw, no legend)
// ============================================

function drawDensityOverlay(ctx, parsed, report, scale, offsetX, offsetY) {
  const grid = report.metrics.densityGrid;
  const gridSize = report.metrics.densityGridSize || 25;
  const { bounds } = parsed;
  const cellWidth = bounds.width / gridSize;
  const cellHeight = bounds.height / gridSize;

  const warnThreshold = report.metrics.hotspots?.warningThreshold || 4.0;
  const dangerThreshold = report.metrics.hotspots?.dangerThreshold || 5.0;
  const cellAreaMM2 = (cellWidth * 0.1) * (cellHeight * 0.1);

  for (let y = 0; y < gridSize; y++) {
    for (let x = 0; x < gridSize; x++) {
      if (grid[y][x] > 0) {
        const density = grid[y][x] / cellAreaMM2;

        let r, g, b, alpha;
        if (density >= dangerThreshold) {
          r = 220; g = 38; b = 38; alpha = 0.6;
        } else if (density >= warnThreshold) {
          const t = (density - warnThreshold) / (dangerThreshold - warnThreshold);
          r = 251; g = Math.floor(146 - t * 80); b = 60;
          alpha = 0.4 + t * 0.2;
        } else if (density >= 2.5) {
          const t = (density - 2.5) / (warnThreshold - 2.5);
          r = Math.floor(100 + t * 151); g = Math.floor(180 - t * 34); b = 60;
          alpha = 0.15 + t * 0.25;
        } else {
          r = 34; g = 197; b = 94; alpha = 0.1;
        }

        ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha})`;
        const rx = (bounds.minX + x * cellWidth) * scale + offsetX;
        const ry = transformY(bounds.minY + (y + 1) * cellHeight, scale, offsetY);
        ctx.fillRect(rx, ry, cellWidth * scale, cellHeight * scale);
      }
    }
  }

  const hotspots = report.metrics.hotspots?.locations || [];
  const dangerSpots = hotspots.filter(h => h.severity === 'danger');
  if (dangerSpots.length > 0) {
    drawHotspotMarkers(ctx, dangerSpots, scale, offsetX, offsetY);
  }
}

function drawStackingOverlay(ctx, parsed, report, scale, offsetX, offsetY, bounds) {
  const stackedCells = report.metrics.stacking?.stackedCells || [];
  if (stackedCells.length === 0) return;

  const overlapGridSize = 20;
  const cellWidth = bounds.width / overlapGridSize;
  const cellHeight = bounds.height / overlapGridSize;
  const maxDensity = Math.max(...stackedCells.map(c => c.density));

  for (const cell of stackedCells) {
    const intensity = Math.min(1, cell.density / maxDensity);
    ctx.fillStyle = `rgba(168, 85, 247, ${0.3 + intensity * 0.5})`;

    const rx = (bounds.minX + cell.x * cellWidth) * scale + offsetX;
    const ry = transformY(bounds.minY + (cell.y + 1) * cellHeight, scale, offsetY);
    ctx.fillRect(rx, ry, cellWidth * scale, cellHeight * scale);

    if (cell.colors >= 3) {
      ctx.strokeStyle = 'rgba(255, 0, 0, 0.7)';
      ctx.lineWidth = 2;
      ctx.strokeRect(rx + 2, ry + 2, cellWidth * scale - 4, cellHeight * scale - 4);
    }

    if (viewState.zoom >= ZOOM_THRESHOLD_DETAIL) {
      ctx.fillStyle = '#fff';
      ctx.font = `${Math.max(8, viewState.zoom * 3)}px sans-serif`;
      ctx.fillText(`${cell.colors}c`, rx + 3, ry + cellHeight * scale - 3);
    }
  }
}

function drawIssuesOverlay(ctx, parsed, report, scale, offsetX, offsetY) {
  const showActualStitches = viewState.zoom > ZOOM_THRESHOLD_DETAIL;

  if (showActualStitches) {
    const stitches = parsed.stitches;

    drawIssueStitches(ctx, report.issueLocations.short, stitches, scale, offsetX, offsetY, {
      strokeColor: 'rgba(59, 130, 246, 0.9)',
      dotColor: 'rgba(59, 130, 246, 1)',
      drawBothDots: false,
      labelOptions: {
        color: '#1d4ed8',
        bgColor: 'rgba(255, 255, 255, 0.85)',
        labelFn: (loc, st, sc, ox, oy) => {
          const curr = st[loc.index];
          return { x: curr.x * sc + ox + 4, y: transformY(curr.y, sc, oy) };
        },
        formatLabel: (loc) => `#${loc.index} (${(loc.length * 0.1).toFixed(2)}mm)`,
      },
    });

    drawIssueStitches(ctx, report.issueLocations.long, stitches, scale, offsetX, offsetY, {
      strokeColor: 'rgba(239, 68, 68, 0.9)',
      dotColor: 'rgba(239, 68, 68, 1)',
      drawBothDots: true,
      labelOptions: {
        color: '#b91c1c',
        bgColor: 'rgba(255, 255, 255, 0.85)',
        labelFn: (loc, st, sc, ox, oy) => {
          const prev = st[loc.index - 1];
          const curr = st[loc.index];
          return { x: ((prev.x + curr.x) / 2) * sc + ox + 3, y: transformY((prev.y + curr.y) / 2, sc, oy) };
        },
        formatLabel: (loc) => `#${loc.index} (${(loc.length * 0.1).toFixed(1)}mm)`,
      },
    });

    const hotspots = report.issueLocations.hotspots || [];
    if (hotspots.length > 0) drawIssueHotspots(ctx, hotspots, scale, offsetX, offsetY);
  } else {
    // Low zoom: dots only (no base redraw — base already drawn by caller)
    const shortSize = Math.max(3, 3 * viewState.zoom);
    const longSize = Math.max(5, 5 * viewState.zoom);
    const hotspotSize = Math.max(6, 6 * viewState.zoom);

    if (report.issueLocations.short) {
      ctx.fillStyle = 'rgba(59, 130, 246, 0.8)';
      for (const loc of report.issueLocations.short) {
        ctx.beginPath();
        ctx.arc(loc.x * scale + offsetX, transformY(loc.y, scale, offsetY), shortSize, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    if (report.issueLocations.long) {
      ctx.fillStyle = 'rgba(239, 68, 68, 0.8)';
      for (const loc of report.issueLocations.long) {
        ctx.beginPath();
        ctx.arc(loc.x * scale + offsetX, transformY(loc.y, scale, offsetY), longSize, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    const hotspots = report.issueLocations.hotspots || [];
    for (const hotspot of hotspots) {
      const sx = hotspot.x * scale + offsetX;
      const sy = transformY(hotspot.y, scale, offsetY);
      const isDanger = hotspot.severity === 'danger';
      const size = isDanger ? hotspotSize * 1.2 : hotspotSize;
      const color = isDanger ? '220, 38, 38' : '251, 146, 60';

      ctx.strokeStyle = `rgba(${color}, 0.9)`;
      ctx.lineWidth = isDanger ? 3 : 2;
      ctx.beginPath();
      ctx.arc(sx, sy, size, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = `rgba(${color}, 0.3)`;
      ctx.fill();
    }
  }
}

function buildProblemsLegend(report, flags) {
  const items = [];

  if (flags.stacking) {
    const stackedCells = report.metrics.stacking?.stackedCells || [];
    items.push({ type: 'header', label: 'Stacking' });
    items.push({ type: 'fill-rect', color: 'rgba(168, 85, 247, 0.6)', label: `Stacked regions (${stackedCells.length})` });
    items.push({ type: 'stroke-rect', color: 'rgba(255, 0, 0, 0.7)', label: '3+ color layers' });
  }

  if (flags.density) {
    const hotspots = report.metrics.hotspots?.locations || [];
    const warnCount = hotspots.filter(h => h.severity === 'warning').length;
    const dangerCount = hotspots.filter(h => h.severity === 'danger').length;
    items.push({ type: 'header', label: 'Density (stitches/mm\u00b2)' });
    items.push({ type: 'rect', color: 'rgba(34, 197, 94, 0.4)', label: '< 2.5 OK' });
    items.push({ type: 'rect', color: 'rgba(180, 180, 60, 0.5)', label: '2.5-4.0 Moderate' });
    items.push({ type: 'rect', color: 'rgba(251, 146, 60, 0.6)', label: `4.0-5.0 Warning (${warnCount})` });
    items.push({ type: 'rect', color: 'rgba(220, 38, 38, 0.7)', xMark: true, xColor: 'rgba(220, 38, 38, 1)', label: `> 5.0 DANGER (${dangerCount})` });
  }

  if (flags.issues) {
    const hotspots = report.issueLocations.hotspots || [];
    const warningCount = hotspots.filter(h => h.severity === 'warning').length;
    const dangerCount = hotspots.filter(h => h.severity === 'danger').length;
    const showActualStitches = viewState.zoom > ZOOM_THRESHOLD_DETAIL;
    items.push({ type: 'header', label: 'Issues' });
    items.push({ type: 'circle', color: 'rgba(59, 130, 246, 0.9)', label: `Short < 0.5mm (${report.issueLocations.short?.length || 0})` });
    items.push({ type: 'circle', color: 'rgba(239, 68, 68, 0.9)', label: `Long > 7mm (${report.issueLocations.long?.length || 0})` });
    if (warningCount > 0) {
      items.push({ type: 'stroke-circle', color: 'rgba(251, 146, 60, 0.9)', fillColor: 'rgba(251, 146, 60, 0.3)', label: `Density 4-5 (${warningCount})` });
    }
    if (dangerCount > 0) {
      items.push({ type: 'stroke-circle-x', color: 'rgba(220, 38, 38, 0.9)', fillColor: 'rgba(220, 38, 38, 0.3)', xColor: 'rgba(220, 38, 38, 1)', label: `DANGER > 5 (${dangerCount})` });
    }
    items.push({ type: 'text-only', textColor: '#666', font: '9px sans-serif', label: showActualStitches ? '(showing stitches)' : '(zoom >200% for detail)' });
  }

  if (items.length === 0) {
    items.push({ type: 'text-only', textColor: '#888', font: '11px sans-serif', label: 'No overlays active' });
  }

  return items;
}

function legendItemToHTML(item) {
  switch (item.type) {
    case 'rect':
    case 'fill-rect':
      return `<div class="pl-item"><span class="pl-swatch pl-rect" style="background:${item.color}"></span><span class="pl-label">${item.label}</span></div>`;
    case 'stroke-rect':
      return `<div class="pl-item"><span class="pl-swatch pl-rect" style="border:2px solid ${item.color};background:transparent"></span><span class="pl-label">${item.label}</span></div>`;
    case 'circle':
      return `<div class="pl-item"><span class="pl-swatch pl-circle" style="background:${item.color}"></span><span class="pl-label">${item.label}</span></div>`;
    case 'stroke-circle':
    case 'stroke-circle-x':
      return `<div class="pl-item"><span class="pl-swatch pl-circle" style="border:2px solid ${item.color};background:${item.fillColor || 'transparent'}"></span><span class="pl-label">${item.label}</span></div>`;
    case 'text-only':
      return `<div class="pl-text">${item.label}</div>`;
    default:
      return '';
  }
}

function updateProblemsLegendDOM(items) {
  const el = document.getElementById('problemsLegend');
  if (!el) return;

  // Group flat item list into sections split by 'header' entries
  const sections = [];
  let current = null;
  for (const item of items) {
    if (item.type === 'header') {
      current = { title: item.label, items: [] };
      sections.push(current);
    } else if (current) {
      current.items.push(item);
    } else {
      current = { title: null, items: [item] };
      sections.push(current);
    }
  }

  el.style.display = 'flex';
  el.innerHTML = sections.map(sec => {
    const header = sec.title ? `<div class="pl-section-header">${sec.title}</div>` : '';
    return `<div class="pl-section">${header}${sec.items.map(legendItemToHTML).join('')}</div>`;
  }).join('');
}

function renderProblemsView(ctx, parsed, report, scale, offsetX, offsetY, bounds, flags) {
  const effectiveFlags = flags || { density: true, issues: true, stacking: true };

  // 1. Base design at 30% opacity
  ctx.globalAlpha = 0.3;
  renderNormalView(ctx, parsed, scale, offsetX, offsetY);
  ctx.globalAlpha = 1;

  // 2. Stacking overlay (broadest areas, drawn first)
  if (effectiveFlags.stacking) {
    drawStackingOverlay(ctx, parsed, report, scale, offsetX, offsetY, bounds);
  }

  // 3. Density heatmap overlay
  if (effectiveFlags.density) {
    drawDensityOverlay(ctx, parsed, report, scale, offsetX, offsetY);
  }

  // 4. Issues overlay (most specific, topmost)
  if (effectiveFlags.issues) {
    drawIssuesOverlay(ctx, parsed, report, scale, offsetX, offsetY);
  }

  // 5. Legend rendered in DOM (not on canvas)
  updateProblemsLegendDOM(buildProblemsLegend(report, effectiveFlags));
}

function drawIssueStitches(ctx, locations, stitches, scale, offsetX, offsetY, style) {
  if (!locations || locations.length === 0) return;

  ctx.strokeStyle = style.strokeColor;
  ctx.lineWidth = Math.max(3, viewState.zoom * 1.5);
  ctx.lineCap = 'round';

  for (const loc of locations) {
    const idx = loc.index;
    if (idx > 0 && idx < stitches.length) {
      const prev = stitches[idx - 1];
      const curr = stitches[idx];
      ctx.beginPath();
      ctx.moveTo(prev.x * scale + offsetX, transformY(prev.y, scale, offsetY));
      ctx.lineTo(curr.x * scale + offsetX, transformY(curr.y, scale, offsetY));
      ctx.stroke();

      // Draw endpoint dots
      ctx.fillStyle = style.dotColor;
      ctx.beginPath();
      if (style.drawBothDots) {
        ctx.arc(prev.x * scale + offsetX, transformY(prev.y, scale, offsetY), Math.max(2, viewState.zoom), 0, Math.PI * 2);
      }
      ctx.arc(curr.x * scale + offsetX, transformY(curr.y, scale, offsetY), Math.max(2, viewState.zoom), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  if (viewState.zoom >= ZOOM_THRESHOLD_LABELS) {
    drawIssueLabels(ctx, locations, stitches, scale, offsetX, offsetY, style.labelOptions);
  }
}

function drawIssueHotspots(ctx, hotspots, scale, offsetX, offsetY) {
  for (const hotspot of hotspots) {
    const sx = hotspot.x * scale + offsetX;
    const sy = transformY(hotspot.y, scale, offsetY);
    const size = Math.max(10, viewState.zoom * 5);

    const isDanger = hotspot.severity === 'danger';
    const color = isDanger ? '220, 38, 38' : '251, 146, 60';

    // Draw highlight circle
    ctx.strokeStyle = `rgba(${color}, 0.9)`;
    ctx.lineWidth = isDanger ? 3 : 2;
    ctx.beginPath();
    ctx.arc(sx, sy, size, 0, Math.PI * 2);
    ctx.stroke();

    // Inner fill
    ctx.fillStyle = `rgba(${color}, 0.3)`;
    ctx.beginPath();
    ctx.arc(sx, sy, size, 0, Math.PI * 2);
    ctx.fill();

    // X mark for danger spots
    if (isDanger) {
      ctx.strokeStyle = `rgba(${color}, 1)`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(sx - size * 0.4, sy - size * 0.4);
      ctx.lineTo(sx + size * 0.4, sy + size * 0.4);
      ctx.moveTo(sx + size * 0.4, sy - size * 0.4);
      ctx.lineTo(sx - size * 0.4, sy + size * 0.4);
      ctx.stroke();
    }

    // Draw density label at high zoom
    if (viewState.zoom >= ZOOM_THRESHOLD_LABELS) {
      ctx.font = `${isDanger ? 'bold ' : ''}${Math.max(9, viewState.zoom * 2.5)}px sans-serif`;
      ctx.fillStyle = isDanger ? '#991b1b' : '#c2410c';
      ctx.fillText(`${hotspot.density.toFixed(1)}/mm\u00b2`, sx + size + 2, sy + 3);
    }
  }
}

function drawIssueMarkersLowZoom(ctx, parsed, report, scale, offsetX, offsetY) {
  ctx.globalAlpha = 0.3;
  renderNormalView(ctx, parsed, scale, offsetX, offsetY);
  ctx.globalAlpha = 1;

  const shortSize = Math.max(3, 3 * viewState.zoom);
  const longSize = Math.max(5, 5 * viewState.zoom);
  const hotspotSize = Math.max(6, 6 * viewState.zoom);

  if (report.issueLocations.short) {
    ctx.fillStyle = 'rgba(59, 130, 246, 0.8)';
    for (const loc of report.issueLocations.short) {
      ctx.beginPath();
      ctx.arc(loc.x * scale + offsetX, transformY(loc.y, scale, offsetY), shortSize, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  if (report.issueLocations.long) {
    ctx.fillStyle = 'rgba(239, 68, 68, 0.8)';
    for (const loc of report.issueLocations.long) {
      ctx.beginPath();
      ctx.arc(loc.x * scale + offsetX, transformY(loc.y, scale, offsetY), longSize, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const hotspots = report.issueLocations.hotspots || [];
  for (const hotspot of hotspots) {
    const sx = hotspot.x * scale + offsetX;
    const sy = transformY(hotspot.y, scale, offsetY);
    const isDanger = hotspot.severity === 'danger';
    const size = isDanger ? hotspotSize * 1.2 : hotspotSize;
    const color = isDanger ? '220, 38, 38' : '251, 146, 60';

    ctx.strokeStyle = `rgba(${color}, 0.9)`;
    ctx.lineWidth = isDanger ? 3 : 2;
    ctx.beginPath();
    ctx.arc(sx, sy, size, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = `rgba(${color}, 0.3)`;
    ctx.fill();
  }
}

function renderIssuesView(ctx, parsed, report, scale, offsetX, offsetY) {
  const showActualStitches = viewState.zoom > ZOOM_THRESHOLD_DETAIL;

  if (showActualStitches) {
    const groups = getColorGroups(parsed);
    drawColorGroups(ctx, groups, scale, offsetX, offsetY, { alpha: 0.15, lineWidth: calcStitchLineWidth(), color: '#888' });

    const stitches = parsed.stitches;

    drawIssueStitches(ctx, report.issueLocations.short, stitches, scale, offsetX, offsetY, {
      strokeColor: 'rgba(59, 130, 246, 0.9)',
      dotColor: 'rgba(59, 130, 246, 1)',
      drawBothDots: false,
      labelOptions: {
        color: '#1d4ed8',
        bgColor: 'rgba(255, 255, 255, 0.85)',
        labelFn: (loc, st, sc, ox, oy) => {
          const curr = st[loc.index];
          return { x: curr.x * sc + ox + 4, y: transformY(curr.y, sc, oy) };
        },
        formatLabel: (loc) => `#${loc.index} (${(loc.length * 0.1).toFixed(2)}mm)`,
      },
    });

    drawIssueStitches(ctx, report.issueLocations.long, stitches, scale, offsetX, offsetY, {
      strokeColor: 'rgba(239, 68, 68, 0.9)',
      dotColor: 'rgba(239, 68, 68, 1)',
      drawBothDots: true,
      labelOptions: {
        color: '#b91c1c',
        bgColor: 'rgba(255, 255, 255, 0.85)',
        labelFn: (loc, st, sc, ox, oy) => {
          const prev = st[loc.index - 1];
          const curr = st[loc.index];
          return { x: ((prev.x + curr.x) / 2) * sc + ox + 3, y: transformY((prev.y + curr.y) / 2, sc, oy) };
        },
        formatLabel: (loc) => `#${loc.index} (${(loc.length * 0.1).toFixed(1)}mm)`,
      },
    });

    const hotspots = report.issueLocations.hotspots || [];
    if (hotspots.length > 0) drawIssueHotspots(ctx, hotspots, scale, offsetX, offsetY);
  } else {
    drawIssueMarkersLowZoom(ctx, parsed, report, scale, offsetX, offsetY);
  }

  // Legend (always show)
  const hotspots = report.issueLocations.hotspots || [];
  const warningCount = hotspots.filter(h => h.severity === 'warning').length;
  const dangerCount = hotspots.filter(h => h.severity === 'danger').length;

  const legendItems = [
    { type: 'circle', color: 'rgba(59, 130, 246, 0.9)', label: `Short < 0.5mm (${report.issueLocations.short?.length || 0})` },
    { type: 'circle', color: 'rgba(239, 68, 68, 0.9)', label: `Long > 7mm (${report.issueLocations.long?.length || 0})` },
  ];

  if (warningCount > 0) {
    legendItems.push({ type: 'stroke-circle', color: 'rgba(251, 146, 60, 0.9)', fillColor: 'rgba(251, 146, 60, 0.3)', label: `Density 4-5 (${warningCount})` });
  }
  if (dangerCount > 0) {
    legendItems.push({ type: 'stroke-circle-x', color: 'rgba(220, 38, 38, 0.9)', fillColor: 'rgba(220, 38, 38, 0.3)', xColor: 'rgba(220, 38, 38, 1)', label: `DANGER > 5 (${dangerCount})` });
  }
  legendItems.push({ type: 'text-only', textColor: '#666', font: '9px sans-serif', label: showActualStitches ? '(showing stitches)' : '(zoom >200% for detail)' });

  drawLegend(ctx, legendItems);
}

// Zoom and pan functions
function setZoom(newZoom, centerX, centerY) {
  const canvas = document.getElementById('canvas');
  const oldZoom = viewState.zoom;
  viewState.zoom = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, newZoom));

  // Adjust pan to zoom toward mouse position
  if (centerX !== undefined && centerY !== undefined) {
    const rect = canvas.getBoundingClientRect();
    const mouseX = centerX - rect.left - canvas.width / 2;
    const mouseY = centerY - rect.top - canvas.height / 2;

    viewState.panX = viewState.panX - mouseX * (viewState.zoom / oldZoom - 1);
    viewState.panY = viewState.panY - mouseY * (viewState.zoom / oldZoom - 1);
  }

  updateZoomDisplay();
}

function resetView() {
  viewState.zoom = 1;
  viewState.panX = 0;
  viewState.panY = 0;
  updateZoomDisplay();
}

function updateZoomDisplay() {
  document.getElementById('zoomLevel').textContent = `${Math.round(viewState.zoom * 100)}%`;
}

function toggleFullscreen() {
  const canvasWrap = document.getElementById('canvasWrap');
  const canvas = document.getElementById('canvas');
  const closeBtn = document.getElementById('closeFullscreen');

  viewState.isFullscreen = !viewState.isFullscreen;

  if (viewState.isFullscreen) {
    canvasWrap.classList.add('fullscreen');
    closeBtn.classList.add('visible');
    canvas.width = window.innerWidth - 40;
    canvas.height = window.innerHeight - 40;
  } else {
    canvasWrap.classList.remove('fullscreen');
    closeBtn.classList.remove('visible');
    canvas.width = DEFAULT_CANVAS_SIZE;
    canvas.height = DEFAULT_CANVAS_SIZE;
  }
}

export {
  render,
  setZoom,
  resetView,
  updateZoomDisplay,
  toggleFullscreen
};
