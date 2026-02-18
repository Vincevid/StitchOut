import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { parseDST, getColorGroups } from '../js/dstParser.js';
import { runParserContractTests } from './parserContract.js';

const __dir = dirname(fileURLToPath(import.meta.url));
const buf = readFileSync(join(__dir, 'fixtures', '12507-14.dst')).buffer;

// Parse at module load time so runParserContractTests receives a real value
const result = parseDST(buf);

describe('DST parser', () => {

  it('parses fixture without throwing', () => {
    assert.ok(result !== null && typeof result === 'object');
  });

  // Full PARSER_STANDARDS.md contract
  runParserContractTests('DST', result);

  // DST-specific
  it('result.format === "DST"', () => {
    assert.strictEqual(result.format, 'DST');
  });

  it('result.header exists', () => {
    assert.ok(result.header !== null && typeof result.header === 'object');
  });

  it('getColorGroups returns one group per color', () => {
    const groups = getColorGroups(result);
    assert.strictEqual(groups.length, result.stats.colorCount);
    for (const g of groups) assert.ok(Array.isArray(g));
  });

  describe('spreadsheet accuracy (12507-14.xlsx)', () => {
    it('stats.colorCount === 3', () => assert.strictEqual(result.stats.colorCount, 3));
    it('colorChanges.length === 2', () => assert.strictEqual(result.colorChanges.length, 2));
  });
});
