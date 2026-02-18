import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { parseEXP, getColorGroups } from '../js/expParser.js';
import { runParserContractTests } from './parserContract.js';

const __dir = dirname(fileURLToPath(import.meta.url));
const buf = readFileSync(join(__dir, 'fixtures', '12507-14.exp')).buffer;

// Parse at module load time so runParserContractTests receives a real value
const result = parseEXP(buf);

describe('EXP parser', () => {

  it('parses fixture without throwing', () => {
    assert.ok(result !== null && typeof result === 'object');
  });

  // Full PARSER_STANDARDS.md contract
  // Note: stats.totalRecords and stats.trimCount are currently missing from
  // expParser.js — those tests will fail until the parser is updated to comply.
  runParserContractTests('EXP', result);

  // EXP-specific
  it('stats.rawTrimCommands is a number', () => {
    assert.strictEqual(typeof result.stats.rawTrimCommands, 'number');
  });

  it('getColorGroups returns one group per color', () => {
    const groups = getColorGroups(result);
    assert.strictEqual(groups.length, result.stats.colorCount);
    for (const g of groups) assert.ok(Array.isArray(g));
  });

  describe('spreadsheet accuracy (12507-14.xlsx)', () => {
    // EXP formula: stitchCount + rawTrimCommands — expected to match spreadsheet exactly.
    it('stats.totalRecords === 8968', () => {
      assert.strictEqual(result.stats.totalRecords, 8968);
    });

    it('stats.colorCount === 3', () => {
      assert.strictEqual(result.stats.colorCount, 3);
    });

    it('colorChanges.length === 2', () => {
      assert.strictEqual(result.colorChanges.length, 2);
    });

    it('stats.trimCount === 9', () => {
      assert.strictEqual(result.stats.trimCount, 9);
    });
  });
});
