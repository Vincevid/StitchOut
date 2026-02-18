import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

const VALID_TYPES = new Set(['stitch', 'jump', 'trim', 'stop']);

/**
 * Run the full PARSER_STANDARDS.md contract against any parse result.
 * Failing tests indicate non-compliance with the standard.
 *
 * @param {string} formatName - e.g. 'EXP', 'PES'
 * @param {Object} result     - Output from parseXXX(buffer)
 */
export function runParserContractTests(formatName, result) {
  describe(`${formatName} parser contract (PARSER_STANDARDS.md)`, () => {

    // ─── Structure ──────────────────────────────────────────────
    it('returns a non-null object', () => {
      assert.strictEqual(typeof result, 'object');
      assert.ok(result !== null);
    });

    it('has stitches array with at least one entry', () => {
      assert.ok(Array.isArray(result.stitches));
      assert.ok(result.stitches.length > 0);
    });

    it('has colorChanges array of numbers', () => {
      assert.ok(Array.isArray(result.colorChanges));
      for (const idx of result.colorChanges) {
        assert.strictEqual(typeof idx, 'number', `colorChanges entry must be a number`);
      }
    });

    // ─── Stats ───────────────────────────────────────────────────
    it('has all required stats number fields', () => {
      const { stats } = result;
      assert.ok(stats, 'stats must exist');
      const required = ['totalCommands', 'stitchCount', 'totalRecords',
                        'jumpCount', 'trimCount', 'colorCount', 'width', 'height'];
      for (const field of required) {
        assert.strictEqual(typeof stats[field], 'number',
          `stats.${field} must be a number (got ${typeof stats[field]})`);
        assert.ok(!isNaN(stats[field]), `stats.${field} must not be NaN`);
      }
    });

    it('has widthInches and heightInches as strings', () => {
      assert.strictEqual(typeof result.stats.widthInches, 'string');
      assert.strictEqual(typeof result.stats.heightInches, 'string');
    });

    it('stats.totalCommands equals stitches.length', () => {
      assert.strictEqual(result.stats.totalCommands, result.stitches.length);
    });

    it('stats.colorCount equals colorChanges.length + 1', () => {
      assert.strictEqual(result.stats.colorCount, result.colorChanges.length + 1);
    });

    it('stats.stitchCount matches actual type:"stitch" count', () => {
      const actual = result.stitches.filter(s => s.type === 'stitch').length;
      assert.strictEqual(result.stats.stitchCount, actual);
    });

    it('stats.jumpCount matches actual type:"jump" count', () => {
      const actual = result.stitches.filter(s => s.type === 'jump').length;
      assert.strictEqual(result.stats.jumpCount, actual);
    });

    it('stats.trimCount matches actual type:"trim" count', () => {
      const actual = result.stitches.filter(s => s.type === 'trim').length;
      assert.strictEqual(result.stats.trimCount, actual);
    });

    // ─── Bounds ──────────────────────────────────────────────────
    it('has valid bounds object', () => {
      const { bounds } = result;
      assert.ok(bounds, 'bounds must exist');
      for (const field of ['minX', 'maxX', 'minY', 'maxY', 'width', 'height']) {
        assert.strictEqual(typeof bounds[field], 'number', `bounds.${field} must be a number`);
      }
      assert.strictEqual(bounds.width, bounds.maxX - bounds.minX,
        'bounds.width must equal maxX - minX');
      assert.strictEqual(bounds.height, bounds.maxY - bounds.minY,
        'bounds.height must equal maxY - minY');
    });

    // ─── Stitch Objects ──────────────────────────────────────────
    it('all stitch types are valid lowercase', () => {
      for (let i = 0; i < result.stitches.length; i++) {
        const s = result.stitches[i];
        assert.ok(VALID_TYPES.has(s.type),
          `Stitch[${i}] has invalid type "${s.type}"`);
      }
    });

    it('all stitches have numeric x, y, dx, dy', () => {
      for (let i = 0; i < result.stitches.length; i++) {
        const s = result.stitches[i];
        for (const f of ['x', 'y', 'dx', 'dy']) {
          assert.strictEqual(typeof s[f], 'number',
            `Stitch[${i}].${f} must be a number (got ${typeof s[f]})`);
        }
      }
    });

    // ─── Color Changes ───────────────────────────────────────────
    it('stitches at colorChanges indices are type "stop"', () => {
      for (const idx of result.colorChanges) {
        assert.ok(idx >= 0 && idx < result.stitches.length,
          `colorChanges index ${idx} is out of bounds`);
        assert.strictEqual(result.stitches[idx].type, 'stop');
      }
    });

    // ─── Trim Rules (PARSER_STANDARDS.md Section 4) ──────────────
    it('first stitch is not a trim (Rule 1: no initial positioning trim)', () => {
      if (result.stitches.length > 0) {
        assert.notStrictEqual(result.stitches[0].type, 'trim');
      }
    });

    it('no trim immediately after a stop (Rule 2: no post-color-change trim)', () => {
      for (const stopIdx of result.colorChanges) {
        const next = result.stitches[stopIdx + 1];
        if (next) {
          assert.notStrictEqual(next.type, 'trim',
            `Trim found at index ${stopIdx + 1} immediately after stop at ${stopIdx}`);
        }
      }
    });
  });
}
