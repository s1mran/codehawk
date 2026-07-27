#!/usr/bin/env node
import { scan } from "../src/scanner.js";
import { printReport, tally } from "../src/report.js";
import { aiReview } from "../src/review.js";

const HELP = `
codehawk — AI-powered code review and security scanner

Usage:
  codehawk scan [path]            Static security scan (default path: .)
  codehawk review <file>          AI code review of a file (needs ANTHROPIC_API_KEY)
  codehawk review --diff          AI review of the current git diff

Options:
  --json                          Output findings as JSON (scan only)
  --min-severity <level>          critical | high | medium | low  (default: low)
  --fail-on <level>               Exit non-zero if any finding >= level (CI gate)
  -h, --help                      Show this help

Examples:
  codehawk scan src/
  codehawk scan . --min-severity high --fail-on high
  ANTHROPIC_API_KEY=sk-... codehawk review src/auth.js
  codehawk review --diff
`;

function parseArgs(argv) {
  const args = { _: [], flags: {} };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--json") args.flags.json = true;
    else if (a === "--diff") args.flags.diff = true;
    else if (a === "-h" || a === "--help") args.flags.help = true;
    else if (a === "--min-severity") args.flags.minSeverity = argv[++i];
    else if (a === "--fail-on") args.flags.failOn = argv[++i];
    else args._.push(a);
  }
  return args;
}

const SEV_ORDER = { critical: 0, high: 1, medium: 2, low: 3 };

async function main() {
  const argv = process.argv.slice(2);
  const { _, flags } = parseArgs(argv);
  const command = _[0];

  if (flags.help || !command) {
    process.stdout.write(HELP + "\n");
    process.exit(command ? 0 : 1);
  }

  if (command === "scan") {
    const target = _[1] || ".";
    const result = scan(target, { minSeverity: flags.minSeverity || "low" });

    if (flags.json) {
      process.stdout.write(JSON.stringify(result, null, 2) + "\n");
    } else {
      printReport(result, { path: target });
    }

    if (flags.failOn) {
      const gate = SEV_ORDER[flags.failOn] ?? 3;
      const worst = Math.min(
        ...result.findings.map((f) => SEV_ORDER[f.severity]),
        99,
      );
      if (worst <= gate) process.exit(1);
    }
    process.exit(0);
  }

  if (command === "review") {
    try {
      await aiReview({ file: _[1], diff: flags.diff });
      process.exit(0);
    } catch (err) {
      process.stderr.write("Error: " + err.message + "\n");
      process.exit(2);
    }
  }

  process.stderr.write(`Unknown command: ${command}\n${HELP}\n`);
  process.exit(1);
}

main().catch((err) => {
  process.stderr.write("Fatal: " + (err.stack || err.message) + "\n");
  process.exit(2);
});
