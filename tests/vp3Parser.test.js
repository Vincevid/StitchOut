import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { parseVP3, getColorGroups } from '../js/vp3Parser.js';
import { runParserContractTests } from './parserContract.js';

const __dir = dirname(fileURLToPath(import.meta.url));
const buf = readFileSync(join(__dir, 'fixtures', '12507-14.vp3')).buffer;

// Parse at module load time so runParserContractTests receives a real value
const result = parseVP3(buf);

describe('VP3 parser', () => {

  it('parses fixture without throwing', () => {
    assert.ok(result !== null && typeof result === 'object');
  });

  // Full PARSER_STANDARDS.md contract
  runParserContractTests('VP3', result);

  // VP3-specific
  it('result.metadata.format === "VP3"', () => {
    assert.strictEqual(result.metadata.format, 'VP3');
  });

  it('result.threads is an array', () => {
    assert.ok(Array.isArray(result.threads));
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
