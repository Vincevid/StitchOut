import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// ========== PES Parser ==========
function parsePES(buffer) {
  const data = new Uint8Array(buffer);
  const view = new DataView(buffer);

  if (data[0] !== 0x23 || data[1] !== 0x50 || data[2] !== 0x45 || data[3] !== 0x53) {
    throw new Error('Not a valid PES file');
  }

  const pecOffset = view.getUint32(8, true);
  const numColors = data[pecOffset + 48] + 1;
  const stitchDataStart = pecOffset + 49 + numColors + 460;

  const stitches = [];
  const colorChanges = [];
  let x = 0, y = 0, i = stitchDataStart;

  while (i < data.length) {
    const b1 = data[i];
    if (b1 === 0xFF) break;

    if (b1 === 0xFE && i + 1 < data.length && data[i + 1] === 0xB0) {
      stitches.push({ x, y, type: 'stop' });
      colorChanges.push(stitches.length - 1);
      i += 3;
      continue;
    }

    let dx, isJump = false, isTrim = false;

    if (b1 & 0x80) {
      const b2 = data[i + 1];
      if (b1 & 0x20) isTrim = true;
      if (b1 & 0x10) isJump = true;
      dx = ((b1 & 0x0F) << 8) | b2;
      if (dx & 0x800) dx -= 0x1000;
      i += 2;
    } else {
      dx = b1;
      if (dx >= 0x40) dx -= 0x80;
      i += 1;
    }

    if (i >= data.length) break;

    if (data[i] === 0xFE && i + 1 < data.length && data[i + 1] === 0xB0) {
      stitches.push({ x, y, type: 'stop' });
      colorChanges.push(stitches.length - 1);
      i += 3;
      continue;
    }

    const d1 = data[i];
    let dy;

    if (d1 & 0x80) {
      const d2 = data[i + 1];
      if (d1 & 0x20) isTrim = true;
      if (d1 & 0x10) isJump = true;
      dy = ((d1 & 0x0F) << 8) | d2;
      if (dy & 0x800) dy -= 0x1000;
      i += 2;
    } else {
      dy = d1;
      if (dy >= 0x40) dy -= 0x80;
      i += 1;
    }

    x += dx;
    y += dy;

    stitches.push({
      x, y,
      type: isTrim ? 'trim' : isJump ? 'jump' : 'stitch',
      dx, dy
    });
  }

  return { stitches, colorChanges };
}

// ========== EXP Parser ==========
function parseEXP(buffer) {
  const data = new Uint8Array(buffer);
  const stitches = [];
  const colorChanges = [];
  let x = 0, y = 0, i = 0;

  const toSigned = (byte) => byte > 127 ? byte - 256 : byte;

  while (i < data.length - 1) {
    const b1 = data[i];
    const b2 = data[i + 1];

    if (b1 === 0x80) {
      if (b2 === 0x01) {
        stitches.push({ x, y, type: 'stop' });
        colorChanges.push(stitches.length - 1);
        i += 2;
        continue;
      } else if (b2 === 0x02 && i + 3 < data.length) {
        const dx = toSigned(data[i + 2]);
        const dy = toSigned(data[i + 3]);
        x += dx; y += dy;
        stitches.push({ x, y, type: 'jump', dx, dy });
        i += 4;
        continue;
      } else if (b2 === 0x04 && i + 3 < data.length) {
        const dx = toSigned(data[i + 2]);
        const dy = toSigned(data[i + 3]);
        x += dx; y += dy;
        stitches.push({ x, y, type: 'trim', dx, dy });
        i += 4;
        continue;
      } else if (b2 === 0x80) {
        if (i >= data.length - 4) break;
        i += 2;
        continue;
      }
    }

    const dx = toSigned(b1);
    const dy = toSigned(b2);
    x += dx; y += dy;
    stitches.push({ x, y, type: 'stitch', dx, dy });
    i += 2;
  }

  return { stitches, colorChanges };
}

// ========== Helper Functions ==========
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

// ========== Main ==========
async function main() {
  const pesPath = path.resolve(__dirname, '../Reference/12507-14.pes');
  const expPath = path.resolve(__dirname, '../Reference/12507-14.exp');

  const pesBuffer = fs.readFileSync(pesPath);
  const expBuffer = fs.readFileSync(expPath);

  const pesParsed = parsePES(pesBuffer.buffer);
  const expParsed = parseEXP(expBuffer.buffer);

  const pesColorGroups = getColorGroups(pesParsed);
  const expColorGroups = getColorGroups(expParsed);

  const pesColor3 = pesColorGroups[2].filter(s => s.type === 'stitch');
  const expColor3 = expColorGroups[2].filter(s => s.type === 'stitch');

  console.log('='.repeat(80));
  console.log('POSITION-BASED TRANSFORMATION ANALYSIS');
  console.log('='.repeat(80));
  console.log(`\nPES Color 3: ${pesColor3.length} stitches`);
  console.log(`EXP Color 3: ${expColor3.length} stitches`);

  // Try to find transformation by testing various patterns on absolute positions
  console.log('\n--- Testing Transformations on Absolute Positions ---');

  const patterns = [
    { name: 'No transform', fn: (e) => ({ x: e.x, y: e.y }) },
    { name: 'Negate X', fn: (e) => ({ x: -e.x, y: e.y }) },
    { name: 'Negate Y', fn: (e) => ({ x: e.x, y: -e.y }) },
    { name: 'Negate both', fn: (e) => ({ x: -e.x, y: -e.y }) },
    { name: 'Swap X/Y', fn: (e) => ({ x: e.y, y: e.x }) },
    { name: 'Swap with X negated', fn: (e) => ({ x: -e.y, y: e.x }) },
    { name: 'Swap with Y negated', fn: (e) => ({ x: e.y, y: -e.x }) },
    { name: 'Swap with both negated', fn: (e) => ({ x: -e.y, y: -e.x }) },
  ];

  // Try each pattern with different offsets to account for the initial stitch difference
  for (let offset = 0; offset <= 5; offset++) {
    console.log(`\n--- With EXP offset = ${offset} ---`);
    const expOffset = expColor3.slice(offset);
    const compareLen = Math.min(pesColor3.length, expOffset.length, 20);

    for (const pattern of patterns) {
      let exactMatches = 0;
      let closeMatches = 0; // within 5 units

      for (let i = 0; i < compareLen; i++) {
        const pes = pesColor3[i];
        const expTransformed = pattern.fn(expOffset[i]);

        if (pes.x === expTransformed.x && pes.y === expTransformed.y) {
          exactMatches++;
        } else if (Math.abs(pes.x - expTransformed.x) <= 5 && Math.abs(pes.y - expTransformed.y) <= 5) {
          closeMatches++;
        }
      }

      if (exactMatches > 0 || closeMatches > compareLen * 0.5) {
        console.log(`  ${pattern.name}: exact=${exactMatches}/${compareLen}, close=${closeMatches}/${compareLen}`);

        if (exactMatches >= compareLen * 0.8) {
          console.log(`  ✅ STRONG MATCH for "${pattern.name}" with offset ${offset}`);
          console.log(`\n  First 10 comparisons:`);
          for (let i = 0; i < Math.min(10, compareLen); i++) {
            const pes = pesColor3[i];
            const exp = expOffset[i];
            const transformed = pattern.fn(exp);
            const match = pes.x === transformed.x && pes.y === transformed.y;
            console.log(`    [${i}] PES(${pes.x}, ${pes.y}) vs EXP(${exp.x}, ${exp.y}) → (${transformed.x}, ${transformed.y}) ${match ? '✅' : '❌'}`);
          }
        }
      }
    }
  }

  // Check if the issue might be that the entire design is rotated/flipped
  console.log('\n' + '='.repeat(80));
  console.log('CHECKING FOR SYSTEMATIC DIFFERENCES');
  console.log('='.repeat(80));

  // Sample 50 stitches evenly distributed through the design
  const sampleSize = Math.min(50, pesColor3.length, expColor3.length);
  const step = Math.floor(Math.min(pesColor3.length, expColor3.length) / sampleSize);

  console.log(`\nSampling ${sampleSize} stitches (every ${step} stitches):`);
  for (let i = 0; i < sampleSize; i++) {
    const idx = i * step;
    if (idx < pesColor3.length && idx < expColor3.length) {
      const pes = pesColor3[idx];
      const exp = expColor3[idx];
      console.log(`[${idx}] PES: (${pes.x}, ${pes.y})  |  EXP: (${exp.x}, ${exp.y})  |  Diff: (${pes.x - exp.x}, ${pes.y - exp.y})`);
    }
  }
}

main().catch(console.error);
