/**
 * EXP Embroidery File Parser
 * 
 * EXP is a binary stitch format used by Melco/Bernina machines.
 * - No header, starts directly with stitch data
 * - Each stitch is 2 bytes (signed X and Y deltas)
 * - Control codes start with 0x80
 * - Units are 0.1mm per step
 */

// Control codes
const CTRL = 0x80;
const STOP = 0x01;    // Color change
const JUMP = 0x02;    // Jump stitch (move without stitching)
const TRIM = 0x04;    // Trim thread

/**
 * Convert unsigned byte to signed (-128 to 127)
 */
function toSigned(byte) {
  return byte > 127 ? byte - 256 : byte;
}

/**
 * Parse an EXP file buffer into stitch data
 * @param {ArrayBuffer} buffer - Raw file contents
 * @returns {Object} Parsed embroidery data
 */
export function parseEXP(buffer) {
  const data = new Uint8Array(buffer);
  const stitches = [];
  const colorChanges = []; // Indices where color changes occur
  
  let x = 0;
  let y = 0;
  let i = 0;
  let stitchCount = 0;
  let jumpCount = 0;
  let trimCount = 0;
  let rawTrimCommands = 0; // Count ALL 80 04 commands in binary (for total records)
  let colorCount = 1; // Start with 1 color
  let consecutiveTrims = 0; // Track consecutive trims for consolidated counting
  let trimPosition = { x: 0, y: 0 }; // Track position where trim sequence starts
  let justChangedColor = false; // Track if we just had a color change

  while (i < data.length - 1) {
    const b1 = data[i];
    const b2 = data[i + 1];

    // Check for control code
    if (b1 === CTRL) {
      if (b2 === STOP) {
        // Color change / stop
        // Check for pending trim sequence before color change
        // Only count if we've started stitching and not skipping a sequence
        if (consecutiveTrims >= 1 && stitchCount > 0) {
          // Insert single trim marker at the position where sequence started
          stitches.push({ x: trimPosition.x, y: trimPosition.y, type: 'trim', dx: 0, dy: 0 });
          trimCount++;
        }
        consecutiveTrims = 0;
        
        stitches.push({ x, y, type: 'stop', dx: 0, dy: 0 });
        colorChanges.push(stitches.length - 1);
        colorCount++;
        justChangedColor = true; // Mark that we just changed color
        i += 2;
        continue;
      } else if (b2 === JUMP) {
        // Jump - next two bytes are the movement
        if (i + 3 < data.length) {
          const dx = toSigned(data[i + 2]);
          const dy = toSigned(data[i + 3]);
          
          // Check for pending trim sequence before jump
          // Only count if we've started stitching and not skipping a sequence
          if (consecutiveTrims >= 1 && stitchCount > 0) {
            stitches.push({ x: trimPosition.x, y: trimPosition.y, type: 'trim', dx: 0, dy: 0 });
            trimCount++;
          }
          consecutiveTrims = 0;
          justChangedColor = false; // Reset color change flag
          
          x += dx;
          y += dy;
          stitches.push({ x, y, type: 'jump', dx, dy });
          jumpCount++;
          i += 4;
          continue;
        }
      } else if (b2 === TRIM) {
        // Trim - next two bytes are the movement
        if (i + 3 < data.length) {
          const dx = toSigned(data[i + 2]);
          const dy = toSigned(data[i + 3]);
          
          rawTrimCommands++; // Count this trim command for total records
          
          // Skip trim entirely if it's part of a color change sequence
          // This includes ALL trims immediately following a color change
          if (justChangedColor && consecutiveTrims === 0) {
            // This is the first trim after a color change - skip this entire sequence
            // Set a flag to skip all consecutive trims in this sequence
            x += dx;
            y += dy;
            consecutiveTrims = -1; // Use -1 as a marker to skip this sequence
            i += 4;
            continue;
          } else if (consecutiveTrims === -1) {
            // Continue skipping trims in the post-color-change sequence
            x += dx;
            y += dy;
            i += 4;
            continue;
          }
          
          // If this is the first trim in a normal sequence, save the position BEFORE the trim
          if (consecutiveTrims === 0) {
            trimPosition = { x, y };
          }
          
          x += dx;
          y += dy;
          // Don't push individual trim commands - we'll add a marker after the sequence
          consecutiveTrims++;
          i += 4;
          continue;
        }
      } else if (b2 === CTRL) {
        // 80 80 - Check if this is truly end of file or an extended sequence
        // Pattern: 00 00 80 80 XX 00 80 04 ... appears to be a section marker, not EOF
        if (i + 2 < data.length) {
          const b3 = data[i + 2];
          // If followed by a small number and then 00, it's likely a section marker
          if (i + 3 < data.length && data[i + 3] === 0x00) {
            i += 4;
            continue;
          }
          // If followed by 80 (another control code), continue parsing
          if (b3 === 0x80) {
            i += 2;
            continue;
          }
        }
        // Only treat as EOF if we're near the end
        if (i >= data.length - 4) {
          // Don't count trailing trim sequence at EOF - it's final cleanup, not part of pattern
          break;
        }
        i += 2;
        continue;
      }
    }

    // Normal stitch
    const dx = toSigned(b1);
    const dy = toSigned(b2);
    
    // Check for pending trim sequence before normal stitch
    // Only count if we've already started stitching (not initial positioning)
    // And only if not skipping a post-color-change sequence (consecutiveTrims != -1)
    if (consecutiveTrims >= 1 && stitchCount > 0) {
      // Insert single trim marker at the position where sequence started
      stitches.push({ x: trimPosition.x, y: trimPosition.y, type: 'trim', dx: 0, dy: 0 });
      trimCount++;
    }
    
    // Reset trim tracking and color change flags
    consecutiveTrims = 0;
    
    // Only reset justChangedColor flag if this is a real movement stitch
    // Zero-movement stitches (dx=0, dy=0) after color changes are common and shouldn't reset the flag
    if (dx !== 0 || dy !== 0) {
      justChangedColor = false;
    }
    
    x += dx;
    y += dy;
    stitches.push({ x, y, type: 'stitch', dx, dy });
    stitchCount++;
    i += 2;
  }
  
  // Don't count trailing trim sequence at end of file - it's final cleanup
  // (consecutiveTrims is intentionally not checked here)

  const bounds = calculateBounds(stitches);

  return {
    stitches,
    colorChanges,
    stats: {
      totalCommands: stitches.length,
      stitchCount, // Actual needle penetrations
      totalRecords: stitchCount + rawTrimCommands, // Total binary records (what spreadsheet reports)
      jumpCount,
      trimCount, // Consolidated trim markers (pattern trims only)
      rawTrimCommands, // All 80 04 commands in binary
      colorCount,
      width: bounds.width * 0.1,  // Convert to mm
      height: bounds.height * 0.1, // Convert to mm
      widthInches: (bounds.width * 0.1 / 25.4).toFixed(2),
      heightInches: (bounds.height * 0.1 / 25.4).toFixed(2),
    },
    bounds,
  };
}

/**
 * Calculate bounding box of all stitches
 */
function calculateBounds(stitches) {
  if (stitches.length === 0) {
    return { minX: 0, maxX: 0, minY: 0, maxY: 0, width: 0, height: 0 };
  }

  let minX = Infinity, maxX = -Infinity;
  let minY = Infinity, maxY = -Infinity;

  for (const s of stitches) {
    minX = Math.min(minX, s.x);
    maxX = Math.max(maxX, s.x);
    minY = Math.min(minY, s.y);
    maxY = Math.max(maxY, s.y);
  }

  return {
    minX,
    maxX,
    minY,
    maxY,
    width: maxX - minX,
    height: maxY - minY,
  };
}

/**
 * Get stitches grouped by color
 */
export function getColorGroups(parsed) {
  const groups = [];
  let start = 0;

  for (const stopIndex of parsed.colorChanges) {
    groups.push(parsed.stitches.slice(start, stopIndex));
    start = stopIndex + 1;
  }

  // Add remaining stitches after last color change
  if (start < parsed.stitches.length) {
    groups.push(parsed.stitches.slice(start));
  }

  return groups;
}

// For Node.js testing
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { parseEXP, getColorGroups };
}
