/**
 * PES Embroidery File Parser
 * 
 * Parses Brother/Babylock PES embroidery files by reading the PEC section.
 * 
 * PEC format uses variable-length coordinate encoding:
 * - Short form (1 byte): 7-bit signed for values -63 to +63
 * - Long form (2 bytes): 12-bit signed with command bits for values ±2047
 * 
 * Units: 1 coordinate unit = 0.1mm
 * 
 * IMPORTANT: PES uses a rotated coordinate system compared to other formats.
 * The parser swaps X and Y coordinates during parsing to match standard orientation.
 * This is a known quirk of PES/Brother machine coordinate systems.
 * 
 * @module pesParser
 * @version 1.0.0
 * @author Vincent (with Claude's assistance)
 */

/**
 * Parse a PES embroidery file
 * 
 * @param {ArrayBuffer} buffer - The PES file contents as an ArrayBuffer
 * @returns {Object} Parsed embroidery data
 * @returns {Array} returns.stitches - Array of stitch objects {x, y, type, dx?, dy?}
 * @returns {Array} returns.colorChanges - Indices where color changes occur
 * @returns {Object} returns.stats - Statistics (stitchCount, width, height, etc.)
 * @returns {Object} returns.bounds - Bounding box {minX, maxX, minY, maxY, width, height}
 * @returns {string} returns.format - Always 'PES'
 * @returns {string} returns.version - PES version string (e.g., '#PES0001')
 * 
 * @throws {Error} If file is not a valid PES file
 * @throws {Error} If PEC offset is invalid
 * 
 * @example
 * const response = await fetch('design.pes');
 * const buffer = await response.arrayBuffer();
 * const parsed = parsePES(buffer);
 * console.log(`Stitches: ${parsed.stats.stitchCount}`);
 * console.log(`Size: ${parsed.stats.widthInches}" Ã— ${parsed.stats.heightInches}"`);
 */
export function parsePES(buffer) {
  const data = new Uint8Array(buffer);
  
  // Read PES header
  const signature = String.fromCharCode(...data.slice(0, 8));
  if (!signature.startsWith('#PES')) {
    throw new Error('Not a valid PES file');
  }
  
  // Get PEC block offset (bytes 8-11, little-endian)
  const pecOffset = data[8] | (data[9] << 8) | (data[10] << 16) | (data[11] << 24);
  
  if (pecOffset >= data.length) {
    throw new Error('Invalid PEC offset');
  }
  
  // Read color count from PEC header (at PEC+48)
  // Value stored as count-1, so 0xFF means 0 colors
  const colorCountByte = data[pecOffset + 48];
  const colorCount = colorCountByte === 0xFF ? 0 : colorCountByte + 1;
  
  // PEC section structure:
  // - First section: PEC+0 to PEC+511 (512 bytes - label, colors, padding)
  // - Second section: PEC+512 onwards
  //   - 20 byte header (unknowns, width, height, etc.)
  //   - Then stitch data starts at PEC+532
  const stitchDataOffset = pecOffset + 512 + 20;
  
  // Parse stitches
  const stitches = [];
  const colorChanges = [];
  let x = 0, y = 0;
  let stitchCount = 0, jumpCount = 0, trimCount = 0;
  let i = stitchDataOffset;
  let currentColor = 1;
  let justChangedColor = false; // Track if we just had a color change
  let pendingStop = null; // Deferred stop stitch — emitted after the trim
  
  while (i < data.length - 1) {
    const b1 = data[i];
    
    // Check for END marker (0xFF)
    if (b1 === 0xFF) {
      break;
    }
    
    // Check for color change (0xFE 0xB0 followed by counter byte)
    if (b1 === 0xFE && data[i + 1] === 0xB0) {
      pendingStop = { x, y }; // Defer stop — emit after the trim (Rule 2)
      currentColor++;
      justChangedColor = true; // Mark that we just changed color
      i += 3; // Skip 0xFE, 0xB0, and counter byte
      continue;
    }
    
    // Decode X coordinate
    const xResult = decodeCoordinate(data, i);
    if (xResult.isCommand) {
      // Handle jump or trim command
      i = xResult.nextIndex;
      const yResult = decodeCoordinate(data, i);
      i = yResult.nextIndex;
      
      // PES uses rotated coordinate system - swap X and Y
      const dx = yResult.value;  // Swap: Y becomes X
      const dy = xResult.value;  // Swap: X becomes Y
      x += dx;
      y += dy;
      
      if (xResult.commandType === 'jump') {
        // Convert post-color-change jumps to trims (DST/JEF-style counting)
        if (justChangedColor && pendingStop) {
          stitches.push({ x, y, type: 'trim', dx, dy });
          trimCount++;
          stitches.push({ ...pendingStop, type: 'stop', dx: 0, dy: 0 });
          colorChanges.push(stitches.length - 1);
          pendingStop = null;
          justChangedColor = false; // Reset after handling
        } else {
          stitches.push({ x, y, type: 'jump', dx, dy });
          jumpCount++;
        }
      } else if (xResult.commandType === 'trim') {
        stitches.push({ x, y, type: 'trim', dx, dy });
        trimCount++;
        justChangedColor = false; // Reset flag on any explicit command
      }
    } else {
      // Regular stitch
      i = xResult.nextIndex;
      const yResult = decodeCoordinate(data, i);
      i = yResult.nextIndex;
      
      // PES uses rotated coordinate system - swap X and Y
      const dx = yResult.value;  // Swap: Y becomes X
      const dy = xResult.value;  // Swap: X becomes Y
      x += dx;
      y += dy;
      
      stitches.push({ x, y, type: 'stitch', dx, dy });
      stitchCount++;
      justChangedColor = false; // Reset flag on regular stitch
    }
  }
  
  // Flush any stop deferred to end of file (edge case: stop with no following jump)
  if (pendingStop) {
    stitches.push({ ...pendingStop, type: 'stop', dx: 0, dy: 0 });
    colorChanges.push(stitches.length - 1);
    pendingStop = null;
  }

  const bounds = calculateBounds(stitches);
  
  return {
    stitches,
    colorChanges,
    stats: {
      totalCommands: stitches.length,
      stitchCount,  // Actual needle penetrations
      totalRecords: stitchCount + trimCount + jumpCount + colorChanges.length,  // All binary commands (stops = colorChanges.length)
      jumpCount,
      trimCount,
      colorCount,
      width: bounds.width * 0.1,  // Convert to mm
      height: bounds.height * 0.1,
      widthInches: (bounds.width * 0.1 / 25.4).toFixed(2),
      heightInches: (bounds.height * 0.1 / 25.4).toFixed(2),
    },
    bounds,
    format: 'PES',
    version: signature,
  };
}

/**
 * Decode a PEC coordinate using variable-length encoding
 * 
 * Short form (1 byte): Bit 7 = 0
 *   Bits 6-0 are 7-bit signed value (-63 to +63)
 * 
 * Long form (2 bytes): Bit 7 = 1
 *   Bits 6-5-4 are command codes:
 *     001 = Jump
 *     010 = Trim
 *     000 = Normal stitch (long form)
 *   Bits 3-0 of byte 1 + all 8 bits of byte 2 = 12-bit signed value
 * 
 * @private
 * @param {Uint8Array} data - File data
 * @param {number} offset - Current byte offset
 * @returns {Object} Decoded coordinate result
 */
function decodeCoordinate(data, offset) {
  const b1 = data[offset];
  
  // Check if short form (bit 7 = 0)
  if ((b1 & 0x80) === 0) {
    // Short form: 7-bit signed
    let value = b1 & 0x7F;
    
    // Convert to signed (7-bit two's complement)
    if (value > 63) {
      value = value - 128;
    }
    
    return {
      value,
      isCommand: false,
      nextIndex: offset + 1
    };
  }
  
  // Long form (2 bytes)
  const b2 = data[offset + 1];
  
  // Extract command bits (bits 6-5-4 of first byte)
  const commandBits = (b1 >> 4) & 0x07;
  
  // Extract 12-bit value from remaining bits
  // Bits 3-0 of b1 are high nibble, all of b2 is low byte
  let value = ((b1 & 0x0F) << 8) | b2;
  
  // Convert to signed 12-bit two's complement
  if (value > 2047) {
    value = value - 4096;
  }
  
  // Determine command type from command bits
  let commandType = null;
  if (commandBits === 0b001) {
    commandType = 'jump';
  } else if (commandBits === 0b010) {
    commandType = 'trim';
  }
  
  return {
    value,
    isCommand: commandType !== null,
    commandType,
    nextIndex: offset + 2
  };
}

/**
 * Calculate bounding box for stitches
 * 
 * @private
 * @param {Array} stitches - Array of stitch objects
 * @returns {Object} Bounding box {minX, maxX, minY, maxY, width, height}
 */
function calculateBounds(stitches) {
  if (!stitches.length) {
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
    minX, maxX, minY, maxY,
    width: maxX - minX,
    height: maxY - minY
  };
}

/**
 * Get color groups from parsed data
 * 
 * Splits stitches into separate arrays by color changes.
 * Each group contains all stitches for one color/thread.
 * 
 * @param {Object} parsed - Parsed PES data from parsePES()
 * @returns {Array<Array>} Array of stitch groups, one per color
 * 
 * @example
 * const parsed = parsePES(buffer);
 * const groups = getColorGroups(parsed);
 * groups.forEach((group, colorIndex) => {
 *   console.log(`Color ${colorIndex + 1}: ${group.length} stitches`);
 * });
 */
export function getColorGroups(parsed) {
  const groups = [];
  let start = 0;
  
  for (const stopIndex of parsed.colorChanges) {
    groups.push(parsed.stitches.slice(start, stopIndex));
    start = stopIndex + 1;
  }
  
  if (start < parsed.stitches.length) {
    groups.push(parsed.stitches.slice(start));
  }
  
  return groups;
}

/**
 * Get PES file metadata without full parsing
 * 
 * Quickly extracts basic information from PES file header
 * without parsing all stitches.
 * 
 * @param {ArrayBuffer} buffer - The PES file contents
 * @returns {Object} Metadata
 * @returns {string} returns.version - PES version
 * @returns {number} returns.colorCount - Number of colors
 * @returns {number} returns.pecOffset - Offset to PEC section
 * 
 * @example
 * const metadata = getMetadata(buffer);
 * console.log(`PES Version: ${metadata.version}`);
 * console.log(`Colors: ${metadata.colorCount}`);
 */
export function getMetadata(buffer) {
  const data = new Uint8Array(buffer);
  
  const signature = String.fromCharCode(...data.slice(0, 8));
  if (!signature.startsWith('#PES')) {
    throw new Error('Not a valid PES file');
  }
  
  const pecOffset = data[8] | (data[9] << 8) | (data[10] << 16) | (data[11] << 24);
  const colorCountByte = data[pecOffset + 48];
  const colorCount = colorCountByte === 0xFF ? 0 : colorCountByte + 1;
  
  return {
    version: signature,
    colorCount,
    pecOffset
  };
}
