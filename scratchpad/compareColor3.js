import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// ========== PES Parser ==========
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

function parsePES(buffer) {
  const data = new Uint8Array(buffer);
  const view = new DataView(buffer);

  // Validate PES signature (#PES)
  if (data[0] !== 0x23 || data[1] !== 0x50 || data[2] !== 0x45 || data[3] !== 0x53) {
    throw new Error('Not a valid PES file (missing #PES signature)');
  }

  // Read PEC offset from bytes 8-11 (uint32 little-endian)
  const pecOffset = view.getUint32(8, true);
  if (pecOffset + 48 >= data.length) {
    throw new Error('Invalid PES file: PEC offset out of range');
  }

  // Read color count from pecOffset + 48 (value + 1)
  const numColors = data[pecOffset + 48] + 1;

  // Stitch data starts after: 49-byte header (48 + colorCount byte) + color indices + 2 padding + 228-byte thumbnail + 2 padding + 228-byte thumbnail = 460 bytes
  const stitchDataStart = pecOffset + 49 + numColors + 460;
  if (stitchDataStart >= data.length) {
    throw new Error('Invalid PES file: stitch data offset out of range');
  }

  const stitches = [];
  const colorChanges = [];

  let x = 0, y = 0;
  let stitchCount = 0, jumpCount = 0, trimCount = 0, colorCount = 1;
  let i = stitchDataStart;

  while (i < data.length) {
    const b1 = data[i];

    // End marker
    if (b1 === 0xFF) break;

    // Color change: 0xFE 0xB0 nn (3 bytes total, nn alternates 0x02/0x01)
    if (b1 === 0xFE && i + 1 < data.length && data[i + 1] === 0xB0) {
      stitches.push({ x, y, type: 'stop' });
      colorChanges.push(stitches.length - 1);
      colorCount++;
      i += 3;
      continue;
    }

    // Decode dx
    let dx, dyByte;
    let isJump = false, isTrim = false;

    if (b1 & 0x80) {
      // Long form: 2 bytes for this coordinate
      if (i + 1 >= data.length) break;
      const b2 = data[i + 1];
      if (b1 & 0x20) isTrim = true;
      if (b1 & 0x10) isJump = true;
      dx = ((b1 & 0x0F) << 8) | b2;
      if (dx & 0x800) dx -= 0x1000; // sign-extend 12-bit
      i += 2;
    } else {
      // Short form: 1 byte, 7-bit signed
      dx = b1;
      if (dx >= 0x40) dx -= 0x80;
      i += 1;
    }

    if (i >= data.length) break;

    // Color change can also appear in the dy position after a short-form dx
    if (data[i] === 0xFE && i + 1 < data.length && data[i + 1] === 0xB0) {
      stitches.push({ x, y, type: 'stop' });
      colorChanges.push(stitches.length - 1);
      colorCount++;
      i += 3;
      continue;
    }

    // Decode dy
    const d1 = data[i];

    let dy;
    if (d1 & 0x80) {
      // Long form
      if (i + 1 >= data.length) break;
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

    if (isTrim) {
      stitches.push({ x, y, type: 'trim', dx, dy });
      trimCount++;
    } else if (isJump) {
      stitches.push({ x, y, type: 'jump', dx, dy });
      jumpCount++;
    } else {
      stitches.push({ x, y, type: 'stitch', dx, dy });
      stitchCount++;
    }
  }

  return { stitches, colorChanges };
}

// ========== EXP Parser ==========
const CTRL = 0x80;
const STOP = 0x01;
const JUMP = 0x02;
const TRIM = 0x04;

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
        if (i + 2 < data.length) {
          const b3 = data[i + 2];
          if (i + 3 < data.length && data[i + 3] === 0x00) {
            i += 4;
            continue;
          }
          if (b3 === 0x80) {
            i += 2;
            continue;
          }
        }
        if (i >= data.length - 4) {
          break;
        }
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

function analyzeStitches(stitches, label) {
  const actualStitches = stitches.filter(s => s.type === 'stitch');

  if (actualStitches.length === 0) {
    console.log(`\n${label}: No stitches found`);
    return;
  }

  const bounds = calculateBounds(actualStitches);
  const startPos = actualStitches[0];
  const endPos = actualStitches[actualStitches.length - 1];

  console.log(`\n${label}:`);
  console.log(`  Total stitches: ${actualStitches.length}`);
  console.log(`  Starting position: (${startPos.x}, ${startPos.y})`);
  console.log(`  Ending position: (${endPos.x}, ${endPos.y})`);
  console.log(`  Bounds: minX=${bounds.minX}, maxX=${bounds.maxX}, minY=${bounds.minY}, maxY=${bounds.maxY}`);
  console.log(`  Width: ${bounds.width}, Height: ${bounds.height}`);

  console.log(`\n  First 20 stitches (dx, dy):`);
  const first20 = actualStitches.slice(0, 20);
  first20.forEach((s, idx) => {
    console.log(`    [${idx}] (${s.x}, ${s.y}) dx=${s.dx}, dy=${s.dy}`);
  });

  console.log(`\n  Last 20 stitches (dx, dy):`);
  const last20 = actualStitches.slice(-20);
  last20.forEach((s, idx) => {
    console.log(`    [${actualStitches.length - 20 + idx}] (${s.x}, ${s.y}) dx=${s.dx}, dy=${s.dy}`);
  });

  return { actualStitches, bounds, startPos, endPos };
}

function compareStitchArrays(arr1, arr2, label) {
  console.log(`\n${label}:`);

  if (arr1.length !== arr2.length) {
    console.log(`  ⚠ Different lengths: PES=${arr1.length}, EXP=${arr2.length}`);
    return;
  }

  let dxSignFlips = 0;
  let dySignFlips = 0;
  let dxDiffs = 0;
  let dyDiffs = 0;
  let xySwaps = 0;

  for (let i = 0; i < Math.min(arr1.length, arr2.length); i++) {
    const s1 = arr1[i];
    const s2 = arr2[i];

    // Check for sign flips
    if (s1.dx === -s2.dx && s1.dx !== 0) dxSignFlips++;
    if (s1.dy === -s2.dy && s1.dy !== 0) dySignFlips++;

    // Check for differences
    if (s1.dx !== s2.dx) dxDiffs++;
    if (s1.dy !== s2.dy) dyDiffs++;

    // Check for coordinate swaps (x and y swapped)
    if (s1.dx === s2.dy && s1.dy === s2.dx) xySwaps++;
  }

  console.log(`  dx sign flips: ${dxSignFlips} / ${arr1.length} (${(dxSignFlips/arr1.length*100).toFixed(1)}%)`);
  console.log(`  dy sign flips: ${dySignFlips} / ${arr1.length} (${(dySignFlips/arr1.length*100).toFixed(1)}%)`);
  console.log(`  dx differences: ${dxDiffs} / ${arr1.length} (${(dxDiffs/arr1.length*100).toFixed(1)}%)`);
  console.log(`  dy differences: ${dyDiffs} / ${arr1.length} (${(dyDiffs/arr1.length*100).toFixed(1)}%)`);
  console.log(`  x/y coordinate swaps: ${xySwaps} / ${arr1.length} (${(xySwaps/arr1.length*100).toFixed(1)}%)`);

  // Show first few differences
  if (dxDiffs > 0 || dyDiffs > 0) {
    console.log(`\n  First 5 differences:`);
    let diffCount = 0;
    for (let i = 0; i < Math.min(arr1.length, arr2.length) && diffCount < 5; i++) {
      const s1 = arr1[i];
      const s2 = arr2[i];
      if (s1.dx !== s2.dx || s1.dy !== s2.dy) {
        console.log(`    [${i}] PES: dx=${s1.dx}, dy=${s1.dy} | EXP: dx=${s2.dx}, dy=${s2.dy}`);
        diffCount++;
      }
    }
  }
}

// ========== Main ==========
async function main() {
  const pesPath = path.resolve(__dirname, '../Reference/12507-14.pes');
  const expPath = path.resolve(__dirname, '../Reference/12507-14.exp');

  console.log('='.repeat(80));
  console.log('COMPARING COLOR 3 BETWEEN PES AND EXP FILES');
  console.log('='.repeat(80));
  console.log(`\nPES File: ${pesPath}`);
  console.log(`EXP File: ${expPath}`);

  // Load files
  const pesBuffer = fs.readFileSync(pesPath);
  const expBuffer = fs.readFileSync(expPath);

  // Parse files
  console.log('\n--- Parsing files ---');
  const pesParsed = parsePES(pesBuffer.buffer);
  const expParsed = parseEXP(expBuffer.buffer);

  console.log(`PES: ${pesParsed.stitches.length} total commands, ${pesParsed.colorChanges.length} color changes`);
  console.log(`EXP: ${expParsed.stitches.length} total commands, ${expParsed.colorChanges.length} color changes`);

  // Get color groups
  const pesColorGroups = getColorGroups(pesParsed);
  const expColorGroups = getColorGroups(expParsed);

  console.log(`\nPES: ${pesColorGroups.length} color groups`);
  console.log(`EXP: ${expColorGroups.length} color groups`);

  // Check if color 3 exists (index 2)
  if (pesColorGroups.length < 3) {
    console.error('\n❌ PES file does not have color 3 (only has ' + pesColorGroups.length + ' colors)');
    return;
  }
  if (expColorGroups.length < 3) {
    console.error('\n❌ EXP file does not have color 3 (only has ' + expColorGroups.length + ' colors)');
    return;
  }

  const pesColor3 = pesColorGroups[2];
  const expColor3 = expColorGroups[2];

  console.log('\n' + '='.repeat(80));
  console.log('COLOR 3 ANALYSIS');
  console.log('='.repeat(80));

  // Debug: show all stitch types in color 3
  console.log('\n--- PES Color 3 stitch type breakdown ---');
  const pesTypes = {};
  pesColor3.forEach(s => {
    pesTypes[s.type] = (pesTypes[s.type] || 0) + 1;
  });
  console.log(pesTypes);

  console.log('\n--- EXP Color 3 stitch type breakdown ---');
  const expTypes = {};
  expColor3.forEach(s => {
    expTypes[s.type] = (expTypes[s.type] || 0) + 1;
  });
  console.log(expTypes);

  // Show first 30 commands including all types
  console.log('\n--- PES Color 3 first 30 commands (all types) ---');
  pesColor3.slice(0, 30).forEach((s, i) => {
    console.log(`[${i}] ${s.type.padEnd(6)} (${s.x}, ${s.y}) dx=${s.dx ?? 'N/A'}, dy=${s.dy ?? 'N/A'}`);
  });

  console.log('\n--- EXP Color 3 first 30 commands (all types) ---');
  expColor3.slice(0, 30).forEach((s, i) => {
    console.log(`[${i}] ${s.type.padEnd(6)} (${s.x}, ${s.y}) dx=${s.dx ?? 'N/A'}, dy=${s.dy ?? 'N/A'}`);
  });

  // Analyze PES color 3
  const pesAnalysis = analyzeStitches(pesColor3, 'PES Color 3');

  // Analyze EXP color 3
  const expAnalysis = analyzeStitches(expColor3, 'EXP Color 3');

  console.log('\n' + '='.repeat(80));
  console.log('COMPARISON');
  console.log('='.repeat(80));

  // Compare starting positions
  console.log('\n--- Starting Position Comparison ---');
  console.log(`PES: (${pesAnalysis.startPos.x}, ${pesAnalysis.startPos.y})`);
  console.log(`EXP: (${expAnalysis.startPos.x}, ${expAnalysis.startPos.y})`);
  if (pesAnalysis.startPos.x === expAnalysis.startPos.x && pesAnalysis.startPos.y === expAnalysis.startPos.y) {
    console.log('✅ Starting positions match');
  } else if (pesAnalysis.startPos.x === -expAnalysis.startPos.x || pesAnalysis.startPos.y === -expAnalysis.startPos.y) {
    console.log('⚠ Starting positions have sign flip(s)');
  } else {
    console.log('❌ Starting positions differ');
  }

  // Compare bounds
  console.log('\n--- Bounds Comparison ---');
  console.log(`PES: minX=${pesAnalysis.bounds.minX}, maxX=${pesAnalysis.bounds.maxX}, minY=${pesAnalysis.bounds.minY}, maxY=${pesAnalysis.bounds.maxY}`);
  console.log(`EXP: minX=${expAnalysis.bounds.minX}, maxX=${expAnalysis.bounds.maxX}, minY=${expAnalysis.bounds.minY}, maxY=${expAnalysis.bounds.maxY}`);
  console.log(`PES: width=${pesAnalysis.bounds.width}, height=${pesAnalysis.bounds.height}`);
  console.log(`EXP: width=${expAnalysis.bounds.width}, height=${expAnalysis.bounds.height}`);

  // Check for sign inversions in bounds
  if (pesAnalysis.bounds.minX === -expAnalysis.bounds.maxX && pesAnalysis.bounds.maxX === -expAnalysis.bounds.minX) {
    console.log('⚠ X coordinates appear to be sign-flipped (minX/maxX swapped with negation)');
  }
  if (pesAnalysis.bounds.minY === -expAnalysis.bounds.maxY && pesAnalysis.bounds.maxY === -expAnalysis.bounds.minY) {
    console.log('⚠ Y coordinates appear to be sign-flipped (minY/maxY swapped with negation)');
  }

  // Compare first 20 stitches
  compareStitchArrays(
    pesAnalysis.actualStitches.slice(0, 20),
    expAnalysis.actualStitches.slice(0, 20),
    '--- First 20 Stitches Comparison ---'
  );

  // Compare last 20 stitches
  compareStitchArrays(
    pesAnalysis.actualStitches.slice(-20),
    expAnalysis.actualStitches.slice(-20),
    '--- Last 20 Stitches Comparison ---'
  );

  // Compare all stitches
  compareStitchArrays(
    pesAnalysis.actualStitches,
    expAnalysis.actualStitches,
    '--- Overall Stitch Comparison ---'
  );

  console.log('\n' + '='.repeat(80));
  console.log('CONCLUSION');
  console.log('='.repeat(80));

  const allDxMatch = pesAnalysis.actualStitches.every((s, i) =>
    i >= expAnalysis.actualStitches.length || s.dx === expAnalysis.actualStitches[i].dx
  );
  const allDyMatch = pesAnalysis.actualStitches.every((s, i) =>
    i >= expAnalysis.actualStitches.length || s.dy === expAnalysis.actualStitches[i].dy
  );

  if (allDxMatch && allDyMatch) {
    console.log('✅ All deltas match perfectly - files are identical for color 3');
  } else {
    console.log('❌ Deltas differ - investigating nature of differences...');

    const allDxSignFlipped = pesAnalysis.actualStitches.every((s, i) =>
      i >= expAnalysis.actualStitches.length || s.dx === -expAnalysis.actualStitches[i].dx || s.dx === 0
    );
    const allDySignFlipped = pesAnalysis.actualStitches.every((s, i) =>
      i >= expAnalysis.actualStitches.length || s.dy === -expAnalysis.actualStitches[i].dy || s.dy === 0
    );

    if (allDxSignFlipped) {
      console.log('⚠ ALL dx values are sign-flipped between PES and EXP');
      console.log('   → This suggests a bug in the PES parser or format difference');
    }
    if (allDySignFlipped) {
      console.log('⚠ ALL dy values are sign-flipped between PES and EXP');
      console.log('   → This suggests a bug in the PES parser or format difference');
    }

    // Check for coordinate swap: PES.dx = -EXP.dy AND PES.dy = EXP.dx
    const minLen = Math.min(pesAnalysis.actualStitches.length, expAnalysis.actualStitches.length);
    let swapMatches = 0;
    for (let i = 0; i < minLen; i++) {
      const pes = pesAnalysis.actualStitches[i];
      const exp = expAnalysis.actualStitches[i];
      if (pes.dx === -exp.dy && pes.dy === exp.dx) {
        swapMatches++;
      }
    }

    // Check alternative: PES.dx = EXP.dy AND PES.dy = -EXP.dx
    let swapMatches2 = 0;
    for (let i = 0; i < minLen; i++) {
      const pes = pesAnalysis.actualStitches[i];
      const exp = expAnalysis.actualStitches[i];
      if (pes.dx === exp.dy && pes.dy === -exp.dx) {
        swapMatches2++;
      }
    }

    console.log(`\n--- Coordinate Swap Detection ---`);
    console.log(`Pattern 1 (PES.dx = -EXP.dy, PES.dy = EXP.dx): ${swapMatches}/${minLen} (${(swapMatches/minLen*100).toFixed(1)}%)`);
    console.log(`Pattern 2 (PES.dx = EXP.dy, PES.dy = -EXP.dx): ${swapMatches2}/${minLen} (${(swapMatches2/minLen*100).toFixed(1)}%)`);

    if (swapMatches / minLen > 0.9) {
      console.log('\n✅ PATTERN DETECTED: PES has X/Y coordinates swapped with X negated');
      console.log('   PES.dx = -EXP.dy');
      console.log('   PES.dy = EXP.dx');
      console.log('   → This is a 90-degree rotation (counterclockwise) with flip');
    } else if (swapMatches2 / minLen > 0.9) {
      console.log('\n✅ PATTERN DETECTED: PES has X/Y coordinates swapped with Y negated');
      console.log('   PES.dx = EXP.dy');
      console.log('   PES.dy = -EXP.dx');
      console.log('   → This is a 90-degree rotation (clockwise) with flip');
    } else if (!allDxSignFlipped && !allDySignFlipped) {
      console.log('❓ Differences are not simple sign flips or coordinate swaps - more complex issue');
    }

    // Detailed mismatch analysis for first 10 stitches
    console.log('\n--- Detailed First 10 Stitches Analysis ---');
    for (let i = 0; i < Math.min(10, minLen); i++) {
      const pes = pesAnalysis.actualStitches[i];
      const exp = expAnalysis.actualStitches[i];
      console.log(`[${i}]:`);
      console.log(`  PES: dx=${pes.dx}, dy=${pes.dy}`);
      console.log(`  EXP: dx=${exp.dx}, dy=${exp.dy}`);
      console.log(`  -EXP.dy=${-exp.dy}, EXP.dx=${exp.dx} ${pes.dx === -exp.dy && pes.dy === exp.dx ? '✅ MATCH (Pattern 1)' : ''}`);
      console.log(`  EXP.dy=${exp.dy}, -EXP.dx=${-exp.dx} ${pes.dx === exp.dy && pes.dy === -exp.dx ? '✅ MATCH (Pattern 2)' : ''}`);
    }

    // Try aligning by skipping the first stitch in EXP (which has dx=0, dy=0)
    console.log('\n--- Trying alignment with EXP offset by 1 (skip first stitch) ---');
    const expOffset = expAnalysis.actualStitches.slice(1);
    let alignMatches1 = 0, alignMatches2 = 0;
    const alignLen = Math.min(pesAnalysis.actualStitches.length, expOffset.length);

    for (let i = 0; i < alignLen; i++) {
      const pes = pesAnalysis.actualStitches[i];
      const exp = expOffset[i];
      if (pes.dx === -exp.dy && pes.dy === exp.dx) alignMatches1++;
      if (pes.dx === exp.dy && pes.dy === -exp.dx) alignMatches2++;
    }

    console.log(`Pattern 1 (PES.dx = -EXP.dy, PES.dy = EXP.dx): ${alignMatches1}/${alignLen} (${(alignMatches1/alignLen*100).toFixed(1)}%)`);
    console.log(`Pattern 2 (PES.dx = EXP.dy, PES.dy = -EXP.dx): ${alignMatches2}/${alignLen} (${(alignMatches2/alignLen*100).toFixed(1)}%)`);

    if (alignMatches1 / alignLen > 0.9) {
      console.log('\n✅ WITH OFFSET: Pattern 1 detected - PES.dx = -EXP.dy, PES.dy = EXP.dx');
    } else if (alignMatches2 / alignLen > 0.9) {
      console.log('\n✅ WITH OFFSET: Pattern 2 detected - PES.dx = EXP.dy, PES.dy = -EXP.dx');
    }

    console.log('\n--- First 10 stitches with EXP offset by 1 ---');
    for (let i = 0; i < Math.min(10, alignLen); i++) {
      const pes = pesAnalysis.actualStitches[i];
      const exp = expOffset[i];
      console.log(`[${i}]:`);
      console.log(`  PES: dx=${pes.dx}, dy=${pes.dy}`);
      console.log(`  EXP[${i+1}]: dx=${exp.dx}, dy=${exp.dy}`);
      console.log(`  -EXP.dy=${-exp.dy}, EXP.dx=${exp.dx} ${pes.dx === -exp.dy && pes.dy === exp.dx ? '✅ MATCH (Pattern 1)' : ''}`);
      console.log(`  EXP.dy=${exp.dy}, -EXP.dx=${-exp.dx} ${pes.dx === exp.dy && pes.dy === -exp.dx ? '✅ MATCH (Pattern 2)' : ''}`);
    }
  }
}

main().catch(console.error);
