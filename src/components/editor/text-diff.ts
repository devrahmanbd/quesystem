// Simple line-based diff generator for clean visual display.
export function computeTextDiff(
  oldText: string,
  newText: string,
): Array<{ type: "same" | "add" | "remove"; line: string }> {
  const oldLines = oldText.split("\n");
  const newLines = newText.split("\n");
  const diff: Array<{ type: "same" | "add" | "remove"; line: string }> = [];

  const maxLen = Math.max(oldLines.length, newLines.length);
  for (let i = 0; i < maxLen; i++) {
    const o = oldLines[i];
    const n = newLines[i];

    if (o === n) {
      if (o !== undefined) diff.push({ type: "same", line: o });
    } else {
      if (o !== undefined) diff.push({ type: "remove", line: o });
      if (n !== undefined) diff.push({ type: "add", line: n });
    }
  }

  return diff;
}
