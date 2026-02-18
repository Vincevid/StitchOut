import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { parsePES, getColorGroups } from '../js/pesParser.js';
import { runParserContractTests } from './parserContract.js';

const __dir = dirname(fileURLToPath(import.meta.url));
const buf = readFileSync(join(__dir, 'fixtures', '12507-14.pes')).buffer;

// Parse at module load time so runParserContractTests receives a real value
const result = parsePES(buf);

describe('PES parser', () => {

  it('parses fixture without throwing', () => {
    assert.ok(result !== null && typeof result === 'object');
  });

  // Full PARSER_STANDARDS.md contract
  runParserContractTests('PES', result);

  // PES-specific
  it('format field is "PES"', () => {
    assert.strictEqual(result.format, 'PES');
  });

  it('version starts with "#PES"', () => {
    assert.ok(typeof result.version === 'string' && result.version.startsWith('#PES'),
      `Expected version to start with "#PES", got "${result.version}"`);
  });

  it('getColorGroups returns one group per color', () => {
    const groups = getColorGroups(result);
    assert.strictEqual(groups.length, result.stats.colorCount);
    for (const g of groups) assert.ok(Array.isArray(g));
  });

  describe('spreadsheet accuracy (12507-14.xlsx)', () => {
    // totalRecords: spreadsheet shows 8947 but parser produces 8932 (gap of 15).
    // PES0020-specific: PE-Design counts records from CEmbOne/CSewSeg header sections
    // that our parser does not read. This is a known, documented discrepancy.
    it('stats.totalRecords === 8947 (known PES0020 discrepancy — will show 8932)', () => {
      assert.strictEqual(result.stats.totalRecords, 8947); // known PES0020 discrepancy
    });

    it('stats.colorCount === 3', () => {
      assert.strictEqual(result.stats.colorCount, 3);
    });

    it('colorChanges.length === 2 (Stops)', () => {
      assert.strictEqual(result.colorChanges.length, 2);
    });

    it('stats.trimCount === 11', () => {
      assert.strictEqual(result.stats.trimCount, 11);
    });

    // PES axes are rotated: parser's widthInches = spreadsheet "Height" (4.37),
    // parser's heightInches = spreadsheet "Width" (2.57). Both values should be present.
    it('dimension values 2.57in and 4.37in are present in widthInches/heightInches', () => {
      const dims = [result.stats.widthInches, result.stats.heightInches].map(String);
      assert.ok(dims.includes('2.57'), `Expected 2.57 in [${dims}]`);
      assert.ok(dims.includes('4.37'), `Expected 4.37 in [${dims}]`);
    });
  });
});
