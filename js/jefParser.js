/**
 * JEF (Janome Embroidery Format) Parser
 *
 * Parses binary JEF files from Janome embroidery machines.
 *
 * Format characteristics:
 * - Fixed-size header with variable color table
 * - 2-byte signed coordinate encoding (-127 to 127)
 * - Command system using 0x80 marker byte
 * - Built-in 79-color palette
 * - Multi-hoop validation data
 *
 * Coordinate System: Standard (origin top-left, Y increases downward)
 */

// JEF native color palette (79 colors)
const JEF_COLORS = [
    { index: 0, name: "Unknown", r: 0, g: 0, b: 0 },
    { index: 1, name: "Black", r: 0, g: 0, b: 0 },
    { index: 2, name: "White", r: 255, g: 255, b: 255 },
    { index: 3, name: "Sunflower", r: 255, g: 255, b: 23 },
    { index: 4, name: "Hazel", r: 250, g: 160, b: 96 },
    { index: 5, name: "Olive Green", r: 92, g: 118, b: 73 },
    { index: 6, name: "Green", r: 64, g: 192, b: 48 },
    { index: 7, name: "Sky", r: 101, g: 194, b: 200 },
    { index: 8, name: "Purple", r: 172, g: 128, b: 190 },
    { index: 9, name: "Pink", r: 245, g: 188, b: 203 },
    { index: 10, name: "Red", r: 255, g: 0, b: 0 },
    { index: 11, name: "Brown", r: 192, g: 128, b: 0 },
    { index: 12, name: "Blue", r: 0, g: 0, b: 240 },
    { index: 13, name: "Gold", r: 228, g: 195, b: 93 },
    { index: 14, name: "Dark Brown", r: 165, g: 42, b: 42 },
    { index: 15, name: "Pale Violet", r: 213, g: 176, b: 212 },
    { index: 16, name: "Pale Yellow", r: 252, g: 242, b: 148 },
    { index: 17, name: "Pale Pink", r: 240, g: 208, b: 192 },
    { index: 18, name: "Peach", r: 255, g: 192, b: 0 },
    { index: 19, name: "Beige", r: 201, g: 164, b: 128 },
    { index: 20, name: "Wine Red", r: 155, g: 61, b: 75 },
    { index: 21, name: "Pale Sky", r: 160, g: 184, b: 204 },
    { index: 22, name: "Yellow Green", r: 127, g: 194, b: 28 },
    { index: 23, name: "Silver Grey", r: 185, g: 185, b: 185 },
    { index: 24, name: "Grey", r: 160, g: 160, b: 160 },
    { index: 25, name: "Pale Aqua", r: 152, g: 214, b: 189 },
    { index: 26, name: "Baby Blue", r: 184, g: 240, b: 240 },
    { index: 27, name: "Powder Blue", r: 54, g: 139, b: 160 },
    { index: 28, name: "Bright Blue", r: 79, g: 131, b: 171 },
    { index: 29, name: "Slate Blue", r: 56, g: 106, b: 145 },
    { index: 30, name: "Navy Blue", r: 0, g: 32, b: 107 },
    { index: 31, name: "Salmon Pink", r: 229, g: 197, b: 202 },
    { index: 32, name: "Coral", r: 249, g: 103, b: 107 },
    { index: 33, name: "Burnt Orange", r: 227, g: 49, b: 31 },
    { index: 34, name: "Cinnamon", r: 226, g: 161, b: 136 },
    { index: 35, name: "Umber", r: 181, g: 148, b: 116 },
    { index: 36, name: "Blonde", r: 228, g: 207, b: 153 },
    { index: 37, name: "Sunflower", r: 225, g: 203, b: 0 },
    { index: 38, name: "Orchid Pink", r: 225, g: 173, b: 212 },
    { index: 39, name: "Peony Purple", r: 195, g: 0, b: 126 },
    { index: 40, name: "Burgundy", r: 128, g: 0, b: 75 },
    { index: 41, name: "Royal Purple", r: 160, g: 96, b: 176 },
    { index: 42, name: "Cardinal Red", r: 192, g: 64, b: 32 },
    { index: 43, name: "Opal Green", r: 202, g: 224, b: 192 },
    { index: 44, name: "Moss Green", r: 137, g: 152, b: 86 },
    { index: 45, name: "Meadow Green", r: 0, g: 170, b: 0 },
    { index: 46, name: "Dark Green", r: 33, g: 138, b: 33 },
    { index: 47, name: "Aquamarine", r: 93, g: 174, b: 148 },
    { index: 48, name: "Emerald Green", r: 76, g: 191, b: 143 },
    { index: 49, name: "Peacock Green", r: 0, g: 119, b: 114 },
    { index: 50, name: "Dark Grey", r: 112, g: 112, b: 112 },
    { index: 51, name: "Ivory White", r: 242, g: 255, b: 255 },
    { index: 52, name: "Hazel", r: 177, g: 88, b: 24 },
    { index: 53, name: "Toast", r: 203, g: 138, b: 7 },
    { index: 54, name: "Salmon", r: 247, g: 146, b: 123 },
    { index: 55, name: "Cocoa Brown", r: 152, g: 105, b: 45 },
    { index: 56, name: "Sienna", r: 162, g: 113, b: 72 },
    { index: 57, name: "Sepia", r: 123, g: 85, b: 74 },
    { index: 58, name: "Dark Sepia", r: 79, g: 57, b: 70 },
    { index: 59, name: "Violet Blue", r: 82, g: 58, b: 151 },
    { index: 60, name: "Blue Ink", r: 0, g: 0, b: 160 },
    { index: 61, name: "Solar Blue", r: 0, g: 150, b: 222 },
    { index: 62, name: "Green Dust", r: 178, g: 221, b: 83 },
    { index: 63, name: "Crimson", r: 250, g: 143, b: 187 },
    { index: 64, name: "Floral Pink", r: 222, g: 100, b: 158 },
    { index: 65, name: "Wine", r: 181, g: 80, b: 102 },
    { index: 66, name: "Olive Drab", r: 94, g: 87, b: 71 },
    { index: 67, name: "Meadow", r: 76, g: 136, b: 31 },
    { index: 68, name: "Canary Yellow", r: 228, g: 220, b: 121 },
    { index: 69, name: "Toast", r: 203, g: 138, b: 26 },
    { index: 70, name: "Beige", r: 198, g: 170, b: 66 },
    { index: 71, name: "Honey Dew", r: 236, g: 176, b: 44 },
    { index: 72, name: "Tangerine", r: 248, g: 128, b: 64 },
    { index: 73, name: "Ocean Blue", r: 255, g: 229, b: 5 },
    { index: 74, name: "Sepia", r: 250, g: 122, b: 122 },
    { index: 75, name: "Royal Purple", r: 107, g: 224, b: 0 },
    { index: 76, name: "Yellow Ocher", r: 56, g: 108, b: 174 },
    { index: 77, name: "Beige Grey", r: 208, g: 186, b: 176 },
    { index: 78, name: "Bamboo", r: 227, g: 190, b: 129 }
];

// Hoop dimensions (width x height in mm)
const JEF_HOOPS = {
    0: { width: 110, height: 110, name: "110x110mm" },
    1: { width: 50, height: 50, name: "50x50mm" },
    2: { width: 140, height: 200, name: "140x200mm" },
    3: { width: 126, height: 110, name: "126x110mm" },
    4: { width: 200, height: 200, name: "200x200mm" }
};

// Machine version mapping
const JEF_VERSIONS = {
    'm': 'MC12000',
    'n': 'MC11000',
    'o': 'MC10000 v3',
    'p': 'MC10000 v2.2',
    'q': 'MC9000',
    'r': 'MC350E',
    's': 'MC200E',
    't': 'MB4'
};

/**
 * Parse JEF format embroidery file
 * @param {ArrayBuffer} buffer - Binary file data
 * @returns {Object} Parsed embroidery data
 */
export function parseJEF(buffer) {
    const view = new DataView(buffer);
    let offset = 0;

    // Helper to read signed byte (2's complement)
    const readInt8 = (pos) => {
        const val = view.getUint8(pos);
        return val > 127 ? val - 256 : val;
    };

    // Read header
    const stitchOffset = view.getUint32(offset, true); offset += 4;
    const unknown1 = view.getUint32(offset, true); offset += 4;

    // Date string (14 chars)
    let date = '';
    for (let i = 0; i < 14; i++) {
        const ch = view.getUint8(offset + i);
        date += String.fromCharCode(ch);
    }
    offset += 14;

    // Version letter
    const versionByte = view.getUint8(offset);
    const versionChar = versionByte === 0 ? null : String.fromCharCode(versionByte);
    offset += 1;

    // Unknown byte
    const unknown2 = view.getUint8(offset); offset += 1;

    // Counts
    const colorCount = view.getUint32(offset, true); offset += 4;
    const pointCount = view.getUint32(offset, true); offset += 4;
    const hoopId = view.getUint32(offset, true); offset += 4;

    // Design extents from center (L, T, R, B)
    const extents = {
        left: view.getInt32(offset, true), offset: offset += 4,
        top: view.getInt32(offset, true), offset: offset += 4,
        right: view.getInt32(offset, true), offset: offset += 4,
        bottom: view.getInt32(offset, true)
    };
    offset += 4;

    // Hoop fit information (4 hoops x 4 values each)
    const hoopFits = [];
    for (let i = 0; i < 4; i++) {
        const fit = {
            left: view.getInt32(offset, true), offset: offset += 4,
            top: view.getInt32(offset, true), offset: offset += 4,
            right: view.getInt32(offset, true), offset: offset += 4,
            bottom: view.getInt32(offset, true)
        };
        offset += 4;
        // -1 values indicate design doesn't fit
        hoopFits.push(fit.left === -1 ? null : fit);
    }

    // Color indices
    const colorIndices = [];
    for (let i = 0; i < colorCount; i++) {
        colorIndices.push(view.getUint32(offset, true));
        offset += 4;
    }

    // Magic 0x0D bytes (verification)
    const magicBytes = [];
    for (let i = 0; i < colorCount; i++) {
        magicBytes.push(view.getUint32(offset, true));
        offset += 4;
    }

    // Validate we're at stitch offset
    if (offset !== stitchOffset) {
        console.warn(`Header parse mismatch: expected offset ${stitchOffset}, got ${offset}`);
    }

    // Map colors to palette
    const colors = colorIndices.map(idx => {
        const color = JEF_COLORS.find(c => c.index === idx);
        if (!color) {
            console.warn(`Unknown JEF color index: ${idx}`);
            return { ...JEF_COLORS[0], index: idx };
        }
        return { ...color };
    });

    // Parse stitches
    const stitches = [];
    const colorChanges = []; // Track indices where color changes occur
    let x = 0, y = 0;
    let currentColor = 0;
    let stitchCount = 0;
    let rawJumpCount = 0; // raw 0x02 command count, used for totalRecords
    let trimCount = 0;
    let consecutiveJumps = 0; // Track consecutive jump/trim commands for consolidation
    let jumpStartPosition = { x: 0, y: 0 }; // Position where jump sequence starts
    let afterColorChange = false; // Rule 2: suppress trim immediately after stop
    offset = stitchOffset;

    while (offset < buffer.byteLength) {
        const b0 = readInt8(offset);

        // Check for command
        if (b0 === -128) { // 0x80
            const b1 = readInt8(offset + 1);

            // END command (2 bytes only)
            if (b1 === 0x10) {
                // Check for trailing jump sequence
                if (consecutiveJumps >= 1 && stitchCount > 0) {
                    stitches.push({
                        x: jumpStartPosition.x,
                        y: jumpStartPosition.y,
                        type: 'trim',
                        dx: 0,
                        dy: 0
                    });
                    trimCount++;
                }

                break;
            }

            // All other commands are 4 bytes
            if (offset + 3 >= buffer.byteLength) break;

            const dx = readInt8(offset + 2);
            const dy = readInt8(offset + 3);

            if (b1 === 0x01) {
                // COLOR_CHANGE -> 'stop' to match EXP baseline
                // Check for pending jump sequence before color change
                if (consecutiveJumps >= 1 && stitchCount > 0) {
                    // Insert trim marker at start of sequence
                    stitches.push({
                        x: jumpStartPosition.x,
                        y: jumpStartPosition.y,
                        type: 'trim',
                        dx: 0,
                        dy: 0
                    });
                    trimCount++;
                }
                consecutiveJumps = 0;

                stitches.push({
                    x, y,
                    type: 'stop',
                    dx: 0,
                    dy: 0
                });
                colorChanges.push(stitches.length - 1);
                currentColor++;
                afterColorChange = true;
                offset += 4;
            } else if (b1 === 0x02) {
                // JUMP or TRIM command
                // If this is the first in a sequence, save starting position
                if (consecutiveJumps === 0) {
                    jumpStartPosition = { x, y };
                }

                const dx = readInt8(offset + 2);
                const dy = readInt8(offset + 3);

                x += dx;
                y += dy;

                // Track but don't insert - we'll consolidate later
                consecutiveJumps++;

                // Count raw jump commands for totalRecords (not emitted individually)
                rawJumpCount++;

                offset += 4;
            } else {
                // Unknown command
                console.warn(`Unknown JEF command: 0x80 0x${b1.toString(16)}`);
                offset += 4;
            }
        } else {
            // Regular stitch (2 bytes)
            if (offset + 1 >= buffer.byteLength) break;

            const dx = b0;
            const dy = readInt8(offset + 1);

            // Check for pending jump sequence before this stitch
            // Exclude initial positioning (stitchCount === 0) and post-stop repositioning (afterColorChange)
            if (consecutiveJumps >= 1 && stitchCount > 0 && !afterColorChange) {
                // Insert single trim marker for entire sequence
                stitches.push({
                    x: jumpStartPosition.x,
                    y: jumpStartPosition.y,
                    type: 'trim',
                    dx: 0,
                    dy: 0
                });
                trimCount++;
            }
            consecutiveJumps = 0;
            afterColorChange = false;

            x += dx;
            y += dy;

            stitches.push({
                x, y,
                type: 'stitch',
                dx, dy
            });
            stitchCount++;

            offset += 2;
        }
    }

    // Calculate bounds
    let minX = Infinity, maxX = -Infinity;
    let minY = Infinity, maxY = -Infinity;

    for (const st of stitches) {
        if (st.type === 'stitch') {
            minX = Math.min(minX, st.x);
            maxX = Math.max(maxX, st.x);
            minY = Math.min(minY, st.y);
            maxY = Math.max(maxY, st.y);
        }
    }

    const bounds = {
        minX,
        maxX,
        minY,
        maxY,
        width: maxX - minX,
        height: maxY - minY
    };

    // Convert colors array to threads format
    const threads = colors.map((color, index) => ({
        index,
        code: colorIndices[index].toString(),
        brand: 'Janome',
        description: color.name,
        rgb: `#${color.r.toString(16).padStart(2, '0')}${color.g.toString(16).padStart(2, '0')}${color.b.toString(16).padStart(2, '0')}`
    }));

    return {
        stitches,
        colorChanges,
        stats: {
            totalCommands: stitches.length,
            stitchCount,  // Actual needle penetrations
            totalRecords: stitchCount + rawJumpCount + colorChanges.length + 1,  // stitches + raw jumps + stops + END
            jumpCount: stitches.filter(s => s.type === 'jump').length,  // 0: JEF jumps are consolidated into trims
            trimCount,
            colorCount,
            width: bounds.width * 0.1,  // Convert to mm
            height: bounds.height * 0.1, // Convert to mm
            widthInches: (bounds.width * 0.1 / 25.4).toFixed(2),
            heightInches: (bounds.height * 0.1 / 25.4).toFixed(2),
        },
        bounds,
        threads,
        metadata: {
            format: 'JEF',
            version: versionChar,
            machine: versionChar ? JEF_VERSIONS[versionChar] : 'Unknown',
            date: formatJEFDate(date),
            hoopId,
            hoop: JEF_HOOPS[hoopId] || { width: 0, height: 0, name: 'Unknown' },
            extents,
            hoopFits: [
                { hoop: '110x110mm', fits: hoopFits[0] !== null },
                { hoop: '50x50mm', fits: hoopFits[1] !== null },
                { hoop: '140x200mm', fits: hoopFits[2] !== null },
                { hoop: 'Custom', fits: hoopFits[3] !== null }
            ]
        }
    };
}

/**
 * Format JEF date string (YYYYMMDDHHmmss)
 */
function formatJEFDate(dateStr) {
    if (!dateStr || dateStr.length < 14) return dateStr;

    try {
        const year = dateStr.substr(0, 4);
        const month = dateStr.substr(4, 2);
        const day = dateStr.substr(6, 2);
        const hour = dateStr.substr(8, 2);
        const min = dateStr.substr(10, 2);
        const sec = dateStr.substr(12, 2);

        return `${year}-${month}-${day} ${hour}:${min}:${sec}`;
    } catch (e) {
        return dateStr;
    }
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

/**
 * Get JEF color by index
 */
export function getJEFColor(index) {
    return JEF_COLORS.find(c => c.index === index) || JEF_COLORS[0];
}

/**
 * Validate if data is likely JEF format
 */
export function isJEF(buffer) {
    if (buffer.byteLength < 140) return false;

    const view = new DataView(buffer);

    // Read header values
    const stitchOffset = view.getUint32(0, true);
    const colorCount = view.getUint32(24, true);

    // Validate stitch offset formula: 0x74 + 8 * colorCount
    const expectedOffset = 0x74 + (8 * colorCount);

    if (stitchOffset !== expectedOffset) return false;
    if (colorCount > 100) return false; // Sanity check

    // Check for reasonable hoop ID
    const hoopId = view.getUint32(32, true);
    if (hoopId > 10) return false;

    return true;
}
