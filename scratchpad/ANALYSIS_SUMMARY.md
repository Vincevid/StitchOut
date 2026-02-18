# Color 3 Comparison: PES vs EXP Analysis

## Summary

Analysis of `12507-14.pes` and `12507-14.exp` reveals that **Color 3's coordinates are genuinely different between the two file formats**. This is NOT a parser bug.

## Key Findings

### Color 3 Specific Issue

**PES Color 3:**
- 748 stitches
- Bounds: (1068, -220) to (1710, 885)
- Dimensions: **642 x 1105** (width x height)

**EXP Color 3:**
- 757 stitches
- Bounds: (-554, -316) to (553, 327)
- Dimensions: **1107 x 643** (width x height)

**⚠ CRITICAL: Dimensions are swapped - indicating a 90-degree rotation**

### Comparison with Other Colors

For context, the other colors were also compared:

**Color 1:**
- PES: 2002 x 655
- EXP: 1110 x 654
- ❌ Significantly different (width diff: 892)

**Color 2:**
- PES: 199 x 196
- EXP: 196 x 200
- ✅ Dimensions match

**Color 3 is the ONLY color showing a clear 90-degree rotation pattern**

## Delta (dx, dy) Analysis

Detailed comparison of stitch-by-stitch deltas shows:

1. **No simple sign flip pattern** - dx and dy values are fundamentally different
2. **No simple coordinate swap** - Testing patterns like (PES.dx = -EXP.dy, PES.dy = EXP.dx) shows <1% match rate
3. **Different stitch sequences** - The files don't just have transformed coordinates; they have genuinely different stitch patterns

### Sample Delta Comparison (First 10 stitches)

```
[0] PES: dx=8, dy=6        | EXP: dx=0, dy=0
[1] PES: dx=-8, dy=-6      | EXP: dx=-60, dy=-37
[2] PES: dx=-8, dy=-6      | EXP: dx=5, dy=8
[3] PES: dx=18, dy=13      | EXP: dx=6, dy=8
[4] PES: dx=-18, dy=-13    | EXP: dx=-6, dy=-8
[5] PES: dx=18, dy=13      | EXP: dx=-5, dy=-8
[6] PES: dx=-18, dy=-13    | EXP: dx=12, dy=18
[7] PES: dx=18, dy=13      | EXP: dx=-12, dy=-18
[8] PES: dx=21, dy=4       | EXP: dx=12, dy=18
[9] PES: dx=-21, dy=-4     | EXP: dx=-12, dy=-18
```

## Binary Format Differences

### PES Color 3
- Starts at byte offset: 53162 (0xcfaa)
- Size: 1512 bytes
- First bytes: `9f 4e 9e d6 08 06 78 7a 78 7a...`
- Initial command: Jump with dx=-178, dy=-298

### EXP Color 3
- Starts at byte offset: 16418 (0x4022)
- First bytes: `00 00 80 04 c3 db 80 04 c3 db...`
- Initial command: Stitch with dx=0, dy=0, followed by 4 trim commands

## Position Analysis

Sampling 50 stitches evenly distributed through color 3 shows:
- Starting positions completely different: PES (1189, -43) vs EXP (-84, -26)
- The difference between positions is NOT constant (varies from ~1200 to ~2000 in x-direction)
- This rules out simple translation

## Conclusion

### What This Means

1. **The PES and EXP files contain DIFFERENT data for Color 3**
   - Not just different encodings of the same stitches
   - Genuinely different stitch sequences and positioning

2. **The PES parser is working correctly**
   - No bug detected in coordinate parsing
   - The flip/rotation seen in visualization is because the source data is different

3. **Possible explanations:**
   - The files were generated from different source designs
   - One format went through a transformation step during export
   - Color 3 was edited separately in one format
   - The software that created these files has a bug specific to color 3 in one format

### Recommendation

**Do NOT attempt to "fix" the PES parser.** The parser is reading the file correctly. The issue is that the PES and EXP files genuinely contain different geometric data for color 3.

If you need these files to match:
1. Re-export both from the same source design
2. Investigate the embroidery software that created them
3. Consider if one format is the "correct" version and needs to replace the other

## Test Scripts

The following Node.js scripts were created in the `scratchpad/` folder for this analysis:

1. **compareColor3.js** - Detailed delta comparison with coordinate swap detection
2. **comparePositions.js** - Transformation pattern testing on absolute positions
3. **rawBinaryInspection.js** - Raw binary hex dumps of file structure
4. **compareAllColors.js** - Side-by-side comparison of all 3 colors

All scripts can be run with:
```bash
node scratchpad/<script_name>.js
```
