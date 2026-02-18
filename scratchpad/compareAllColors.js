import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Simplified parsers - same as before
function parsePES(buffer) {
  const data = new Uint8Array(buffer);
  const view = new DataView(buffer);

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

async function main() {
  const pesPath = path.resolve(__dirname, '../Reference/12507-14.pes');
  const expPath = path.resolve(__dirname, '../Reference/12507-14.exp');

  const pesBuffer = fs.readFileSync(pesPath);
  const expBuffer = fs.readFileSync(expPath);

  const pesParsed = parsePES(pesBuffer.buffer);
  const expParsed = parseEXP(expBuffer.buffer);

  const pesColorGroups = getColorGroups(pesParsed);
  const expColorGroups = getColorGroups(expParsed);

  console.log('='.repeat(80));
  console.log('COMPARING ALL COLORS BETWEEN PES AND EXP');
  console.log('='.repeat(80));

  for (let colorIdx = 0; colorIdx < Math.max(pesColorGroups.length, expColorGroups.length); colorIdx++) {
    console.log(`\n${'='.repeat(80)}`);
    console.log(`COLOR ${colorIdx + 1}`);
    console.log('='.repeat(80));

    if (colorIdx >= pesColorGroups.length) {
      console.log('⚠ PES: Color not present');
      continue;
    }
    if (colorIdx >= expColorGroups.length) {
      console.log('⚠ EXP: Color not present');
      continue;
    }

    const pesColor = pesColorGroups[colorIdx];
    const expColor = expColorGroups[colorIdx];

    // Type breakdown
    const pesTypes = {};
    pesColor.forEach(s => { pesTypes[s.type] = (pesTypes[s.type] || 0) + 1; });

    const expTypes = {};
    expColor.forEach(s => { expTypes[s.type] = (expTypes[s.type] || 0) + 1; });

    console.log(`\nPES Type breakdown: ${JSON.stringify(pesTypes)}`);
    console.log(`EXP Type breakdown: ${JSON.stringify(expTypes)}`);

    // Stitch-only analysis
    const pesStitches = pesColor.filter(s => s.type === 'stitch');
    const expStitches = expColor.filter(s => s.type === 'stitch');

    console.log(`\nPES: ${pesStitches.length} stitches`);
    console.log(`EXP: ${expStitches.length} stitches`);

    if (pesStitches.length === 0 || expStitches.length === 0) continue;

    const pesBounds = calculateBounds(pesStitches);
    const expBounds = calculateBounds(expStitches);

    console.log(`\nPES Bounds: (${pesBounds.minX}, ${pesBounds.minY}) to (${pesBounds.maxX}, ${pesBounds.maxY}) - ${pesBounds.width} x ${pesBounds.height}`);
    console.log(`EXP Bounds: (${expBounds.minX}, ${expBounds.minY}) to (${expBounds.maxX}, ${expBounds.maxY}) - ${expBounds.width} x ${expBounds.height}`);

    // Check if dimensions are swapped
    const pesArea = pesBounds.width * pesBounds.height;
    const expArea = expBounds.width * expBounds.height;
    const widthsMatch = Math.abs(pesBounds.width - expBounds.width) < 10;
    const heightsMatch = Math.abs(pesBounds.height - expBounds.height) < 10;
    const dimensionsSwapped = Math.abs(pesBounds.width - expBounds.height) < 10 &&
                               Math.abs(pesBounds.height - expBounds.width) < 10;

    if (widthsMatch && heightsMatch) {
      console.log('✅ Dimensions match (same orientation)');
    } else if (dimensionsSwapped) {
      console.log('⚠ Dimensions are swapped (rotated 90 degrees)');
    } else {
      console.log(`❌ Dimensions differ significantly`);
      console.log(`   Width diff: ${pesBounds.width - expBounds.width}`);
      console.log(`   Height diff: ${pesBounds.height - expBounds.height}`);
    }

    // Compare first 10 stitches
    console.log(`\n--- First 10 stitches ---`);
    const compareLen = Math.min(10, pesStitches.length, expStitches.length);
    for (let i = 0; i < compareLen; i++) {
      const pes = pesStitches[i];
      const exp = expStitches[i];
      console.log(`[${i}] PES: (${pes.x}, ${pes.y}) dx=${pes.dx}, dy=${pes.dy}  |  EXP: (${exp.x}, ${exp.y}) dx=${exp.dx}, dy=${exp.dy}`);
    }
  }

  console.log('\n' + '='.repeat(80));
  console.log('SUMMARY');
  console.log('='.repeat(80));
  console.log(`\nTotal colors: PES=${pesColorGroups.length}, EXP=${expColorGroups.length}`);
  console.log(`\nConclusion:`);
  console.log(`If all colors show dimension swaps, the entire design is rotated.`);
  console.log(`If only color 3 is different, there may be a color-specific issue.`);
}

main().catch(console.error);
