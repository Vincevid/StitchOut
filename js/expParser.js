// EXP binary format control bytes (first byte = CTRL, second byte = command)
const CTRL = 0x80; // Control byte prefix — signals a non-stitch command follows
const STOP = 0x01; // Color change / stop command
const JUMP = 0x02; // Jump (needle up move) — next 2 bytes are signed dx, dy
const TRIM = 0x04; // Trim thread — next 2 bytes are signed dx, dy

function toSigned(byte) {
  return byte > 127 ? byte - 256 : byte;
}

function parseEXP(buffer) {
  const data = new Uint8Array(buffer);
  const stitches = [];
  const colorChanges = [];
  
  let x = 0, y = 0, i = 0;
  let stitchCount = 0, jumpCount = 0, trimCount = 0, colorCount = 1;

  while (i < data.length - 1) {
    const b1 = data[i];
    const b2 = data[i + 1];

    if (b1 === CTRL) {
      if (b2 === STOP) {
        stitches.push({ x, y, type: 'stop' });
        colorChanges.push(stitches.length - 1);
        colorCount++;
        i += 2;
        continue;
      } else if (b2 === JUMP && i + 3 < data.length) {
        const dx = toSigned(data[i + 2]);
        const dy = toSigned(data[i + 3]);
        x += dx; y += dy;
        stitches.push({ x, y, type: 'jump', dx, dy });
        jumpCount++;
        i += 4;
        continue;
      } else if (b2 === TRIM && i + 3 < data.length) {
        const dx = toSigned(data[i + 2]);
        const dy = toSigned(data[i + 3]);
        x += dx; y += dy;
        stitches.push({ x, y, type: 'trim', dx, dy });
        trimCount++;
        i += 4;
        continue;
      } else if (b2 === CTRL) {
        // 80 80 - Check if this is truly end of file or an extended sequence
        // Pattern: 00 00 80 80 XX 00 80 04 ... appears to be a section marker, not EOF
        // True EOF is usually 80 80 at the very end or followed by nothing meaningful
        if (i + 2 < data.length) {
          const b3 = data[i + 2];
          // If followed by a small number and then 00, it's likely a section marker
          // Skip the 80 80 XX 00 sequence (4 bytes)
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
          break;
        }
        // Otherwise skip and continue
        i += 2;
        continue;
      }
    }

    const dx = toSigned(b1);
    const dy = toSigned(b2);
    x += dx; y += dy;
    stitches.push({ x, y, type: 'stitch', dx, dy });
    stitchCount++;
    i += 2;
  }

  const bounds = calculateBounds(stitches);

  return {
    stitches,
    colorChanges,
    stats: {
      totalCommands: stitches.length,
      stitchCount,
      jumpCount,
      trimCount,
      colorCount,
      width: bounds.width * 0.1,
      height: bounds.height * 0.1,
      widthInches: (bounds.width * 0.1 / 25.4).toFixed(2),
      heightInches: (bounds.height * 0.1 / 25.4).toFixed(2),
    },
    bounds,
  };
}

function calculateBounds(stitches) {
  if (!stitches.length) return { minX: 0, maxX: 0, minY: 0, maxY: 0, width: 0, height: 0 };
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const s of stitches) {
    minX = Math.min(minX, s.x);
    maxX = Math.max(maxX, s.x);
    minY = Math.min(minY, s.y);
    maxY = Math.max(maxY, s.y);
  }
  return { minX, maxX, minY, maxY, width: maxX - minX, height: maxY - minY };
}

function getColorGroups(parsed) {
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

// ============================================

export { parseEXP, getColorGroups, calculateBounds };
