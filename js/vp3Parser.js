/**
 * VP3 Embroidery File Format Parser
 *
 * VP3 is a Pfaff format organized into hierarchical color blocks.
 * Unlike most formats, it's conceptually structured as sets of unbroken
 * stitches in particular colors rather than low-level machine commands.
 *
 * Key characteristics:
 * - Big-endian byte order (opposite of PES)
 * - Coordinates in 0.1mm units directly (despite spec saying "microns * 100")
 * - Standard coordinate system (origin bottom-left, Y-axis normal)
 * - UTF-16BE for production strings, UTF-8 for thread metadata
 * - Rich thread information (color, material, weight, brand)
 * - Variable-length stitch encoding with long form for jumps
 *
 * IMPORTANT NOTES ON SPEC vs REALITY:
 * - The edutechwiki spec documentation has some inaccuracies:
 *   1. File Data 020 extends section is 20 bytes, not 8 bytes
 *   2. Design Block 030 has 8 extra bytes after half-dimensions (unknown purpose)
 *   3. Coordinates in stitch data are already in 0.1mm, not microns*100
 *   4. These corrections were determined through reverse engineering real files
 *
 * File structure:
 * 1. Header (magic string, production info)
 * 2. File Data 020 (EOF location, extends, counts)
 * 3. Design Block 030 (design center, dimensions, metadata)
 * 4. Color Blocks 050 (each contains thread info and stitch data)
 *    - Thread metadata (RGB, material, weight, brand)
 *    - Stitch Data 010 (encoded stitches)
 *
 * @format VP3
 * @coordinate-system Standard (origin bottom-left, Y-axis normal)
 * @precision Microns (1/1000 mm)
 * @byte-order Big-endian
 */

/**
 * Parse VP3 file from ArrayBuffer
 * @param {ArrayBuffer} buffer - VP3 file data
 * @returns {Object} Parsed embroidery data with stitches, colors, metadata
 */
export function parseVP3(buffer) {
    const view = new DataView(buffer);
    let offset = 0;

    const stitches = [];
    const colorChanges = [];
    const threads = [];
    let stitchCount = 0;
    let jumpCount = 0;
    let trimCount = 0;

    try {
        // Parse header
        const header = parseHeader(view, offset);
        offset = header.nextOffset;
        const author = header.productionString;

        // Parse File Data 020
        const fileData = parseFileData020(view, offset);
        offset = fileData.nextOffset;
        const description = fileData.notes;

        const totalColorBlocks = fileData.threadCount;
        const designCount = fileData.designCount;

        // Parse Design Block 030
        const designBlock = parseDesignBlock030(view, offset);
        offset = designBlock.nextOffset;

        const designCenter = designBlock.center;
        const colorBlocksInDesign = designBlock.colorBlockCount;

        // Parse all color blocks
        let currentX = 0;
        let currentY = 0;
        let prevX = 0;
        let prevY = 0;

        for (let i = 0; i < colorBlocksInDesign; i++) {
            const colorBlock = parseColorBlock050(view, offset, designCenter, currentX, currentY);
            offset = colorBlock.nextOffset;

            // Add thread info
            threads.push({
                index: i,
                code: colorBlock.thread.catalog || i.toString(),
                brand: colorBlock.thread.brand || 'Unknown',
                description: colorBlock.thread.description || 'Unknown',
                rgb: colorBlock.thread.rgb
            });

            // Add stitches with dx/dy, inserting stop marker per Rule 2:
            // any leading trims of a new color block must come BEFORE the stop.
            if (i > 0) {
                // Emit leading trims first (Rule 2: no trim immediately after stop)
                let j = 0;
                while (j < colorBlock.stitches.length && colorBlock.stitches[j].type === 'trim') {
                    const stitch = colorBlock.stitches[j];
                    const dx = stitch.x - prevX;
                    const dy = stitch.y - prevY;
                    stitches.push({ x: stitch.x, y: stitch.y, type: 'trim', dx, dy });
                    prevX = stitch.x;
                    prevY = stitch.y;
                    trimCount++;
                    j++;
                }
                // Now emit the stop
                stitches.push({ x: prevX, y: prevY, type: 'stop', dx: 0, dy: 0 });
                colorChanges.push(stitches.length - 1);
                // Emit remaining stitches
                for (; j < colorBlock.stitches.length; j++) {
                    const stitch = colorBlock.stitches[j];
                    const dx = stitch.x - prevX;
                    const dy = stitch.y - prevY;
                    stitches.push({ x: stitch.x, y: stitch.y, type: stitch.type, dx, dy });
                    prevX = stitch.x;
                    prevY = stitch.y;
                    if (stitch.type === 'stitch') stitchCount++;
                    else if (stitch.type === 'jump') jumpCount++;
                    else if (stitch.type === 'trim') trimCount++;
                }
            } else {
                // First color block: skip leading trims/jumps (initial positioning, Rule 1)
                let j = 0;
                while (j < colorBlock.stitches.length && colorBlock.stitches[j].type !== 'stitch') {
                    prevX = colorBlock.stitches[j].x;
                    prevY = colorBlock.stitches[j].y;
                    j++;
                }
                for (; j < colorBlock.stitches.length; j++) {
                    const stitch = colorBlock.stitches[j];
                    const dx = stitch.x - prevX;
                    const dy = stitch.y - prevY;
                    stitches.push({ x: stitch.x, y: stitch.y, type: stitch.type, dx, dy });
                    prevX = stitch.x;
                    prevY = stitch.y;
                    if (stitch.type === 'stitch') stitchCount++;
                    else if (stitch.type === 'jump') jumpCount++;
                    else if (stitch.type === 'trim') trimCount++;
                }
            }

            // Update current position for next color block
            if (colorBlock.stitches.length > 0) {
                const lastStitch = colorBlock.stitches[colorBlock.stitches.length - 1];
                currentX = lastStitch.x;
                currentY = lastStitch.y;
            }
        }

        // VP3 stores Y-inverted coordinates. Absolute positions (design center,
        // start positions) are negated when read, but stitch deltas accumulate
        // in the file's native coordinate system. Flip the entire design by
        // negating all Y values uniformly so colors stay aligned.
        for (const stitch of stitches) {
            stitch.y = -stitch.y;
            stitch.dy = -stitch.dy;
        }

        // Calculate bounds from stitches
        const bounds = calculateBoundsFromStitches(stitches);

        return {
            stitches,
            colorChanges,
            stats: {
                totalCommands: stitches.length,
                stitchCount,  // Actual needle penetrations
                totalRecords: stitchCount + jumpCount + trimCount + colorChanges.length,  // All binary records (no END in VP3)
                jumpCount,
                trimCount,
                colorCount: threads.length,
                width: bounds.width * 0.1,  // Convert to mm
                height: bounds.height * 0.1, // Convert to mm
                widthInches: (bounds.width * 0.1 / 25.4).toFixed(2),
                heightInches: (bounds.height * 0.1 / 25.4).toFixed(2),
            },
            bounds,
            threads,
            metadata: {
                format: 'VP3',
                unitsPerMM: 10,
                author,
                description
            }
        };

    } catch (error) {
        console.error('VP3 parsing error:', error);
        throw new Error(`Failed to parse VP3: ${error.message}`);
    }
}

/**
 * Parse VP3 header with magic string and production info
 */
function parseHeader(view, offset) {
    // Magic string: "%vsm%" (5 bytes)
    const magic = readString(view, offset, 5);
    if (magic !== '%vsm%') {
        throw new Error(`Invalid VP3 magic: ${magic}`);
    }
    offset += 5;

    // Null terminator
    offset += 1; // skip 0x00

    // Production string length (16-bit big-endian)
    const productionLength = view.getUint16(offset, false); // false = big-endian
    offset += 2;

    // Production string (UTF-16BE)
    const productionString = readUTF16BE(view, offset, productionLength);
    offset += productionLength;

    return {
        magic,
        productionString,
        nextOffset: offset
    };
}

/**
 * Parse File Data 020 section with bounds and counts
 */
function parseFileData020(view, offset) {
    // Tag: 0x00 0x02 0x00
    const tag = view.getUint8(offset) << 16 | view.getUint8(offset + 1) << 8 | view.getUint8(offset + 2);
    if (tag !== 0x000200) {
        throw new Error(`Expected 020 tag, got ${tag.toString(16)}`);
    }
    offset += 3;

    // Bytes to EOF (32-bit big-endian)
    // Note: spec table incorrectly shows "2" bytes but 32-bit is 4 bytes
    const bytesToEOF = view.getUint32(offset, false);
    offset += 4;

    // Notes string length (16-bit big-endian)
    const notesLength = view.getUint16(offset, false);
    offset += 2;

    // Notes string (UTF-16BE)
    const notes = notesLength > 0 ? readUTF16BE(view, offset, notesLength) : '';
    offset += notesLength;

    // Extends section - documentation says 8 bytes, but real files have 20 bytes
    // First 8 bytes: outer bounds
    // Next 8 bytes: appear to duplicate some values
    // Last 4 bytes: unknown purpose
    // Values are in microns (* 100), Y is negated in file
    const right = view.getInt16(offset, false) / 100.0; // convert from microns to 0.1mm
    const top = -view.getInt16(offset + 2, false) / 100.0; // negate Y
    const left = view.getInt16(offset + 4, false) / 100.0;
    const bottom = -view.getInt16(offset + 6, false) / 100.0; // negate Y
    offset += 20; // Skip all 20 bytes of extends data

    const bounds = {
        minX: left,
        maxX: right,
        minY: bottom,
        maxY: top
    };

    // File count information (5 bytes)
    const unknown1 = view.getUint8(offset); // 0x00
    const threadCount = view.getUint8(offset + 1);
    const unknown2 = view.getUint8(offset + 2); // 0x0C
    const unknown3 = view.getUint8(offset + 3); // 0x00
    const designCount = view.getUint8(offset + 4);
    offset += 5;

    return {
        bytesToEOF,
        notes,
        bounds,
        threadCount,
        designCount,
        nextOffset: offset
    };
}

/**
 * Parse Design Block 030 section
 */
function parseDesignBlock030(view, offset) {
    // Tag: 0x00 0x03 0x00
    const tag = view.getUint8(offset) << 16 | view.getUint8(offset + 1) << 8 | view.getUint8(offset + 2);
    if (tag !== 0x000300) {
        throw new Error(`Expected 030 tag, got ${tag.toString(16)}`);
    }
    offset += 3;

    // Bytes to end of design (32-bit big-endian)
    const bytesToEndOfDesign = view.getUint32(offset, false);
    offset += 4;

    // Design center (in microns)
    const centerX = view.getInt32(offset, false) / 100.0;
    const centerY = -view.getInt32(offset + 4, false) / 100.0; // negate Y
    offset += 8;

    // Unknown bytes (3 bytes, usually 0x00 0x00 0x00)
    offset += 3;

    // Half width and half height (in microns)
    const halfWidthNeg = view.getInt32(offset, false) / 100.0;
    const halfWidthPos = view.getInt32(offset + 4, false) / 100.0;
    const halfHeightNeg = view.getInt32(offset + 8, false) / 100.0;
    const halfHeightPos = view.getInt32(offset + 12, false) / 100.0;
    offset += 16;

    // Extra 8 bytes found in real files (not in spec documentation)
    // Purpose unknown, possibly stitch density or hoop-related data
    offset += 8;

    // Notes string length (16-bit big-endian)
    const notesLength = view.getUint16(offset, false);
    offset += 2;

    // Notes string (UTF-16BE)
    const notes = notesLength > 0 ? readUTF16BE(view, offset, notesLength) : '';
    offset += notesLength;

    // Unknown data (usually 0x64 0x64)
    offset += 2;

    // Unknown data (16 bytes)
    offset += 16;

    // Magic string "xxPP" (4 bytes)
    const magic = readString(view, offset, 4);
    offset += 4;

    // Unknown bytes (2 bytes, usually 0x01 0x00)
    offset += 2;

    // Production string length (16-bit big-endian)
    const productionLength = view.getUint16(offset, false);
    offset += 2;

    // Production string (UTF-16BE)
    const productionString = readUTF16BE(view, offset, productionLength);
    offset += productionLength;

    // Color block count (16-bit big-endian)
    const colorBlockCount = view.getUint16(offset, false);
    offset += 2;

    return {
        center: { x: centerX, y: centerY },
        notes,
        productionString,
        colorBlockCount,
        nextOffset: offset
    };
}

/**
 * Parse Color Block 050 section
 */
function parseColorBlock050(view, offset, designCenter, currentX, currentY) {
    // Tag: 0x00 0x05 0x00
    const tag = view.getUint8(offset) << 16 | view.getUint8(offset + 1) << 8 | view.getUint8(offset + 2);
    if (tag !== 0x000500) {
        throw new Error(`Expected 050 tag, got ${tag.toString(16)}`);
    }
    offset += 3;

    // Bytes to next block (32-bit big-endian)
    const bytesToNextBlock = view.getUint32(offset, false);
    offset += 4;

    // Start position from center (in microns)
    const startPosX = view.getInt32(offset, false) / 100.0;
    const startPosY = -view.getInt32(offset + 4, false) / 100.0; // negate Y
    offset += 8;

    // Parse thread data
    const thread = parseVP3Thread(view, offset);
    offset = thread.nextOffset;

    // Position shift in block (delta from first to last stitch, in microns)
    const positionShiftX = view.getInt32(offset, false) / 100.0;
    const positionShiftY = -view.getInt32(offset + 4, false) / 100.0; // negate Y
    offset += 8;

    // Parse stitch data
    const stitchData = parseStitchData010(view, offset, designCenter, startPosX, startPosY);
    offset = stitchData.nextOffset;

    // End of color block marker (1 byte, 0x00)
    offset += 1;

    return {
        thread: thread.thread,
        stitches: stitchData.stitches,
        nextOffset: offset
    };
}

/**
 * Parse VP3 thread metadata
 */
function parseVP3Thread(view, offset) {
    // Number of colors in thread (usually 1)
    const colorCount = view.getUint8(offset);
    offset += 1;

    // Mixing method (0 = hard transition, 1 = gradient)
    const mixingMethod = view.getUint8(offset);
    offset += 1;

    // Parse color entries (6 bytes each)
    const colors = [];
    for (let i = 0; i < colorCount; i++) {
        const r = view.getUint8(offset);
        const g = view.getUint8(offset + 1);
        const b = view.getUint8(offset + 2);
        const colorParts = view.getUint8(offset + 3); // usually 0x0A
        const lengthForColor = view.getUint16(offset + 4, false);
        offset += 6;

        colors.push({ r, g, b, parts: colorParts, length: lengthForColor });
    }

    // Material type (1 byte)
    const material = view.getUint8(offset);
    offset += 1;

    // Thread weight (1 byte, usually 40 = 0x28)
    const weight = view.getUint8(offset);
    offset += 1;

    // Catalog string length (16-bit big-endian)
    const catalogLength = view.getUint16(offset, false);
    offset += 2;

    // Catalog string (UTF-8)
    const catalog = catalogLength > 0 ? readUTF8(view, offset, catalogLength) : '';
    offset += catalogLength;

    // Description string length (16-bit big-endian)
    const descLength = view.getUint16(offset, false);
    offset += 2;

    // Description string (UTF-8)
    const description = descLength > 0 ? readUTF8(view, offset, descLength) : '';
    offset += descLength;

    // Brand string length (16-bit big-endian)
    const brandLength = view.getUint16(offset, false);
    offset += 2;

    // Brand string (UTF-8)
    const brand = brandLength > 0 ? readUTF8(view, offset, brandLength) : '';
    offset += brandLength;

    // Material type names
    const materialTypes = {
        0x03: 'Metallic Holographic',
        0x04: 'Cotton',
        0x05: 'Rayon',
        0x06: 'Polyester',
        0x0A: 'Silk'
    };

    // Use first color as primary (typical case)
    const primaryColor = colors[0];

    return {
        thread: {
            rgb: `#${toHex(primaryColor.r)}${toHex(primaryColor.g)}${toHex(primaryColor.b)}`,
            catalog,
            description,
            brand,
            material: materialTypes[material] || `Unknown (0x${material.toString(16)})`,
            weight,
            colorCount,
            mixingMethod
        },
        nextOffset: offset
    };
}

/**
 * Parse Stitch Data 010 section
 */
function parseStitchData010(view, offset, designCenter, startPosX, startPosY) {
    // Tag: 0x00 0x01 0x00
    const tag = view.getUint8(offset) << 16 | view.getUint8(offset + 1) << 8 | view.getUint8(offset + 2);
    if (tag !== 0x000100) {
        throw new Error(`Expected 010 tag, got ${tag.toString(16)}`);
    }
    offset += 3;

    // Bytes to end of stitch data (32-bit big-endian)
    const bytesToEnd = view.getUint32(offset, false);
    const endOffset = offset + 4 + bytesToEnd;
    offset += 4;

    // Stitch start marker (3 bytes, usually 0x0A 0xF6 0x00)
    offset += 3;

    // Calculate absolute starting position
    let x = designCenter.x + startPosX;
    let y = designCenter.y + startPosY;

    const stitches = [];
    let longForm = false;

    // Parse stitches until we reach the end
    while (offset < endOffset) {
        const byte1 = view.getUint8(offset);

        // Check for control codes
        if (byte1 === 0x80) {
            const byte2 = view.getUint8(offset + 1);

            if (byte2 === 0x01) {
                // Enable long form
                longForm = true;
                offset += 2;
                continue;
            } else if (byte2 === 0x02) {
                // Disable long form
                longForm = false;
                offset += 2;
                continue;
            } else if (byte2 === 0x03) {
                // End marker
                offset += 2;
                break;
            }
        }

        let dx, dy, type;

        if (longForm) {
            // Long form: 4 bytes (2 for x, 2 for y, signed 16-bit big-endian)
            // Coordinates appear to already be in 0.1mm units
            dx = view.getInt16(offset, false);
            dy = view.getInt16(offset + 2, false);
            offset += 4;

            // If distance >= 255 (in tenths of mm), it's a trim/jump
            const distance = Math.sqrt(dx * dx + dy * dy);
            type = (distance >= 255) ? 'trim' : 'jump';
        } else {
            // Short form: 2 bytes (signed 8-bit)
            // Coordinates appear to already be in 0.1mm units
            dx = view.getInt8(offset);
            dy = view.getInt8(offset + 1);
            offset += 2;

            type = 'stitch';
        }

        x += dx;
        y += dy;

        stitches.push({ x, y, type });
    }

    return {
        stitches,
        nextOffset: offset
    };
}

/**
 * Calculate bounds from stitch coordinates
 */
function calculateBoundsFromStitches(stitches) {
    if (stitches.length === 0) {
        return { minX: 0, maxX: 0, minY: 0, maxY: 0, width: 0, height: 0 };
    }

    // Only calculate bounds from actual stitches, not trims/jumps/stops
    const actualStitches = stitches.filter(s => s.type === 'stitch');

    if (actualStitches.length === 0) {
        return { minX: 0, maxX: 0, minY: 0, maxY: 0, width: 0, height: 0 };
    }

    let minX = actualStitches[0].x;
    let maxX = actualStitches[0].x;
    let minY = actualStitches[0].y;
    let maxY = actualStitches[0].y;

    for (const stitch of actualStitches) {
        minX = Math.min(minX, stitch.x);
        maxX = Math.max(maxX, stitch.x);
        minY = Math.min(minY, stitch.y);
        maxY = Math.max(maxY, stitch.y);
    }

    return {
        minX,
        maxX,
        minY,
        maxY,
        width: maxX - minX,
        height: maxY - minY
    };
}

/**
 * Read ASCII string
 */
function readString(view, offset, length) {
    let str = '';
    for (let i = 0; i < length; i++) {
        str += String.fromCharCode(view.getUint8(offset + i));
    }
    return str;
}

/**
 * Read UTF-16BE string (big-endian)
 */
function readUTF16BE(view, offset, byteLength) {
    const chars = [];
    for (let i = 0; i < byteLength; i += 2) {
        const charCode = view.getUint16(offset + i, false); // false = big-endian
        chars.push(String.fromCharCode(charCode));
    }
    return chars.join('');
}

/**
 * Read UTF-8 string
 */
function readUTF8(view, offset, byteLength) {
    const bytes = new Uint8Array(view.buffer, offset, byteLength);
    const decoder = new TextDecoder('utf-8');
    return decoder.decode(bytes);
}

/**
 * Convert byte to 2-digit hex
 */
function toHex(byte) {
    return byte.toString(16).padStart(2, '0');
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
