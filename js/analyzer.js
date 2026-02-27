
// Analyzer
// ============================================
const THRESHOLDS = {
  STITCH_MIN_LENGTH: 5,
  STITCH_MAX_WEARABLE: 70,
  STITCH_MAX_ABSOLUTE: 120,
  DENSITY_EXCESSIVE: 6.0,
  DENSITY_WARNING: 4.0,
  DENSITY_DANGER: 5.0,
  STACKING_DENSITY_MIN: 3.0,
  TRIM_RATIO_WARN: 0.01,
  CONSECUTIVE_JUMPS_MAX: 2,
  SHORT_BLOCK_STITCHES: 50,
  PING_PONG_DISTANCE_MM: 20,
  MIN_STITCH_COUNT_FOR_HOTSPOT: 5,
  FILL_MAX_STITCH_LENGTH: 12,  // 1.2mm — stitches at or below this are fill-like
};

function distance(s1, s2) {
  return Math.hypot(s2.x - s1.x, s2.y - s1.y);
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

function isTravelMove(stitches, index) {
  for (let j = index - 1; j >= Math.max(0, index - 3); j--) {
    const checkStitch = stitches[j];
    if (checkStitch.type === 'trim' || checkStitch.type === 'stop' || checkStitch.type === 'jump') {
      return true;
    }
    if (checkStitch.type === 'stitch' && j < index - 1 && j > 0) {
      const checkLen = distance(stitches[j - 1], checkStitch);
      if (checkLen > 5) break;
    }
  }
  return false;
}

// ============================================
// Color Sequencing Analysis Helpers
// ============================================

function buildColorBlocks(stitches, colorChanges, threads) {
  const blocks = [];
  const boundaries = [0, ...colorChanges, stitches.length];
  let blockIndex = 0;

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

    const colorId = threads ? (threads[blockIndex]?.rgb ?? null) : null;

    blocks.push({
      index: i,
      startIdx,
      endIdx,
      stitchCount: blockStitches.length,
      centroid,
      bounds,
      colorId,
    });
    blockIndex++;
  }

  return blocks;
}

function detectPingPongPatterns(colorBlocks) {
  const patterns = [];
  for (let i = 0; i < colorBlocks.length - 2; i++) {
    const blockA = colorBlocks[i];
    const blockA2 = colorBlocks[i + 2];

    const dist = Math.hypot(
      (blockA2.centroid.x - blockA.centroid.x) * 0.1,
      (blockA2.centroid.y - blockA.centroid.y) * 0.1
    );

    if (dist < THRESHOLDS.PING_PONG_DISTANCE_MM &&
        blockA.colorId !== null && blockA.colorId === blockA2.colorId) {
      patterns.push({
        firstBlock: blockA.index,
        separator: colorBlocks[i + 1].index,
        returnBlock: blockA2.index,
        distance: dist.toFixed(1),
        stitches: blockA.stitchCount + blockA2.stitchCount,
      });
    }
  }
  return patterns;
}

function detectSpatialDuplicates(colorBlocks) {
  const spatialGroups = [];
  const PROXIMITY_THRESHOLD = 30;
  const MIN_SEPARATION = 3;

  for (let i = 0; i < colorBlocks.length; i++) {
    const blockA = colorBlocks[i];
    const relatedBlocks = [blockA];

    for (let j = i + MIN_SEPARATION; j < colorBlocks.length; j++) {
      const blockB = colorBlocks[j];

      const dist = Math.hypot(
        (blockB.centroid.x - blockA.centroid.x) * 0.1,
        (blockB.centroid.y - blockA.centroid.y) * 0.1
      );

      if (dist < PROXIMITY_THRESHOLD) {
        const alreadyAdded = relatedBlocks.some(b => b.index === blockB.index);
        if (!alreadyAdded) {
          relatedBlocks.push(blockB);
        }
      }
    }

    if (relatedBlocks.length > 1) {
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

  return spatialGroups;
}

function analyzeColorSequencing(parsed) {
  const { stitches, colorChanges, stats, threads } = parsed;
  const issues = [];
  const recommendations = [];
  const metrics = {};

  if (stats.colorCount <= 1) return { issues, recommendations, metrics };

  const colorBlocks = buildColorBlocks(stitches, colorChanges, threads);

  // 1. SHORT COLOR BLOCKS
  const shortBlocks = colorBlocks.filter(b => b.stitchCount < THRESHOLDS.SHORT_BLOCK_STITCHES);

  // 2. PING-PONG DETECTION (A->B->A pattern)
  const pingPongPatterns = detectPingPongPatterns(colorBlocks);

  // 3. SPATIAL DUPLICATES (same area, separated colors)
  const spatialGroups = detectSpatialDuplicates(colorBlocks);

  // 4. EXCESSIVE CHANGES
  const uniqueColorEstimate = colorBlocks.length > 0 ?
    Math.max(1, Math.ceil(colorBlocks.length / 2)) : stats.colorCount;
  const changeRatio = colorChanges.length / uniqueColorEstimate;

  // Report issues
  if (shortBlocks.length > 0) {
    issues.push({
      severity: 'info',
      category: 'color',
      subcategory: 'color_short',
      title: 'Short color blocks detected',
      description: `${shortBlocks.length} color block(s) have fewer than ${THRESHOLDS.SHORT_BLOCK_STITCHES} stitches`,
      impact: 'Thread change overhead may outweigh benefit of separate color',
      detail: `Blocks: ${shortBlocks.map(b => `#${b.index} (${b.stitchCount} st)`).slice(0, 3).join(', ')}${shortBlocks.length > 3 ? '...' : ''}`,
    });

    recommendations.push({
      priority: 'low',
      category: 'color',
      subcategory: 'color_short',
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
      subcategory: 'color_pingpong',
      title: 'Color ping-pong detected',
      description: `${totalWasted} instance(s) where colors alternate unnecessarily`,
      impact: `Could save ${totalWasted} thread change(s) by combining adjacent blocks`,
      detail: `Example: Blocks #${pingPongPatterns[0].firstBlock} and #${pingPongPatterns[0].returnBlock} are ${pingPongPatterns[0].distance}mm apart`,
    });

    recommendations.push({
      priority: totalWasted > 2 ? 'medium' : 'low',
      category: 'color',
      subcategory: 'color_pingpong',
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
      subcategory: 'color_spatial',
      title: 'Spatially close color duplicates',
      description: `${spatialGroups.length} groups of colors used in nearby locations`,
      impact: `Could save ${totalWasted} thread change(s) by grouping same-area colors`,
      detail: `Example: Blocks ${spatialGroups[0].blocks.map(b => `#${b}`).join(', ')} (${spatialGroups[0].totalStitches} total stitches)`,
    });

    recommendations.push({
      priority: totalWasted > 3 ? 'medium' : 'low',
      category: 'color',
      subcategory: 'color_spatial',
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

  return { issues, recommendations, metrics };
}

// ============================================
// Individual Analysis Functions
// ============================================

function analyzeStitchLengths(parsed) {
  const issues = [];
  const recommendations = [];
  const lengths = [];
  const shortStitches = [];
  const longStitches = [];

  for (let i = 1; i < parsed.stitches.length; i++) {
    const prev = parsed.stitches[i - 1];
    const curr = parsed.stitches[i];
    if (curr.type === 'stitch' && prev.type === 'stitch' && !isTravelMove(parsed.stitches, i)) {
      const len = distance(prev, curr);
      lengths.push(len);
      if (len < THRESHOLDS.STITCH_MIN_LENGTH && len > 0) {
        shortStitches.push({ index: i, length: len, x: curr.x, y: curr.y });
      }
      if (len > THRESHOLDS.STITCH_MAX_WEARABLE) {
        longStitches.push({ index: i, length: len, x: curr.x, y: curr.y });
      }
    }
  }

  const metrics = {
    stitchLengths: {
      count: lengths.length,
      min: Math.min(...lengths),
      max: Math.max(...lengths),
      avg: mean(lengths),
      median: percentile(lengths, 0.5),
    },
  };

  if (shortStitches.length > 0) {
    issues.push({
      severity: shortStitches.length > 100 ? 'warning' : 'info',
      category: 'stitch_length',
      subcategory: 'stitch_short',
      title: 'Very short stitches detected',
      description: `${shortStitches.length} stitches (${(shortStitches.length/lengths.length*100).toFixed(1)}%) are under 0.5mm`,
      impact: 'May cause thread breaks or needle damage',
      locations: shortStitches.slice(0, 20),
    });
    recommendations.push({
      priority: 'medium',
      category: 'stitch_length',
      subcategory: 'stitch_short',
      title: 'Increase minimum stitch length',
      action: 'Set minimum stitch length to 0.5mm or higher in your digitizing software',
      benefit: 'Reduces thread breaks and improves stitch quality',
    });
  }

  if (longStitches.length > 0) {
    issues.push({
      severity: 'warning',
      category: 'stitch_length',
      subcategory: 'stitch_long',
      title: 'Long stitches detected',
      description: `${longStitches.length} stitches exceed 7mm (max: ${(Math.max(...longStitches.map(s=>s.length))*0.1).toFixed(1)}mm)`,
      impact: 'Long stitches may snag on wearables',
      locations: longStitches,
    });
    recommendations.push({
      priority: 'high',
      category: 'stitch_length',
      subcategory: 'stitch_long',
      title: 'Enable auto-split for long stitches',
      action: 'Use auto-split for satin stitches over 7mm, or convert to fill stitch',
      benefit: 'Prevents snagging and improves durability',
    });
  }

  return { issues, recommendations, metrics, issueLocations: { short: shortStitches, long: longStitches } };
}

function buildDensityGrid(stitches, bounds, gridSize) {
  const cellWidth = bounds.width / gridSize;
  const cellHeight = bounds.height / gridSize;
  const grid = Array(gridSize).fill(null).map(() => Array(gridSize).fill(0));

  for (const s of stitches) {
    if (s.type === 'stitch') {
      const gx = Math.min(gridSize - 1, Math.max(0, Math.floor((s.x - bounds.minX) / cellWidth)));
      const gy = Math.min(gridSize - 1, Math.max(0, Math.floor((s.y - bounds.minY) / cellHeight)));
      grid[gy][gx]++;
    }
  }

  return { grid, cellWidth, cellHeight };
}

function detectDensityHotspots(densityData, cellWidth, cellHeight, bounds) {
  const warningCells = densityData
    .filter(d => d.density >= THRESHOLDS.DENSITY_WARNING && d.density < THRESHOLDS.DENSITY_DANGER && d.count > THRESHOLDS.MIN_STITCH_COUNT_FOR_HOTSPOT)
    .sort((a, b) => b.density - a.density);

  const hotspots = densityData
    .filter(d => d.density >= THRESHOLDS.DENSITY_DANGER && d.count > THRESHOLDS.MIN_STITCH_COUNT_FOR_HOTSPOT)
    .sort((a, b) => b.density - a.density);

  const toLocation = (h, severity) => ({
    x: bounds.minX + (h.x + 0.5) * cellWidth,
    y: bounds.minY + (h.y + 0.5) * cellHeight,
    gridX: h.x,
    gridY: h.y,
    density: h.density,
    count: h.count,
    severity,
  });

  return {
    warningCells,
    hotspots,
    locations: [
      ...hotspots.map(h => toLocation(h, 'danger')),
      ...warningCells.map(h => toLocation(h, 'warning')),
    ],
  };
}

function analyzeDensity(parsed) {
  const issues = [];
  const recommendations = [];
  const { bounds, stats } = parsed;
  const areaMM2 = (bounds.width * 0.1) * (bounds.height * 0.1);

  const metrics = {
    density: {
      overall: stats.stitchCount / areaMM2,
      areaMM2,
    },
  };

  const gridSize = 25;
  const { grid, cellWidth, cellHeight } = buildDensityGrid(parsed.stitches, bounds, gridSize);
  metrics.densityGrid = grid;
  metrics.densityGridSize = gridSize;

  // Compute per-cell densities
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

  const sortedDensities = [...allDensities].sort((a, b) => a - b);
  metrics.densityStats = {
    median: sortedDensities[Math.floor(sortedDensities.length / 2)] || 0,
    p90: sortedDensities[Math.floor(sortedDensities.length * 0.9)] || 0,
    p95: sortedDensities[Math.floor(sortedDensities.length * 0.95)] || 0,
    max: Math.max(...allDensities, 0),
  };

  const { warningCells, hotspots, locations } = detectDensityHotspots(densityData, cellWidth, cellHeight, bounds);

  metrics.hotspots = {
    warningCount: warningCells.length,
    dangerCount: hotspots.length,
    warningThreshold: THRESHOLDS.DENSITY_WARNING,
    dangerThreshold: THRESHOLDS.DENSITY_DANGER,
    locations,
  };

  if (hotspots.length > 0) {
    issues.push({
      severity: 'error',
      category: 'density',
      subcategory: 'density_danger',
      title: 'Dangerous density hotspots detected',
      description: `${hotspots.length} areas exceed ${THRESHOLDS.DENSITY_DANGER} stitches/mm\u00b2`,
      impact: 'High risk of needle breaks, thread shredding, and fabric damage',
      detail: `Worst hotspot: ${hotspots[0].density.toFixed(1)} stitches/mm\u00b2`,
    });
    recommendations.push({
      priority: 'high',
      category: 'density',
      subcategory: 'density_danger',
      title: 'Reduce density in danger zones',
      action: 'Check for overlapping elements, reduce fill density to 0.45-0.5mm spacing, or add voids where layers stack',
      benefit: 'Prevents needle breaks and fabric damage',
    });
  }

  if (warningCells.length > 0) {
    issues.push({
      severity: 'warning',
      category: 'density',
      subcategory: 'density_warning',
      title: 'High density areas detected',
      description: `${warningCells.length} areas between ${THRESHOLDS.DENSITY_WARNING}-${THRESHOLDS.DENSITY_DANGER} stitches/mm\u00b2`,
      impact: 'May cause stiff embroidery or issues on delicate fabrics',
      detail: `Consider fabric type - these areas may be fine on heavy fabrics but problematic on lighter materials`,
    });
    if (hotspots.length === 0) {
      recommendations.push({
        priority: 'medium',
        category: 'density',
        subcategory: 'density_warning',
        title: 'Review density for your fabric',
        action: 'Test stitch-out on scrap fabric, especially in highlighted areas',
        benefit: 'Identifies potential issues before production',
      });
    }
  }

  return { issues, recommendations, metrics, hotspotLocations: locations.filter(l => l.severity === 'danger') };
}

function create2DGrid(size, cellFactory) {
  return Array(size).fill(null).map(() =>
    Array(size).fill(null).map(cellFactory)
  );
}

function analyzeStacking(parsed) {
  const issues = [];
  const recommendations = [];
  const { bounds, stitches } = parsed;

  // Skip analysis if bounds are degenerate (width or height is 0 or too small)
  if (bounds.width < 1 || bounds.height < 1) {
    return { issues, recommendations, metrics: { stacking: { stackedRegions: 0, totalStackedStitches: 0, stackedCells: [], maxColorsStacked: 0 } } };
  }

  // Split into trim-separated segments rather than colour groups so that
  // same-colour sections that physically overlap are each counted separately.
  // This catches single-colour designs (e.g. EXP) where adjacent pieces share
  // a colour but still stack at their edges.
  const segments = [];
  let currentSegment = [];
  for (const s of stitches) {
    if (s.type === 'trim' || s.type === 'stop') {
      if (currentSegment.length > 0) { segments.push(currentSegment); currentSegment = []; }
    } else {
      currentSegment.push(s);
    }
  }
  if (currentSegment.length > 0) segments.push(currentSegment);

  // Average stitch length per segment (used to identify fill-like segments)
  const segmentAvgLengths = segments.map(seg => {
    let total = 0, count = 0;
    for (let i = 1; i < seg.length; i++) {
      const prev = seg[i - 1], curr = seg[i];
      if (prev.type === 'stitch' && curr.type === 'stitch') {
        total += distance(prev, curr);
        count++;
      }
    }
    return count > 0 ? total / count : 0;
  });

  const overlapGridSize = 20;
  const overlapCellW = bounds.width / overlapGridSize;
  const overlapCellH = bounds.height / overlapGridSize;
  const segmentGrid = create2DGrid(overlapGridSize, () => new Set());
  const segmentCounts = create2DGrid(overlapGridSize, () => ({}));

  segments.forEach((segment, segIndex) => {
    for (const s of segment) {
      if (s.type === 'stitch') {
        const gx = Math.min(overlapGridSize - 1, Math.max(0, Math.floor((s.x - bounds.minX) / overlapCellW)));
        const gy = Math.min(overlapGridSize - 1, Math.max(0, Math.floor((s.y - bounds.minY) / overlapCellH)));

        if (segmentGrid[gy] && segmentGrid[gy][gx]) {
          segmentGrid[gy][gx].add(segIndex);
          segmentCounts[gy][gx][segIndex] = (segmentCounts[gy][gx][segIndex] || 0) + 1;
        }
      }
    }
  });

  const stackedRegions = [];
  const stackedCells = [];
  let totalStackedStitches = 0;

  for (let y = 0; y < overlapGridSize; y++) {
    for (let x = 0; x < overlapGridSize; x++) {
      const segsInCell = segmentGrid[y][x];
      if (segsInCell.size > 1) {
        const counts = segmentCounts[y][x];
        const totalInCell = Object.values(counts).reduce((a, b) => a + b, 0);
        const cellAreaMM2Stack = (overlapCellW * 0.1) * (overlapCellH * 0.1);
        const cellDensity = totalInCell / cellAreaMM2Stack;

        const significantSegs = [...segsInCell].filter(s => counts[s] > THRESHOLDS.MIN_STITCH_COUNT_FOR_HOTSPOT);
        const fillSegs = significantSegs.filter(s =>
          segmentAvgLengths[s] > 0 && segmentAvgLengths[s] <= THRESHOLDS.FILL_MAX_STITCH_LENGTH
        );

        if (fillSegs.length > 1 && cellDensity > THRESHOLDS.STACKING_DENSITY_MIN) {
          stackedRegions.push({
            x, y,
            colors: significantSegs,
            totalStitches: totalInCell,
            density: cellDensity,
            centerX: bounds.minX + (x + 0.5) * overlapCellW,
            centerY: bounds.minY + (y + 0.5) * overlapCellH,
          });
          stackedCells.push({ x, y, density: cellDensity, colors: significantSegs.length });
          totalStackedStitches += totalInCell;
        }
      }
    }
  }

  const metrics = {
    stacking: {
      stackedRegions: stackedRegions.length,
      totalStackedStitches,
      stackedCells,
      maxColorsStacked: stackedRegions.length > 0 ? Math.max(...stackedRegions.map(r => r.colors.length)) : 0,
    },
  };

  if (stackedRegions.length > 0) {
    const severity = stackedRegions.length > 10 || totalStackedStitches > 500 ? 'warning' : 'info';
    const avgDensity = mean(stackedRegions.map(r => r.density));

    issues.push({
      severity,
      category: 'stacking',
      subcategory: 'stacking',
      title: 'Stacked/overlapping fill regions detected',
      description: `${stackedRegions.length} areas have multiple fill layers stacking (${totalStackedStitches} stitches affected)`,
      impact: 'Creates "bulletproof" embroidery - stiff, may break needles, distorts fabric',
      detail: `Average density in stacked areas: ${avgDensity.toFixed(1)} stitches/mm\u00b2 (recommended max: 4.0)`,
    });
    recommendations.push({
      priority: stackedRegions.length > 5 ? 'high' : 'medium',
      category: 'stacking',
      subcategory: 'stacking',
      title: 'Reduce overlap between fill sections',
      action: 'Use voids/cutouts in lower layers where upper layers will stitch, or reduce density in overlapping areas by 30-50%',
      benefit: 'Prevents needle breaks, creates softer embroidery with better drape',
    });
  }

  return { issues, recommendations, metrics };
}

function analyzeJumpsAndTrims(parsed) {
  const issues = [];
  const recommendations = [];
  const { stats } = parsed;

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

  const trimCount = stats.trimCount ?? 0;
  const trimRatio = (trimCount + stats.jumpCount) / stats.stitchCount;

  const metrics = {
    trims: trimCount,
    jumps: stats.jumpCount,
    trimRatio,
    consecutiveJumps: maxConsecutive,
  };

  if (maxConsecutive > THRESHOLDS.CONSECUTIVE_JUMPS_MAX) {
    issues.push({
      severity: 'warning',
      category: 'pathing',
      subcategory: 'pathing_jumps',
      title: 'Consecutive jump sequences',
      description: `Found sequences of ${maxConsecutive}+ consecutive jumps`,
      impact: 'May indicate pathing issues',
    });
    recommendations.push({
      priority: 'high',
      category: 'pathing',
      subcategory: 'pathing_jumps',
      title: 'Review consecutive jumps',
      action: 'Check design sequencing; combine jumps or reorder elements',
      benefit: 'Cleaner back side and faster production',
    });
  }

  return { issues, recommendations, metrics, productiveDistance, travelDistance };
}

function analyzePathing(parsed) {
  // Pattern analysis
  const angleChanges = [];
  for (let i = 2; i < parsed.stitches.length; i++) {
    if (parsed.stitches[i].type !== 'stitch') continue;
    const ang1 = angle(parsed.stitches[i-2], parsed.stitches[i-1]);
    const ang2 = angle(parsed.stitches[i-1], parsed.stitches[i]);
    angleChanges.push(angleDiff(ang1, ang2));
  }
  const reversals = angleChanges.filter(a => a >= 150).length / angleChanges.length;

  return {
    metrics: {
      patterns: {
        dominantPattern: reversals > 0.3 ? 'satin-heavy' : 'fill-heavy',
        reversalRatio: reversals,
      },
    },
  };
}

// ============================================
// Main Coordinator
// ============================================

function analyzeEmbroidery(parsed) {
  const stitchResult = analyzeStitchLengths(parsed);
  const densityResult = analyzeDensity(parsed);
  const colorResult = analyzeColorSequencing(parsed);
  const stackingResult = analyzeStacking(parsed);
  const jumpResult = analyzeJumpsAndTrims(parsed);
  const pathResult = analyzePathing(parsed);

  const issues = [
    ...stitchResult.issues,
    ...densityResult.issues,
    ...colorResult.issues,
    ...stackingResult.issues,
    ...jumpResult.issues,
  ];
  const recommendations = [
    ...stitchResult.recommendations,
    ...densityResult.recommendations,
    ...colorResult.recommendations,
    ...stackingResult.recommendations,
    ...jumpResult.recommendations,
  ];
  const metrics = {
    ...stitchResult.metrics,
    ...densityResult.metrics,
    ...colorResult.metrics,
    ...stackingResult.metrics,
    ...jumpResult.metrics,
    ...pathResult.metrics,
  };

  // Compute pathing efficiency from jump analysis distances
  const efficiency = jumpResult.productiveDistance / (jumpResult.productiveDistance + jumpResult.travelDistance);
  metrics.pathing = { efficiency, productiveDistance: jumpResult.productiveDistance, travelDistance: jumpResult.travelDistance };

  // Calculate score
  let score = 100;
  for (const issue of issues) {
    if (issue.severity === 'error') score -= 15;
    else if (issue.severity === 'warning') score -= 8;
    else score -= 3;
  }
  if (efficiency > 0.98) score += 5;
  if (jumpResult.metrics.trimRatio < 0.005) score += 5;
  score = Math.max(0, Math.min(100, Math.round(score)));

  // Add success recommendations if no issues
  if (issues.length === 0) {
    recommendations.push({
      priority: 'low',
      category: 'general',
      subcategory: 'general',
      title: 'Design looks well-optimized',
      action: 'Consider a test stitch-out to verify quality on target fabric',
      benefit: 'Confirms digital analysis matches real-world results',
    });
  }

  const { stats } = parsed;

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
      short: stitchResult.issueLocations.short,
      long: stitchResult.issueLocations.long,
      hotspots: densityResult.hotspotLocations,
    },
  };
}

export { analyzeEmbroidery, THRESHOLDS };
