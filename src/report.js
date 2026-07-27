// Terminal reporting with zero dependencies (manual ANSI).

const useColor = process.stdout.isTTY && !process.env.NO_COLOR;
const c = (code, s) => (useColor ? `\x1b[${code}m${s}\x1b[0m` : s);

const bold = (s) => c("1", s);
const dim = (s) => c("2", s);
const red = (s) => c("31", s);
const yellow = (s) => c("33", s);
const blue = (s) => c("34", s);
const green = (s) => c("32", s);

const SEV = {
  critical: (s) => c("41;97", ` ${s} `), // white on red bg
  high: (s) => red(s.toUpperCase()),
  medium: (s) => yellow(s.toUpperCase()),
  low: (s) => blue(s.toUpperCase()),
};

function sevLabel(sev) {
  return (SEV[sev] || ((x) => x))(sev);
}

export function printReport({ files, findings }, { path: scanned }) {
  const lines = [];
  lines.push("");
  lines.push(bold(`  codehawk`) + dim(`  scanned ${files} file(s) in ${scanned}`));
  lines.push("");

  if (findings.length === 0) {
    lines.push("  " + green("✓ No issues found."));
    lines.push("");
    process.stdout.write(lines.join("\n") + "\n");
    return;
  }

  let currentFile = null;
  for (const f of findings) {
    if (f.file !== currentFile) {
      currentFile = f.file;
      lines.push("  " + bold(f.file));
    }
    lines.push(
      `    ${sevLabel(f.severity)}  ${f.title}  ${dim("(" + f.ruleId + ")")}`,
    );
    lines.push(`      ${dim("line " + f.line + ":")} ${f.snippet}`);
    lines.push(`      ${f.message}`);
    lines.push(`      ${green("→ " + f.recommendation)}`);
    lines.push("");
  }

  const counts = tally(findings);
  lines.push(
    "  " +
      bold("Summary: ") +
      `${counts.critical} critical, ${counts.high} high, ${counts.medium} medium, ${counts.low} low`,
  );
  lines.push("");
  process.stdout.write(lines.join("\n") + "\n");
}

export function tally(findings) {
  const counts = { critical: 0, high: 0, medium: 0, low: 0 };
  for (const f of findings) counts[f.severity]++;
  return counts;
}
