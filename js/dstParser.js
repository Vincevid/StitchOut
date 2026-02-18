/**
 * DST Embroidery File Parser
 *
 * DST (Tajima) is a widely-used binary stitch format.
 * - 512-byte header with metadata
 * - Fixed 3-byte records for all stitches/commands
 * - Inverted Y-axis (like EXP) - origin at bottom-left
 * - No color information in file - colors inferred from color change commands
 * - Units are 0.1mm per step
 *
 * TRIM COMMAND HANDLING:
 * DST format does not have an explicit TRIM command. Instead, TRIM is implied
 * after a sequence of 3 or more consecutive JUMP commands. This is a convention
 * used by embroidery machines to know when to trim the thread.
 *
 * Some files may include "fake jumps" (small movements that cancel out, like
 * +2 +2, -4 -4, +2 +2) to force a trim without significant movement, but most
 * files simply use natural jump sequences. This parser counts implied trims
 * by detecting when 3+ consecutive jumps are followed by a stitch.
 *
 * Record format (3 bytes per command):
 * - Byte 0: X displacement (-121 to +121)
 * - Byte 1: Y displacement (-121 to +121)
 * - Byte 2: Control flags
 *
 * Control byte (byte 2) bit meanings:
 * - Bit 7 (0x80): Set = control code, Clear = normal stitch
 * - Bit 6 (0x40): X sign (set = positive)
 * - Bit 5 (0x20): Y sign (set = positive)
 * - Bit 4 (0x10): X displacement bit 6
 * - Bit 3 (0x08): Y displacement bit 6
 * - Bit 2 (0x04): X displacement bit 5
 * - Bit 1 (0x02): Y displacement bit 5
 * - Bit 0 (0x01): X displacement bit 4 / Y displacement bit 4
 *
 * Common control codes:
 * - 0x83, 0xC3: Color change (bit 7 set with other flags)
 * - 0xF3: End of design
 * - Various jump combinations with bit 7 set
 */

/**
 * Parse DST header to extract metadata
 * @param {Uint8Array} data - File data
 * @returns {Object} Header information
 */
function parseHeader(data) {
  if (data.length < 512) {
    throw new Error('DST file too small - header must be 512 bytes');
  }

  // Convert header bytes to string for parsing
  const headerText = new TextDecoder('ascii').decode(data.slice(0, 512));

  // Extract label (LA:)
  const labelMatch = headerText.match(/LA:([^\r\n]+)/);
  const label = labelMatch ? labelMatch[1].trim() : 'Unknown';

  // Extract stitch count (ST:)
  const stitchMatch = headerText.match(/ST:\s*(\d+)/);
  const expectedStitches = stitchMatch ? parseInt(stitchMatch[1]) : null;

  // Extract color count (CO:)
  const colorMatch = headerText.match(/CO:\s*(\d+)/);
  const expectedColors = colorMatch ? parseInt(colorMatch[1]) : null;

  // Extract bounds (+X:, -X:, +Y:, -Y:)
  // NOTE: These are in CENTIMETERS per the DST specification!
  // We need to convert to 0.1mm units (multiply by 100)
  const bounds = {
    plusX: parseInt(headerText.match(/\+X:\s*(\d+)/)?.[1] || '0') * 100,  // cm to 0.1mm
    minusX: parseInt(headerText.match(/-X:\s*(\d+)/)?.[1] || '0') * 100, // cm to 0.1mm
    plusY: parseInt(headerText.match(/\+Y:\s*(\d+)/)?.[1] || '0') * 100, // cm to 0.1mm
    minusY: parseInt(headerText.match(/-Y:\s*(\d+)/)?.[1] || '0') * 100, // cm to 0.1mm
  };

  return {
    label,
    expectedStitches,
    expectedColors,
    bounds,
  };
}

/**
 * Decode X and Y displacements from the 3-byte DST record
 * Based on official DST specification from edutechwiki.unige.ch
 *
 * Encoding per documentation:
 * BYTE 1: y+1, y-1, y+9, y-9, x-9, x+9, x-1, x+1
 * BYTE 2: y+3, y-3, y+27, y-27, x-27, x+27, x-3, x+3
 * BYTE 3: c0, c1, y+81, y-81, x-81, x+81, set, set
 *
 * Each bit represents a directional increment:
 * - If y+1 bit is set, add 1 to Y
 * - If y-1 bit is set, subtract 1 from Y
 * - Bits can combine to create values from -121 to +121
 *
 * @param {number} b0 - First byte (bits 7-0)
 * @param {number} b1 - Second byte (bits 7-0)
 * @param {number} b2 - Third byte (control + displacement bits)
 * @returns {Object} {dx, dy} in 0.1mm units
 */
function decodeDelta(b0, b1, b2) {
  let dx = 0;
  let dy = 0;

  // Byte 0 (first byte) - bit mapping from MSB to LSB:
  // Bit 7: y+1
  // Bit 6: y-1
  // Bit 5: y+9
  // Bit 4: y-9
  // Bit 3: x-9
  // Bit 2: x+9
  // Bit 1: x-1
  // Bit 0: x+1
  if (b0 & 0x01) dx += 1;   // x+1
  if (b0 & 0x02) dx -= 1;   // x-1
  if (b0 & 0x04) dx += 9;   // x+9
  if (b0 & 0x08) dx -= 9;   // x-9
  if (b0 & 0x10) dy -= 9;   // y-9
  if (b0 & 0x20) dy += 9;   // y+9
  if (b0 & 0x40) dy -= 1;   // y-1
  if (b0 & 0x80) dy += 1;   // y+1

  // Byte 1 (second byte) - bit mapping:
  // Bit 7: y+3
  // Bit 6: y-3
  // Bit 5: y+27
  // Bit 4: y-27
  // Bit 3: x-27
  // Bit 2: x+27
  // Bit 1: x-3
  // Bit 0: x+3
  if (b1 & 0x01) dx += 3;   // x+3
  if (b1 & 0x02) dx -= 3;   // x-3
  if (b1 & 0x04) dx += 27;  // x+27
  if (b1 & 0x08) dx -= 27;  // x-27
  if (b1 & 0x10) dy -= 27;  // y-27
  if (b1 & 0x20) dy += 27;  // y+27
  if (b1 & 0x40) dy -= 3;   // y-3
  if (b1 & 0x80) dy += 3;   // y+3

  // Byte 2 (third byte) - bit mapping:
  // Bit 7: c0 (control bit 0)
  // Bit 6: c1 (control bit 1)
  // Bit 5: y+81
  // Bit 4: y-81
  // Bit 3: x-81
  // Bit 2: x+81
  // Bit 1: set (always set in valid DST)
  // Bit 0: set (always set in valid DST)
  if (b2 & 0x04) dx += 81;  // x+81
  if (b2 & 0x08) dx -= 81;  // x-81
  if (b2 & 0x10) dy -= 81;  // y-81
  if (b2 & 0x20) dy += 81;  // y+81

  return { dx, dy };
}

/**
 * Check if a control byte indicates a control command (not a normal stitch)
 * Per DST spec: C0 (bit 7) and C1 (bit 6) indicate control codes
 * @param {number} b2 - Control byte (third byte of record)
 * @returns {boolean}
 */
function isControlCode(b2) {
  // C0=0, C1=0 (both bits 7&6 clear) = Normal stitch
  // Any other combination is a control code
  return (b2 & 0xC0) !== 0;
}

/**
 * Determine the type of control command
 * Per DST specification:
 * - C0=0, C1=0: Normal Stitch (0x00 - 0x3F)
 * - C0=1, C1=0: Jump (0x80 - 0xBF)
 * - C0=1, C1=1: Color Change (0xC0 - 0xFF)
 * - C0=0, C1=1: Sequin Mode (0x40 - 0x7F)
 *
 * @param {number} b2 - Control byte
 * @returns {string} 'stop', 'end', 'jump', 'sequin', or 'trim'
 */
function getControlType(b2) {
  const c0 = (b2 & 0x80) !== 0;  // Bit 7
  const c1 = (b2 & 0x40) !== 0;  // Bit 6

  // Special case: 0xF3 is END command
  if (b2 === 0xF3) {
    return 'end';
  }

  // C0=1, C1=1: Color Change / Stop
  if (c0 && c1) {
    return 'stop';
  }

  // C0=1, C1=0: Jump
  if (c0 && !c1) {
    return 'jump';
  }

  // C0=0, C1=1: Sequin mode
  if (!c0 && c1) {
    return 'sequin';
  }

  // C0=0, C1=0: Normal stitch (shouldn't reach here if isControlCode worked)
  return 'stitch';
}

/**
 * Parse a DST file buffer into stitch data
 * @param {ArrayBuffer} buffer - Raw file contents
 * @returns {Object} Parsed embroidery data
 */
export function parseDST(buffer) {
  const data = new Uint8Array(buffer);

  // Parse header
  const header = parseHeader(data);

  const stitches = [];
  const colorChanges = []; // Indices where color changes occur

  let x = 0;
  let y = 0;
  let stitchCount = 0;
  let jumpCount = 0;
  let trimCount = 0;
  let colorCount = 1; // Start with 1 color
  let consecutiveJumps = 0; // Track consecutive jumps for implied trim detection
  let trimPosition = { x: 0, y: 0 }; // Track position where trim should be inserted

  // Stitch data starts at byte 512
  let i = 512;

  while (i < data.length - 2) {
    const b0 = data[i];
    const b1 = data[i + 1];
    const b2 = data[i + 2];

    // Check for control code
    if (isControlCode(b2)) {
      const controlType = getControlType(b2);

      if (controlType === 'end') {
        // End of design - check for trailing trim
        if (consecutiveJumps >= 3) {
          // Insert trim marker at the position before jumps started
          stitches.push({ x: trimPosition.x, y: trimPosition.y, type: 'trim', dx: 0, dy: 0 });
          trimCount++;
        }
        break;
      } else if (controlType === 'stop') {
        // Color change - record position but don't decode delta
        stitches.push({ x, y, type: 'stop', dx: 0, dy: 0 });
        colorChanges.push(stitches.length - 1);
        colorCount++;
        consecutiveJumps = 0; // Reset jump counter
      } else if (controlType === 'sequin') {
        // Sequin mode toggle - remap to jump (sequin is not a valid contract type)
        const { dx, dy } = decodeDelta(b0, b1, b2);
        if (dx !== 0 || dy !== 0) {
          x += dx;
          y += dy;
        }
        stitches.push({ x, y, type: 'jump', dx, dy });
        consecutiveJumps = 0; // Reset jump counter
      } else {
        // Jump - decode the movement
        const { dx, dy } = decodeDelta(b0, b1, b2);

        // If this is the first jump in a sequence, save the position BEFORE the jump
        if (consecutiveJumps === 0) {
          trimPosition = { x, y };
        }

        x += dx;
        y += dy;
        stitches.push({ x, y, type: 'jump', dx, dy });
        jumpCount++;
        consecutiveJumps++; // Increment consecutive jump counter

        // Note: Trim marker will be inserted when sequence ends
      }
    } else {
      // Normal stitch - decode movement
      const { dx, dy } = decodeDelta(b0, b1, b2);

      // Check for implied trim: 3+ consecutive jumps before this stitch
      if (consecutiveJumps >= 3) {
        // Insert trim marker at the position where stitching ended (before jumps started)
        stitches.push({ x: trimPosition.x, y: trimPosition.y, type: 'trim', dx: 0, dy: 0 });
        trimCount++;
      }

      x += dx;
      y += dy;
      stitches.push({ x, y, type: 'stitch', dx, dy });
      stitchCount++;
      consecutiveJumps = 0; // Reset jump counter
    }

    i += 3; // Always advance by 3 bytes
  }

  const bounds = calculateBounds(stitches);

  return {
    format: 'DST',
    header,
    stitches,
    colorChanges,
    stats: {
      totalCommands: stitches.length,
      stitchCount,  // Actual needle penetrations
      totalRecords: header.expectedStitches,  // Header ST: value (all binary records)
      jumpCount,
      trimCount,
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
 * Groups are separated by color change commands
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
