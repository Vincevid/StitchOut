// Analyzer
// ============================================
const THRESHOLDS = {
  STITCH_MIN_LENGTH: 5,
  STITCH_MAX_WEARABLE: 70,
  STITCH_MAX_ABSOLUTE: 120,
  DENSITY_EXCESSIVE: 6.0,
  TRIM_RATIO_WARN: 0.01,
  CONSECUTIVE_JUMPS_MAX: 2,
};

function distance(s1, s2) {
  return Math.sqrt(Math.pow(s2.x - s1.x, 2) + Math.pow(s2.y - s1.y, 2));
}

function angle(s1, s2) {
  return Math.atan2(s2.y - s1.y, s2.x - s1.x) * (180 / Math.PI);
}

function angleDiff(a1, a2) {
  let diff = Math.abs(a2 - a1);
  return diff > 180 ? 360 - diff : diff;
}

function mean(arr) {
  return arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0;
}

function percentile(arr, p) {
  const sorted = [...arr].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length * p)];
}

// ============================================
// Color Sequencing Analysis Helpers
// ============================================

function buildColorBlocks(stitches, colorChanges) {
  const blocks = [];
  const boundaries = [0, ...colorChanges, stitches.length];
  
  for (let i = 0; i < boundaries.length - 1; i++) {
    const startIdx = boundaries[i];
    const endIdx = boundaries[i + 1];
    const blockStitches = stitches.slice(startIdx, endIdx).filter(s => s.type === 'stitch');
    
    if (blockStitches.length === 0) continue;
    
    // Calculate centroid
    const centroid = {
      x: blockStitches.reduce((sum, s) => sum + s.x, 0) / blockStitches.length,
      y: blockStitches.reduce((sum, s) => sum + s.y, 0) / blockStitches.length,
    };
    
    // Calculate bounds
    const bounds = {
      minX: Math.min(...blockStitches.map(s => s.x)),
      maxX: Math.max(...blockStitches.map(s => s.x)),
      minY: Math.min(...blockStitches.map(s => s.y)),
      maxY: Math.max(...blockStitches.map(s => s.y)),
    };
    
    blocks.push({
      index: i,
      startIdx,
      endIdx,
      stitchCount: blockStitches.length,
      centroid,
      bounds,
    });
  }
  
  return blocks;
}

function analyzeColorSequencing(parsed, issues, recommendations, metrics) {
  const { stitches, colorChanges, stats } = parsed;
  
  if (stats.colorCount <= 1) return; // No color changes to analyze
  
  const colorBlocks = buildColorBlocks(stitches, colorChanges);
  const colorIssues = [];
  
  // 1. SHORT COLOR BLOCKS (< 50 stitches)
  const shortBlocks = colorBlocks.filter(b => b.stitchCount < 50);
  
  // 2. PING-PONG DETECTION (A→B→A pattern)
  const pingPongPatterns = [];
  for (let i = 0; i < colorBlocks.length - 2; i++) {
    const blockA = colorBlocks[i];
    const blockA2 = colorBlocks[i + 2];
    
    // Calculate distance between first and third block
    const distance = Math.sqrt(
      Math.pow((blockA2.centroid.x - blockA.centroid.x) * 0.1, 2) +
      Math.pow((blockA2.centroid.y - blockA.centroid.y) * 0.1, 2)
    );
    
    // Flag if blocks are close enough to potentially combine (< 20mm)
    if (distance < 20) {
      pingPongPatterns.push({
        firstBlock: blockA.index,
        separator: colorBlocks[i + 1].index,
        returnBlock: blockA2.index,
        distance: distance.toFixed(1),
        stitches: blockA.stitchCount + blockA2.stitchCount,
      });
    }
  }
  
  // 3. SPATIAL DUPLICATES (same area, separated colors)
  const spatialGroups = [];
  const PROXIMITY_THRESHOLD = 30; // 30mm
  const MIN_SEPARATION = 3; // At least 3 blocks apart
  
  for (let i = 0; i < colorBlocks.length; i++) {
    const blockA = colorBlocks[i];
    const relatedBlocks = [blockA];
    
    for (let j = i + MIN_SEPARATION; j < colorBlocks.length; j++) {
      const blockB = colorBlocks[j];
      
      const dist = Math.sqrt(
        Math.pow((blockB.centroid.x - blockA.centroid.x) * 0.1, 2) +
        Math.pow((blockB.centroid.y - blockA.centroid.y) * 0.1, 2)
      );
      
      if (dist < PROXIMITY_THRESHOLD) {
        const alreadyAdded = relatedBlocks.some(b => b.index === blockB.index);
        if (!alreadyAdded) {
          relatedBlocks.push(blockB);
        }
      }
    }
    
    if (relatedBlocks.length > 1) {
      // Check if already reported
      const alreadyReported = spatialGroups.some(g => 
        g.blocks.some(b => b === blockA.index)
      );
      
      if (!alreadyReported) {
        spatialGroups.push({
          blocks: relatedBlocks.map(b => b.index),
          totalStitches: relatedBlocks.reduce((sum, b) => sum + b.stitchCount, 0),
        });
      }
    }
  }
  
  // 4. EXCESSIVE CHANGES
  const uniqueColorEstimate = colorBlocks.length > 0 ? 
    Math.max(1, Math.ceil(colorBlocks.length / 2)) : stats.colorCount;
  const changeRatio = colorChanges.length / uniqueColorEstimate;
  
  // Report issues
  if (shortBlocks.length > 0) {
    issues.push({
      severity: 'info',
      category: 'color',
      title: 'Short color blocks detected',
      description: `${shortBlocks.length} color block(s) have fewer than 50 stitches`,
      impact: 'Thread change overhead may outweigh benefit of separate color',
      detail: `Blocks: ${shortBlocks.map(b => `#${b.index} (${b.stitchCount} st)`).slice(0, 3).join(', ')}${shortBlocks.length > 3 ? '...' : ''}`,
    });
    
    recommendations.push({
      priority: 'low',
      category: 'color',
      title: 'Review short color blocks',
      action: 'Consider consolidating small color blocks or using running stitch with adjacent color',
      benefit: 'Reduces thread changes and production time',
    });
  }
  
  if (pingPongPatterns.length > 0) {
    const totalWasted = pingPongPatterns.length;
    issues.push({
      severity: totalWasted > 2 ? 'warning' : 'info',
      category: 'color',
      title: 'Color ping-pong detected',
      description: `${totalWasted} instance(s) where colors alternate unnecessarily`,
      impact: `Could save ${totalWasted} thread change(s) by combining adjacent blocks`,
      detail: `Example: Blocks #${pingPongPatterns[0].firstBlock} and #${pingPongPatterns[0].returnBlock} are ${pingPongPatterns[0].distance}mm apart`,
    });
    
    recommendations.push({
      priority: totalWasted > 2 ? 'medium' : 'low',
      category: 'color',
      title: 'Combine alternating color blocks',
      action: 'Resequence design to stitch same-color blocks together when spatially close',
      benefit: `Saves ${totalWasted} thread change(s) (~${totalWasted * 30} seconds per piece)`,
    });
  }
  
  if (spatialGroups.length > 1) {
    const totalWasted = spatialGroups.reduce((sum, g) => sum + (g.blocks.length - 1), 0);
    issues.push({
      severity: totalWasted > 3 ? 'warning' : 'info',
      category: 'color',
      title: 'Spatially close color duplicates',
      description: `${spatialGroups.length} groups of colors used in nearby locations`,
      impact: `Could save ${totalWasted} thread change(s) by grouping same-area colors`,
      detail: `Example: Blocks ${spatialGroups[0].blocks.map(b => `#${b}`).join(', ')} (${spatialGroups[0].totalStitches} total stitches)`,
    });
    
    recommendations.push({
      priority: totalWasted > 3 ? 'medium' : 'low',
      category: 'color',
      title: 'Group nearby color blocks',
      action: 'Stitch all colors in one area before moving to next area',
      benefit: `Saves ${totalWasted} thread change(s) (~${totalWasted * 30} seconds per piece)`,
    });
  }
  
  // Store color metrics
  metrics.colorSequencing = {
    totalBlocks: colorBlocks.length,
    shortBlocks: shortBlocks.length,
    pingPongCount: pingPongPatterns.length,
    spatialGroups: spatialGroups.length,
    changeRatio: changeRatio.toFixed(2),
  };
}

function analyzeEmbroidery(parsed) {
  const issues = [];
  const recommendations = [];
  const metrics = {};

  // Analyze stitch lengths
  const lengths = [];
  const shortStitches = [];
  const longStitches = [];

  for (let i = 1; i < parsed.stitches.length; i++) {
    const prev = parsed.stitches[i - 1];
    const curr = parsed.stitches[i];
    if (curr.type === 'stitch') {
      const len = distance(prev, curr);
      lengths.push(len);
      if (len < THRESHOLDS.STITCH_MIN_LENGTH && len > 0) {
        shortStitches.push({ index: i, length: len, x: curr.x, y: curr.y });
      }
      if (len > THRESHOLDS.STITCH_MAX_WEARABLE) {
        // Check if this is actually a travel move (follows trim, stop, or jump)
        // Look back up to 3 stitches to find a trim/stop/jump
        let isTravel = false;
        for (let j = i - 1; j >= Math.max(0, i - 3); j--) {
          const checkStitch = parsed.stitches[j];
          if (checkStitch.type === 'trim' || checkStitch.type === 'stop' || checkStitch.type === 'jump') {
            isTravel = true;
            break;
          }
          // If we hit a normal stitch with significant length, stop looking
          if (checkStitch.type === 'stitch' && j < i - 1) {
            const checkLen = distance(parsed.stitches[j - 1], checkStitch);
            if (checkLen > 5) break; // Normal stitch, not part of travel sequence
          }
        }
        
        if (!isTravel) {
          longStitches.push({ index: i, length: len, x: curr.x, y: curr.y });
        }
      }
    }
  }

  metrics.stitchLengths = {
    count: lengths.length,
    min: Math.min(...lengths),
    max: Math.max(...lengths),
    avg: mean(lengths),
    median: percentile(lengths, 0.5),
  };

  if (shortStitches.length > 0) {
    issues.push({
      severity: shortStitches.length > 100 ? 'warning' : 'info',
      category: 'stitch_length',
      title: 'Very short stitches detected',
      description: `${shortStitches.length} stitches (${(shortStitches.length/lengths.length*100).toFixed(1)}%) are under 0.5mm`,
      impact: 'May cause thread breaks or needle damage',
      locations: shortStitches.slice(0, 20),
    });
    recommendations.push({
      priority: 'medium',
      category: 'stitch_length',
      title: 'Increase minimum stitch length',
      action: 'Set minimum stitch length to 0.5mm or higher in your digitizing software',
      benefit: 'Reduces thread breaks and improves stitch quality',
    });
  }

  if (longStitches.length > 0) {
    issues.push({
      severity: 'warning',
      category: 'stitch_length',
      title: 'Long stitches detected',
      description: `${longStitches.length} stitches exceed 7mm (max: ${(Math.max(...longStitches.map(s=>s.length))*0.1).toFixed(2)}mm)`,
      impact: 'Long stitches may snag on wearables',
      locations: longStitches,
    });
    recommendations.push({
      priority: 'high',
      category: 'stitch_length',
      title: 'Enable auto-split for long stitches',
      action: 'Use auto-split for satin stitches over 7mm, or convert to fill stitch',
      benefit: 'Prevents snagging and improves durability',
    });
  }

  // Analyze density
  const { bounds, stats } = parsed;
  const areaMM2 = (bounds.width * 0.1) * (bounds.height * 0.1);
  metrics.density = {
    overall: stats.stitchCount / areaMM2,
    areaMM2,
  };

  // High-resolution density grid (25x25 = 625 cells for detailed hotspot detection)
  const gridSize = 25;
  const cellWidth = bounds.width / gridSize;
  const cellHeight = bounds.height / gridSize;
  const grid = Array(gridSize).fill(null).map(() => Array(gridSize).fill(0));

  for (const s of parsed.stitches) {
    if (s.type === 'stitch') {
      const gx = Math.min(gridSize - 1, Math.max(0, Math.floor((s.x - bounds.minX) / cellWidth)));
      const gy = Math.min(gridSize - 1, Math.max(0, Math.floor((s.y - bounds.minY) / cellHeight)));
      grid[gy][gx]++;
    }
  }
  metrics.densityGrid = grid;
  metrics.densityGridSize = gridSize;

  // ==========================================
  // DENSITY HOTSPOT DETECTION
  // Find areas with excessive stitch density that may cause problems
  // Standard fill density is ~4 stitches/mm², problem areas are >6-8
  // ==========================================
  const cellAreaMM2 = (cellWidth * 0.1) * (cellHeight * 0.1);
  const allDensities = [];
  const densityData = [];
  
  for (let y = 0; y < gridSize; y++) {
    for (let x = 0; x < gridSize; x++) {
      if (grid[y][x] > 0) {
        const density = grid[y][x] / cellAreaMM2;
        allDensities.push(density);
        densityData.push({ x, y, density, count: grid[y][x] });
      }
    }
  }
  
  // Calculate density statistics
  const sortedDensities = [...allDensities].sort((a, b) => a - b);
  const medianDensity = sortedDensities[Math.floor(sortedDensities.length / 2)] || 0;
  const p90Density = sortedDensities[Math.floor(sortedDensities.length * 0.9)] || 0;
  const p95Density = sortedDensities[Math.floor(sortedDensities.length * 0.95)] || 0;
  const maxDensity = Math.max(...allDensities, 0);
  
  metrics.densityStats = {
    median: medianDensity,
    p90: p90Density,
    p95: p95Density,
    max: maxDensity,
  };
  
  // Identify hotspots: cells with problematic density levels
  // Thresholds based on real-world testing:
  // - 4.0 stitches/mm²: Warning level - may cause issues on some fabrics
  // - 5.0 stitches/mm²: Danger level - high risk of needle breaks, puckering
  // TODO: Make thresholds adjustable based on fabric type:
  //   - Delicate fabrics (silk, organza): lower thresholds (3.0/4.0)
  //   - Standard fabrics (cotton, twill): current thresholds (4.0/5.0)
  //   - Heavy fabrics (denim, canvas): higher thresholds (5.0/6.0)
  const DENSITY_WARNING_THRESHOLD = 4.0;  // stitches/mm² - concerning
  const DENSITY_HOTSPOT_THRESHOLD = 5.0;  // stitches/mm² - problematic
  
  const warningCells = densityData
    .filter(d => d.density >= DENSITY_WARNING_THRESHOLD && d.density < DENSITY_HOTSPOT_THRESHOLD && d.count > 5)
    .sort((a, b) => b.density - a.density);
  
  const hotspots = densityData
    .filter(d => d.density >= DENSITY_HOTSPOT_THRESHOLD && d.count > 5)
    .sort((a, b) => b.density - a.density);
  
  // Store hotspot locations for visualization
  const hotspotLocations = hotspots.map(h => ({
    x: bounds.minX + (h.x + 0.5) * cellWidth,
    y: bounds.minY + (h.y + 0.5) * cellHeight,
    gridX: h.x,
    gridY: h.y,
    density: h.density,
    count: h.count,
    severity: 'danger',
  }));
  
  // Also track warning-level cells
  const warningLocations = warningCells.map(h => ({
    x: bounds.minX + (h.x + 0.5) * cellWidth,
    y: bounds.minY + (h.y + 0.5) * cellHeight,
    gridX: h.x,
    gridY: h.y,
    density: h.density,
    count: h.count,
    severity: 'warning',
  }));
  
  metrics.hotspots = {
    warningCount: warningCells.length,
    dangerCount: hotspots.length,
    warningThreshold: DENSITY_WARNING_THRESHOLD,
    dangerThreshold: DENSITY_HOTSPOT_THRESHOLD,
    locations: [...hotspotLocations, ...warningLocations],
  };
  
  if (hotspots.length > 0) {
    const worstDensity = hotspots[0].density;
    issues.push({
      severity: 'error',
      category: 'density',
      title: 'Dangerous density hotspots detected',
      description: `${hotspots.length} areas exceed ${DENSITY_HOTSPOT_THRESHOLD} stitches/mm²`,
      impact: 'High risk of needle breaks, thread shredding, and fabric damage',
      detail: `Worst hotspot: ${worstDensity.toFixed(1)} stitches/mm²`,
    });
    recommendations.push({
      priority: 'high',
      category: 'density',
      title: 'Reduce density in danger zones',
      action: 'Check for overlapping elements, reduce fill density to 0.45-0.5mm spacing, or add voids where layers stack',
      benefit: 'Prevents needle breaks and fabric damage',
    });
  }
  
  if (warningCells.length > 0) {
    issues.push({
      severity: 'warning',
      category: 'density',
      title: 'High density areas detected',
      description: `${warningCells.length} areas between ${DENSITY_WARNING_THRESHOLD}-${DENSITY_HOTSPOT_THRESHOLD} stitches/mm²`,
      impact: 'May cause stiff embroidery or issues on delicate fabrics',
      detail: `Consider fabric type - these areas may be fine on heavy fabrics but problematic on lighter materials`,
    });
    if (hotspots.length === 0) {
      recommendations.push({
        priority: 'medium',
        category: 'density',
        title: 'Review density for your fabric',
        action: 'Test stitch-out on scrap fabric, especially in highlighted areas',
        benefit: 'Identifies potential issues before production',
      });
    }
  }

  // ==========================================
  // OVERLAP/STACKING DETECTION
  // Detects when stitches from different color blocks pass through the same area
  // This creates "bulletproof" embroidery that's stiff, hard to penetrate, and may break needles
  // ==========================================
  const overlapGridSize = 20; // Finer grid for overlap detection
  const overlapCellW = bounds.width / overlapGridSize;
  const overlapCellH = bounds.height / overlapGridSize;
  // Track which color blocks have stitches in each cell
  const colorBlockGrid = Array(overlapGridSize).fill(null).map(() => 
    Array(overlapGridSize).fill(null).map(() => new Set())
  );
  // Also track stitch counts per color block per cell
  const colorBlockCounts = Array(overlapGridSize).fill(null).map(() => 
    Array(overlapGridSize).fill(null).map(() => ({}))
  );
  
  // Identify color blocks
  const colorGroups = getColorGroups(parsed);
  
  colorGroups.forEach((group, colorIndex) => {
    for (const s of group) {
      if (s.type === 'stitch') {
        const gx = Math.min(overlapGridSize - 1, Math.max(0, Math.floor((s.x - bounds.minX) / overlapCellW)));
        const gy = Math.min(overlapGridSize - 1, Math.max(0, Math.floor((s.y - bounds.minY) / overlapCellH)));
        colorBlockGrid[gy][gx].add(colorIndex);
        colorBlockCounts[gy][gx][colorIndex] = (colorBlockCounts[gy][gx][colorIndex] || 0) + 1;
      }
    }
  });
  
  // Find cells with multiple color blocks (indicating stacking)
  const stackedRegions = [];
  const stackedCells = [];
  let totalStackedStitches = 0;
  
  for (let y = 0; y < overlapGridSize; y++) {
    for (let x = 0; x < overlapGridSize; x++) {
      const colorsInCell = colorBlockGrid[y][x];
      if (colorsInCell.size > 1) {
        // Multiple colors passed through this cell - potential stacking
        const counts = colorBlockCounts[y][x];
        const totalInCell = Object.values(counts).reduce((a, b) => a + b, 0);
        const cellAreaMM2Stack = (overlapCellW * 0.1) * (overlapCellH * 0.1);
        const cellDensity = totalInCell / cellAreaMM2Stack;
        
        // Only flag if there's significant stitching from multiple colors
        // (not just a stray stitch passing through)
        const significantColors = [...colorsInCell].filter(c => counts[c] > 5);
        
        if (significantColors.length > 1 && cellDensity > 3.0) {
          stackedRegions.push({
            x, y,
            colors: significantColors,
            totalStitches: totalInCell,
            density: cellDensity,
            centerX: bounds.minX + (x + 0.5) * overlapCellW,
            centerY: bounds.minY + (y + 0.5) * overlapCellH,
          });
          stackedCells.push({ x, y, density: cellDensity, colors: significantColors.length });
          totalStackedStitches += totalInCell;
        }
      }
    }
  }
  
  metrics.stacking = {
    stackedRegions: stackedRegions.length,
    totalStackedStitches,
    stackedCells,
    maxColorsStacked: stackedRegions.length > 0 ? Math.max(...stackedRegions.map(r => r.colors.length)) : 0,
  };
  
  if (stackedRegions.length > 0) {
    const severity = stackedRegions.length > 10 || totalStackedStitches > 500 ? 'warning' : 'info';
    const avgDensity = mean(stackedRegions.map(r => r.density));
    
    issues.push({
      severity,
      category: 'stacking',
      title: 'Stacked/overlapping fill regions detected',
      description: `${stackedRegions.length} areas have multiple color layers stacking (${totalStackedStitches} stitches affected)`,
      impact: 'Creates "bulletproof" embroidery - stiff, may break needles, distorts fabric',
      detail: `Average density in stacked areas: ${avgDensity.toFixed(1)} stitches/mm² (recommended max: 4.0)`,
    });
    recommendations.push({
      priority: stackedRegions.length > 5 ? 'high' : 'medium',
      category: 'stacking',
      title: 'Reduce overlap between fill sections',
      action: 'Use voids/cutouts in lower layers where upper layers will stitch, or reduce density in overlapping areas by 30-50%',
      benefit: 'Prevents needle breaks, creates softer embroidery with better drape',
    });
  }
  // ==========================================

  // Analyze jumps/trims
  let consecutiveJumps = 0;
  let maxConsecutive = 0;
  let productiveDistance = 0;
  let travelDistance = 0;

  for (let i = 1; i < parsed.stitches.length; i++) {
    const dist = distance(parsed.stitches[i-1], parsed.stitches[i]);
    if (parsed.stitches[i].type === 'stitch') {
      productiveDistance += dist;
      if (consecutiveJumps > THRESHOLDS.CONSECUTIVE_JUMPS_MAX) {
        maxConsecutive = Math.max(maxConsecutive, consecutiveJumps);
      }
      consecutiveJumps = 0;
    } else {
      travelDistance += dist;
      consecutiveJumps++;
    }
  }

  const efficiency = productiveDistance / (productiveDistance + travelDistance);
  metrics.pathing = { efficiency, productiveDistance, travelDistance };

  const trimRatio = (stats.trimCount + stats.jumpCount) / stats.stitchCount;
  metrics.trimRatio = trimRatio;
  metrics.trims = stats.trimCount;
  metrics.jumps = stats.jumpCount;

  if (maxConsecutive > THRESHOLDS.CONSECUTIVE_JUMPS_MAX) {
    issues.push({
      severity: 'warning',
      category: 'pathing',
      title: 'Consecutive jump sequences',
      description: `Found sequences of ${maxConsecutive}+ consecutive jumps`,
      impact: 'May indicate pathing issues',
    });
    recommendations.push({
      priority: 'high',
      category: 'pathing',
      title: 'Review consecutive jumps',
      action: 'Check design sequencing; combine jumps or reorder elements',
      benefit: 'Cleaner back side and faster production',
    });
  }

  // Pattern analysis
  const angleChanges = [];
  for (let i = 2; i < parsed.stitches.length; i++) {
    if (parsed.stitches[i].type !== 'stitch') continue;
    const ang1 = angle(parsed.stitches[i-2], parsed.stitches[i-1]);
    const ang2 = angle(parsed.stitches[i-1], parsed.stitches[i]);
    angleChanges.push(angleDiff(ang1, ang2));
  }
  const reversals = angleChanges.filter(a => a >= 150).length / angleChanges.length;
  metrics.patterns = {
    dominantPattern: reversals > 0.3 ? 'satin-heavy' : 'fill-heavy',
    reversalRatio: reversals,
  };

  // Analyze color sequencing
  analyzeColorSequencing(parsed, issues, recommendations, metrics);

  // Calculate score
  let score = 100;
  for (const issue of issues) {
    if (issue.severity === 'error') score -= 15;
    else if (issue.severity === 'warning') score -= 8;
    else score -= 3;
  }
  if (efficiency > 0.98) score += 5;
  if (trimRatio < 0.005) score += 5;
  score = Math.max(0, Math.min(100, Math.round(score)));

  // Add success recommendations if no issues
  if (issues.length === 0) {
    recommendations.push({
      priority: 'low',
      category: 'general',
      title: 'Design looks well-optimized',
      action: 'Consider a test stitch-out to verify quality on target fabric',
      benefit: 'Confirms digital analysis matches real-world results',
    });
  }

  return {
    score,
    issues,
    recommendations,
    metrics,
    summary: {
      totalStitches: stats.stitchCount,
      colors: stats.colorCount,
      width: `${stats.width.toFixed(1)}mm`,
      height: `${stats.height.toFixed(1)}mm`,
      widthIn: stats.widthInches,
      heightIn: stats.heightInches,
    },
    issueLocations: {
      short: shortStitches,
      long: longStitches,
      hotspots: hotspotLocations,
    },
  };
}

// ============================================
// Rendering with Zoom/Pan Support
// ============================================
const COLORS = ['#2d5a27', '#e67e22', '#c0392b', '#8e44ad', '#2980b9', '#16a085'];
let currentParsed = null;
let currentReport = null;
let currentView = 'normal';

// Zoom and pan state

export { analyzeEmbroidery, THRESHOLDS };
