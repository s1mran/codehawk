// Ported from ovam's diffUtils.chunkDiff — split a diff into N-line pieces so
// large PRs stay within model context limits.
export function chunkDiff(diff, maxLines = 400) {
  const lines = diff.split("\n");
  const chunks = [];
  for (let i = 0; i < lines.length; i += maxLines) {
    chunks.push(lines.slice(i, i + maxLines).join("\n"));
  }
  return chunks;
}

// Given a file patch (unified diff hunks), return the set of new-file line
// numbers that were ADDED (start with '+'). We only let the reviewer comment on
// these — commenting on unchanged/removed lines makes GitHub reject the review.
export function addedLineNumbers(patch) {
  const added = new Set();
  if (!patch) return added;
  let newLine = 0;
  for (const line of patch.split("\n")) {
    const hunk = line.match(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/);
    if (hunk) {
      newLine = parseInt(hunk[1], 10);
      continue;
    }
    if (line.startsWith("+") && !line.startsWith("+++")) {
      added.add(newLine);
      newLine++;
    } else if (line.startsWith("-") && !line.startsWith("---")) {
      // removed line — does not advance the new-file counter
    } else {
      newLine++;
    }
  }
  return added;
}
