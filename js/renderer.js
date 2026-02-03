// Renderer state
let zoom = 1;
let panX = 0;
let panY = 0;
let isPanning = false;
let lastMouseX = 0;
let lastMouseY = 0;
let isFullscreen = false;

// Exports for state access
export function getZoom() { return zoom; }
export function setZoomValue(val) { zoom = val; }
export function getPanX() { return panX; }
export function setPanX(val) { panX = val; }
export function getPanY() { return panY; }
export function setPanY(val) { panY = val; }
export function getIsPanning() { return isPanning; }
export function setIsPanning(val) { isPanning = val; }
export function getLastMouseX() { return lastMouseX; }
export function setLastMouseX(val) { lastMouseX = val; }
export function getLastMouseY() { return lastMouseY; }
export function setLastMouseY(val) { lastMouseY = val; }
export function getIsFullscreen() { return isFullscreen; }
export function setIsFullscreen(val) { isFullscreen = val; }

let lastMouseY = 0;
let isFullscreen = false;

function render(parsed, canvas, view = 'normal', report = null) {
  const ctx = canvas.getContext('2d');
  const { bounds } = parsed;
  const padding = 20;

  // Base scale to fit design in canvas
  const scaleX = (canvas.width - padding * 2) / bounds.width;
  const scaleY = (canvas.height - padding * 2) / bounds.height;
  const baseScale = Math.min(scaleX, scaleY);
  
  // Apply zoom
  const scale = baseScale * zoom;

  // Center offset with pan
  // Note: We flip Y by negating it and adjusting the offset
  const offsetX = (canvas.width / 2) - ((bounds.minX + bounds.width / 2) * scale) + panX;
  const offsetY = (canvas.height / 2) + ((bounds.minY + bounds.height / 2) * scale) + panY;

  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  
  // Draw grid at high zoom levels
  if (zoom >= 2) {
    drawGrid(ctx, canvas, scale, offsetX, offsetY, bounds);
  }

  if (view === 'density' && report) {
    renderDensityView(ctx, parsed, report, scale, offsetX, offsetY, canvas);
  } else if (view === 'sequence') {
    renderSequenceView(ctx, parsed, scale, offsetX, offsetY);
  } else if (view === 'issues' && report) {
    renderIssuesView(ctx, parsed, report, scale, offsetX, offsetY);
  } else if (view === 'stacking' && report) {
    renderStackingView(ctx, parsed, report, scale, offsetX, offsetY, bounds);
  } else {
    renderNormalView(ctx, parsed, scale, offsetX, offsetY);
  }
  
  // Draw zoom indicator
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  ctx.font = '11px sans-serif';
  ctx.fillText(`${Math.round(zoom * 100)}%`, 8, canvas.height - 8);
}

// Helper to transform Y coordinate (flip vertically)
function transformY(y, scale, offsetY) {
  return -y * scale + offsetY;
}

function drawGrid(ctx, canvas, scale, offsetX, offsetY, bounds) {
  ctx.strokeStyle = 'rgba(0,0,0,0.1)';
  ctx.lineWidth = 0.5;
  
  // Draw 1mm grid lines
  const gridSpacing = 10 * scale; // 10 units = 1mm
  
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
  
  // Adjust line width based on zoom
  const lineWidth = Math.max(0.5, Math.min(2, zoom * 0.8));
  
  groups.forEach((group, colorIndex) => {
    ctx.strokeStyle = COLORS[colorIndex % COLORS.length];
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
  
  // Draw stitch points at high zoom
  if (zoom >= 4) {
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
  
  const lineWidth = Math.max(0.5, Math.min(2, zoom * 0.8));
  ctx.lineWidth = lineWidth;
  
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
  if (zoom >= 6) {
    ctx.font = '9px sans-serif';
    ctx.fillStyle = '#333';
    for (let i = 0; i < stitches.length; i += Math.max(1, Math.floor(50 / zoom))) {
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
    for (const hotspot of dangerSpots) {
      const hx = hotspot.x * scale + offsetX;
      const hy = transformY(hotspot.y, scale, offsetY);
      const size = Math.max(8, zoom * 4);
      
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
      if (zoom >= 2) {
        ctx.font = `bold ${Math.max(10, zoom * 3)}px sans-serif`;
        ctx.fillStyle = '#991b1b';
        ctx.fillText(`${hotspot.density.toFixed(1)}`, hx + size + 3, hy + 4);
      }
    }
  }
  
  // Legend
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  ctx.fillRect(5, 5, 155, 95);
  ctx.strokeStyle = '#ccc';
  ctx.strokeRect(5, 5, 155, 95);
  
  ctx.font = 'bold 11px sans-serif';
  ctx.fillStyle = '#333';
  ctx.fillText('Density (stitches/mm²)', 10, 20);
  
  // Color scale with thresholds
  ctx.font = '10px sans-serif';
  
  // Green - OK
  ctx.fillStyle = 'rgba(34, 197, 94, 0.4)';
  ctx.fillRect(10, 28, 30, 12);
  ctx.fillStyle = '#333';
  ctx.fillText('< 2.5 OK', 45, 38);
  
  // Yellow - Moderate  
  ctx.fillStyle = 'rgba(180, 180, 60, 0.5)';
  ctx.fillRect(10, 43, 30, 12);
  ctx.fillStyle = '#333';
  ctx.fillText('2.5-4.0 Moderate', 45, 53);
  
  // Orange - Warning
  ctx.fillStyle = 'rgba(251, 146, 60, 0.6)';
  ctx.fillRect(10, 58, 30, 12);
  ctx.fillStyle = '#333';
  ctx.fillText(`4.0-5.0 Warning (${hotspots.filter(h => h.severity === 'warning').length})`, 45, 68);
  
  // Red - Danger
  ctx.fillStyle = 'rgba(220, 38, 38, 0.7)';
  ctx.fillRect(10, 73, 30, 12);
  ctx.strokeStyle = 'rgba(220, 38, 38, 1)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(18, 76);
  ctx.lineTo(28, 82);
  ctx.moveTo(28, 76);
  ctx.lineTo(18, 82);
  ctx.stroke();
  ctx.fillStyle = '#333';
  ctx.fillText(`> 5.0 DANGER (${dangerSpots.length})`, 45, 83);
}

function renderStackingView(ctx, parsed, report, scale, offsetX, offsetY, bounds) {
  // Draw base design with each color clearly visible
  const groups = getColorGroups(parsed);
  const lineWidth = Math.max(0.5, Math.min(2, zoom * 0.8));
  
  groups.forEach((group, colorIndex) => {
    ctx.strokeStyle = COLORS[colorIndex % COLORS.length];
    ctx.globalAlpha = 0.4;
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
  ctx.globalAlpha = 1;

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
      if (zoom >= 2) {
        ctx.fillStyle = '#fff';
        ctx.font = `${Math.max(8, zoom * 3)}px sans-serif`;
        ctx.fillText(
          `${cell.colors}c`, 
          rx + 3, 
          ry + cellHeight * scale - 3
        );
      }
    }
  }

  // Legend
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  ctx.fillRect(5, 5, 150, 75);
  ctx.strokeStyle = '#ccc';
  ctx.strokeRect(5, 5, 150, 75);
  
  ctx.fillStyle = 'rgba(168, 85, 247, 0.6)';
  ctx.fillRect(12, 15, 16, 12);
  ctx.fillStyle = '#333';
  ctx.font = '11px sans-serif';
  ctx.fillText(`Stacked regions (${stackedCells.length})`, 34, 24);
  
  ctx.strokeStyle = 'rgba(255, 0, 0, 0.7)';
  ctx.lineWidth = 2;
  ctx.strokeRect(12, 35, 16, 12);
  ctx.fillStyle = '#333';
  ctx.fillText('3+ color layers', 34, 44);
  
  ctx.fillStyle = '#666';
  ctx.font = '9px sans-serif';
  ctx.fillText('Purple = multiple colors overlap', 10, 60);
  ctx.fillText('"Nc" = N colors stacking', 10, 72);
}

function renderIssuesView(ctx, parsed, report, scale, offsetX, offsetY) {
  // At high zoom (>200%), show actual problem stitches instead of circles
  const showActualStitches = zoom > 2;
  
  if (showActualStitches) {
    // First draw non-problem stitches faintly
    ctx.globalAlpha = 0.15;
    const groups = getColorGroups(parsed);
    const lineWidth = Math.max(0.5, Math.min(2, zoom * 0.8));
    
    groups.forEach((group, colorIndex) => {
      ctx.strokeStyle = '#888';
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
    ctx.globalAlpha = 1;
    
    // Draw problem stitches with thick colored lines
    const stitches = parsed.stitches;
    
    // Draw short stitches (blue)
    if (report.issueLocations.short && report.issueLocations.short.length > 0) {
      ctx.strokeStyle = 'rgba(59, 130, 246, 0.9)';
      ctx.lineWidth = Math.max(3, zoom * 1.5);
      ctx.lineCap = 'round';
      
      for (const loc of report.issueLocations.short) {
        const idx = loc.index;
        if (idx > 0 && idx < stitches.length) {
          const prev = stitches[idx - 1];
          const curr = stitches[idx];
          ctx.beginPath();
          ctx.moveTo(prev.x * scale + offsetX, transformY(prev.y, scale, offsetY));
          ctx.lineTo(curr.x * scale + offsetX, transformY(curr.y, scale, offsetY));
          ctx.stroke();
          
          // Draw endpoint dots
          ctx.fillStyle = 'rgba(59, 130, 246, 1)';
          ctx.beginPath();
          ctx.arc(curr.x * scale + offsetX, transformY(curr.y, scale, offsetY), Math.max(2, zoom), 0, Math.PI * 2);
          ctx.fill();
        }
      }
      
      // Draw stitch index and length labels at high zoom
      if (zoom >= 3) {
        ctx.font = `${Math.max(10, zoom * 3)}px sans-serif`;
        for (const loc of report.issueLocations.short) {
          const idx = loc.index;
          if (idx > 0 && idx < stitches.length) {
            const curr = stitches[idx];
            const sx = curr.x * scale + offsetX;
            const sy = transformY(curr.y, scale, offsetY);
            
            // Background for readability
            const label = `#${idx} (${(loc.length * 0.1).toFixed(2)}mm)`;
            const textWidth = ctx.measureText(label).width;
            ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
            ctx.fillRect(sx + 4, sy - 14, textWidth + 4, 16);
            
            ctx.fillStyle = '#1d4ed8';
            ctx.fillText(label, sx + 6, sy - 2);
          }
        }
      }
    }
    
    // Draw long stitches (red)
    if (report.issueLocations.long && report.issueLocations.long.length > 0) {
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.9)';
      ctx.lineWidth = Math.max(3, zoom * 1.5);
      ctx.lineCap = 'round';
      
      for (const loc of report.issueLocations.long) {
        const idx = loc.index;
        if (idx > 0 && idx < stitches.length) {
          const prev = stitches[idx - 1];
          const curr = stitches[idx];
          ctx.beginPath();
          ctx.moveTo(prev.x * scale + offsetX, transformY(prev.y, scale, offsetY));
          ctx.lineTo(curr.x * scale + offsetX, transformY(curr.y, scale, offsetY));
          ctx.stroke();
          
          // Draw endpoint dots
          ctx.fillStyle = 'rgba(239, 68, 68, 1)';
          ctx.beginPath();
          ctx.arc(prev.x * scale + offsetX, transformY(prev.y, scale, offsetY), Math.max(2, zoom), 0, Math.PI * 2);
          ctx.arc(curr.x * scale + offsetX, transformY(curr.y, scale, offsetY), Math.max(2, zoom), 0, Math.PI * 2);
          ctx.fill();
        }
      }
      
      // Draw stitch index and length labels at high zoom
      if (zoom >= 3) {
        ctx.font = `${Math.max(10, zoom * 3)}px sans-serif`;
        for (const loc of report.issueLocations.long) {
          const idx = loc.index;
          if (idx > 0) {
            const prev = stitches[idx - 1];
            const curr = stitches[idx];
            const midX = ((prev.x + curr.x) / 2) * scale + offsetX;
            const midY = transformY((prev.y + curr.y) / 2, scale, offsetY);
            
            // Background for readability
            const label = `#${idx} (${(loc.length * 0.1).toFixed(1)}mm)`;
            const textWidth = ctx.measureText(label).width;
            ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
            ctx.fillRect(midX + 3, midY - 16, textWidth + 4, 16);
            
            ctx.fillStyle = '#b91c1c';
            ctx.fillText(label, midX + 5, midY - 4);
          }
        }
      }
    }
    
    // Draw density hotspots (warning = orange, danger = red)
    const hotspots = report.issueLocations.hotspots || [];
    if (hotspots.length > 0) {
      for (const hotspot of hotspots) {
        const sx = hotspot.x * scale + offsetX;
        const sy = transformY(hotspot.y, scale, offsetY);
        const size = Math.max(10, zoom * 5);
        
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
        if (zoom >= 3) {
          ctx.font = `${isDanger ? 'bold ' : ''}${Math.max(9, zoom * 2.5)}px sans-serif`;
          ctx.fillStyle = isDanger ? '#991b1b' : '#c2410c';
          ctx.fillText(`${hotspot.density.toFixed(1)}/mm²`, sx + size + 2, sy + 3);
        }
      }
    }
    
  } else {
    // Low zoom: use circle markers (original behavior)
    ctx.globalAlpha = 0.3;
    renderNormalView(ctx, parsed, scale, offsetX, offsetY);
    ctx.globalAlpha = 1;

    // Size markers based on zoom
    const shortSize = Math.max(3, 3 * zoom);
    const longSize = Math.max(5, 5 * zoom);
    const hotspotSize = Math.max(6, 6 * zoom);

    // Highlight short stitches (blue circles)
    if (report.issueLocations.short) {
      ctx.fillStyle = 'rgba(59, 130, 246, 0.8)';
      for (const loc of report.issueLocations.short) {
        const sx = loc.x * scale + offsetX;
        const sy = transformY(loc.y, scale, offsetY);
        ctx.beginPath();
        ctx.arc(sx, sy, shortSize, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Highlight long stitches (red circles)
    if (report.issueLocations.long) {
      ctx.fillStyle = 'rgba(239, 68, 68, 0.8)';
      for (const loc of report.issueLocations.long) {
        const sx = loc.x * scale + offsetX;
        const sy = transformY(loc.y, scale, offsetY);
        ctx.beginPath();
        ctx.arc(sx, sy, longSize, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    
    // Highlight density hotspots (warning = orange, danger = red)
    const hotspots = report.issueLocations.hotspots || [];
    if (hotspots.length > 0) {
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

  // Legend (always show)
  const hotspots = report.issueLocations.hotspots || [];
  const warningCount = hotspots.filter(h => h.severity === 'warning').length;
  const dangerCount = hotspots.filter(h => h.severity === 'danger').length;
  const hasHotspots = warningCount > 0 || dangerCount > 0;
  const legendHeight = hasHotspots ? (dangerCount > 0 && warningCount > 0 ? 90 : 73) : 55;
  
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  ctx.fillRect(5, 5, 145, legendHeight);
  ctx.strokeStyle = '#ccc';
  ctx.strokeRect(5, 5, 145, legendHeight);
  
  ctx.fillStyle = 'rgba(59, 130, 246, 0.9)';
  ctx.beginPath();
  ctx.arc(18, 20, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#333';
  ctx.font = '11px sans-serif';
  ctx.fillText(`Short < 0.5mm (${report.issueLocations.short?.length || 0})`, 30, 24);
  
  ctx.fillStyle = 'rgba(239, 68, 68, 0.9)';
  ctx.beginPath();
  ctx.arc(18, 38, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#333';
  ctx.fillText(`Long > 7mm (${report.issueLocations.long?.length || 0})`, 30, 42);
  
  let yPos = 56;
  if (warningCount > 0) {
    ctx.strokeStyle = 'rgba(251, 146, 60, 0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(18, yPos, 5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(251, 146, 60, 0.3)';
    ctx.fill();
    ctx.fillStyle = '#333';
    ctx.fillText(`Density 4-5 (${warningCount})`, 30, yPos + 4);
    yPos += 17;
  }
  
  if (dangerCount > 0) {
    ctx.strokeStyle = 'rgba(220, 38, 38, 0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(18, yPos, 5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(220, 38, 38, 0.3)';
    ctx.fill();
    // X mark
    ctx.strokeStyle = 'rgba(220, 38, 38, 1)';
    ctx.beginPath();
    ctx.moveTo(15, yPos - 3);
    ctx.lineTo(21, yPos + 3);
    ctx.moveTo(21, yPos - 3);
    ctx.lineTo(15, yPos + 3);
    ctx.stroke();
    ctx.fillStyle = '#333';
    ctx.fillText(`DANGER > 5 (${dangerCount})`, 30, yPos + 4);
  }
  
  // Show mode indicator
  ctx.fillStyle = '#666';
  ctx.font = '9px sans-serif';
  ctx.fillText(showActualStitches ? '(showing stitches)' : '(zoom >200% for detail)', 10, legendHeight + 2);
}

// Zoom and pan functions
function setZoom(newZoom, centerX, centerY) {
  const canvas = document.getElementById('canvas');
  const oldZoom = zoom;
  zoom = Math.max(0.5, Math.min(20, newZoom));
  
  // Adjust pan to zoom toward mouse position
  if (centerX !== undefined && centerY !== undefined) {
    const rect = canvas.getBoundingClientRect();
    const mouseX = centerX - rect.left - canvas.width / 2;
    const mouseY = centerY - rect.top - canvas.height / 2;
    
    panX = panX - mouseX * (zoom / oldZoom - 1);
    panY = panY - mouseY * (zoom / oldZoom - 1);
  }
  
  updateZoomDisplay();
  if (currentParsed) {
    render(currentParsed, canvas, currentView, currentReport);
  }
}

function resetView() {
  zoom = 1;
  panX = 0;
  panY = 0;
  updateZoomDisplay();
  if (currentParsed) {
    render(currentParsed, document.getElementById('canvas'), currentView, currentReport);
  }
}

function updateZoomDisplay() {
  document.getElementById('zoomLevel').textContent = `${Math.round(zoom * 100)}%`;
}

function toggleFullscreen() {
  const canvasWrap = document.getElementById('canvasWrap');
  const canvas = document.getElementById('canvas');
  const closeBtn = document.getElementById('closeFullscreen');
  
  isFullscreen = !isFullscreen;
  
  if (isFullscreen) {
    canvasWrap.classList.add('fullscreen');
    closeBtn.classList.add('visible');
    // Resize canvas to fill screen
    canvas.width = window.innerWidth - 40;
    canvas.height = window.innerHeight - 40;
  } else {
    canvasWrap.classList.remove('fullscreen');
    closeBtn.classList.remove('visible');
    canvas.width = 350;
    canvas.height = 350;
  }
  
  if (currentParsed) {
    render(currentParsed, canvas, currentView, currentReport);
  }
}

// ============================================
// UI Updates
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
  
  // Detailed metrics (includes file info + quality metrics)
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
      <div class="metric-value">${report.summary.widthIn}" × ${report.summary.heightIn}"</div>
      <div class="metric-sub">${report.summary.width} × ${report.summary.height}</div>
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
      <div class="metric-sub">stitches/mm²</div>
    </div>
    <div class="metric-card">
      <div class="metric-label">Hotspots</div>
      <div class="metric-value ${hotspotCount > 5 ? 'danger' : hotspotCount > 0 ? 'warning' : 'good'}">${hotspotCount}</div>
      <div class="metric-sub">${report.metrics.hotspots?.dangerCount || 0} danger zones</div>
    </div>
  `;

  // Combined Issues & Solutions
  const issuesSolutionsList = document.getElementById('issuesSolutionsList');
  
  // Map recommendations to issues using category matching
  const issueRecommendationPairs = report.issues.map(issue => {
    // Match by category first
    let relatedRec = report.recommendations.find(rec => 
      rec.category === issue.category
    );
    
    // For stitch_length category, ensure we match the right one (short vs long)
    if (issue.category === 'stitch_length' && relatedRec) {
      const stitchRecs = report.recommendations.filter(r => r.category === 'stitch_length');
      
      if (issue.title.toLowerCase().includes('short')) {
        relatedRec = stitchRecs.find(r => r.title.toLowerCase().includes('minimum'));
      } else if (issue.title.toLowerCase().includes('long')) {
        relatedRec = stitchRecs.find(r => r.title.toLowerCase().includes('auto-split'));
      }
    }
    
    // For color category, match by specific keywords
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
        <div class="icon">✓</div>
        <div class="message">No issues detected!</div>
        <div class="sub-message">This design looks ready for production</div>
      </div>
    `;
  } else {
    issuesSolutionsList.innerHTML = `<div class="issues-list">` + issueRecommendationPairs.map(({ issue, recommendation }) => {
      // Build stitch indices list if available
      let stitchIndices = '';
      if (issue.locations && issue.locations.length > 0) {
        const indices = issue.locations.slice(0, 8).map(loc => `#${loc.index}`);
        const more = issue.locations.length > 8 ? ` +${issue.locations.length - 8} more` : '';
        stitchIndices = `<div class="issue-stitch-indices">📍 ${indices.join(', ')}${more}</div>`;
      }
      
      return `
      <div class="issue-solution-card ${issue.severity}">
        <div class="issue-section">
          <div class="issue-section-header">
            <div class="issue-section-icon">${issue.severity === 'error' ? '✕' : issue.severity === 'warning' ? '!' : 'i'}</div>
            <div class="issue-section-title">${issue.title}</div>
          </div>
          <div class="issue-section-desc">${issue.description}</div>
          ${stitchIndices}
          <div class="issue-section-impact">⚡ ${issue.impact}</div>
        </div>
        ${recommendation ? `
          <div class="solution-section">
            <div class="solution-header">
              <span class="solution-header-icon">💡</span>
              <span>Solution</span>
            </div>
            <div class="solution-action">${recommendation.action}</div>
            <div class="solution-benefit">✓ ${recommendation.benefit}</div>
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
// ============================================
// Multi-Brand Thread Library
// Official RGB values where available
// ============================================

// Color family order for sorting
const COLOR_FAMILY_ORDER = ['white', 'yellow', 'orange', 'red', 'pink', 'purple', 'blue', 'green', 'brown', 'gray'];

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

// Get available colors for current brand filter
function getAvailableColors(brandFilter = null) {
  if (!brandFilter || brandFilter === '_all') {
    return THREAD_LIBRARY.allColors;
  }
  return THREAD_LIBRARY.brands[brandFilter]?.colors || [];
}

// Find thread by ID across all brands
function findThreadById(threadId) {
  return THREAD_LIBRARY.allColors.find(t => t.id === threadId);
}

// ============================================
// Visualizer
// ============================================

export { 
  render, 
  setZoom, 
  resetView, 
  updateZoomDisplay, 
  toggleFullscreen
};
