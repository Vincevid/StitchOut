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

export { calculateBounds, getColorGroups };
