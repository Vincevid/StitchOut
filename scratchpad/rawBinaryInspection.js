import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function hexDump(data, offset, length, label) {
  console.log(`\n${label} (offset ${offset}, length ${length}):`);
  const end = Math.min(offset + length, data.length);

  for (let i = offset; i < end; i += 16) {
    const hexPart = [];
    const asciiPart = [];
    for (let j = 0; j < 16 && i + j < end; j++) {
      const byte = data[i + j];
      hexPart.push(byte.toString(16).padStart(2, '0'));
      asciiPart.push(byte >= 32 && byte < 127 ? String.fromCharCode(byte) : '.');
    }
    console.log(`${(i).toString(16).padStart(6, '0')}: ${hexPart.join(' ').padEnd(48, ' ')}  ${asciiPart.join('')}`);
  }
}

function parsePESStructure(buffer) {
  const data = new Uint8Array(buffer);
  const view = new DataView(buffer);

  console.log('='.repeat(80));
  console.log('PES FILE STRUCTURE');
  console.log('='.repeat(80));

  // Signature
  const signature = String.fromCharCode(data[0], data[1], data[2], data[3]);
  console.log(`\nSignature: ${signature}`);

  // PEC offset
  const pecOffset = view.getUint32(8, true);
  console.log(`PEC Offset: ${pecOffset} (0x${pecOffset.toString(16)})`);

  // Color count
  const numColors = data[pecOffset + 48] + 1;
  console.log(`Number of colors: ${numColors}`);

  // Stitch data start
  const stitchDataStart = pecOffset + 49 + numColors + 460;
  console.log(`Stitch data starts at: ${stitchDataStart} (0x${stitchDataStart.toString(16)})`);

  // Find color changes
  console.log(`\n--- Scanning for color changes (0xFE 0xB0) ---`);
  let i = stitchDataStart;
  let colorChangeCount = 0;
  const colorChangeOffsets = [];

  while (i < data.length - 1) {
    if (data[i] === 0xFE && data[i + 1] === 0xB0) {
      colorChangeCount++;
      colorChangeOffsets.push(i);
      console.log(`Color change #${colorChangeCount} at offset ${i} (0x${i.toString(16)})`);
      hexDump(data, Math.max(0, i - 32), 64 + 32, `Context around color change #${colorChangeCount}`);
      i += 3;
    } else {
      i++;
    }
  }

  if (colorChangeOffsets.length >= 2) {
    const color3Start = colorChangeOffsets[1] + 3; // After second color change
    console.log(`\n--- Color 3 starts at offset ${color3Start} (0x${color3Start.toString(16)}) ---`);
    hexDump(data, color3Start, 256, 'First 256 bytes of Color 3 data');
  }

  return { pecOffset, numColors, stitchDataStart, colorChangeOffsets };
}

function parseEXPStructure(buffer) {
  const data = new Uint8Array(buffer);

  console.log('\n' + '='.repeat(80));
  console.log('EXP FILE STRUCTURE');
  console.log('='.repeat(80));

  console.log(`\nTotal file size: ${data.length} bytes`);

  // Find color changes (0x80 0x01)
  console.log(`\n--- Scanning for color changes (0x80 0x01) ---`);
  let colorChangeCount = 0;
  const colorChangeOffsets = [];

  for (let i = 0; i < data.length - 1; i++) {
    if (data[i] === 0x80 && data[i + 1] === 0x01) {
      colorChangeCount++;
      colorChangeOffsets.push(i);
      console.log(`Color change #${colorChangeCount} at offset ${i} (0x${i.toString(16)})`);
      hexDump(data, Math.max(0, i - 32), 64 + 32, `Context around color change #${colorChangeCount}`);
    }
  }

  if (colorChangeOffsets.length >= 2) {
    const color3Start = colorChangeOffsets[1] + 2; // After second color change
    console.log(`\n--- Color 3 starts at offset ${color3Start} (0x${color3Start.toString(16)}) ---`);
    hexDump(data, color3Start, 256, 'First 256 bytes of Color 3 data');
  }

  return { colorChangeOffsets };
}

async function main() {
  const pesPath = path.resolve(__dirname, '../Reference/12507-14.pes');
  const expPath = path.resolve(__dirname, '../Reference/12507-14.exp');

  console.log('FILE LOCATIONS:');
  console.log(`PES: ${pesPath}`);
  console.log(`EXP: ${expPath}`);
  console.log('');

  const pesBuffer = fs.readFileSync(pesPath);
  const expBuffer = fs.readFileSync(expPath);

  const pesStructure = parsePESStructure(pesBuffer.buffer);
  const expStructure = parseEXPStructure(expBuffer.buffer);

  // Summary comparison
  console.log('\n' + '='.repeat(80));
  console.log('SUMMARY');
  console.log('='.repeat(80));
  console.log(`\nPES: ${pesStructure.colorChangeOffsets.length} color changes found`);
  console.log(`EXP: ${expStructure.colorChangeOffsets.length} color changes found`);

  if (pesStructure.colorChangeOffsets.length >= 2 && expStructure.colorChangeOffsets.length >= 2) {
    const pesColor3Start = pesStructure.colorChangeOffsets[1] + 3;
    const expColor3Start = expStructure.colorChangeOffsets[1] + 2;

    console.log(`\nPES Color 3 starts at byte: ${pesColor3Start}`);
    console.log(`EXP Color 3 starts at byte: ${expColor3Start}`);

    // Calculate approximate end of color 3
    const pesData = new Uint8Array(pesBuffer.buffer);
    const expData = new Uint8Array(expBuffer.buffer);

    // Find end marker (0xFF for PES, 0x80 0x80 for EXP)
    let pesColor3End = pesColor3Start;
    for (let i = pesColor3Start; i < pesData.length; i++) {
      if (pesData[i] === 0xFF) {
        pesColor3End = i;
        break;
      }
    }

    let expColor3End = expColor3Start;
    for (let i = expColor3Start; i < expData.length - 1; i++) {
      if (expData[i] === 0x80 && expData[i + 1] === 0x80) {
        expColor3End = i;
        break;
      }
    }

    const pesColor3Size = pesColor3End - pesColor3Start;
    const expColor3Size = expColor3End - expColor3Start;

    console.log(`\nPES Color 3 size: ${pesColor3Size} bytes`);
    console.log(`EXP Color 3 size: ${expColor3Size} bytes`);
    console.log(`\nSize ratio: ${(pesColor3Size / expColor3Size).toFixed(2)}`);
  }
}

main().catch(console.error);
