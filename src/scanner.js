import fs from "node:fs";
import path from "node:path";
import { rules, SEVERITY_ORDER } from "./rules.js";

const DEFAULT_IGNORES = new Set([
  "node_modules", ".git", "dist", "build", "out", "vendor",
  "coverage", ".next", ".nuxt", "__pycache__", ".venv", "venv",
]);

const SCANNABLE = new Set([
  ".js", ".jsx", ".ts", ".tsx", ".mjs", ".cjs",
  ".py", ".rb", ".go", ".php", ".java", ".vue", ".svelte",
  ".html", ".env", ".yml", ".yaml", ".json", ".sh",
]);

function lineFromIndex(content, index) {
  let line = 1;
  for (let i = 0; i < index && i < content.length; i++) {
    if (content[i] === "\n") line++;
  }
  return line;
}

function snippetForLine(content, lineNo) {
  const lines = content.split("\n");
  return (lines[lineNo - 1] || "").trim().slice(0, 200);
}

// Recursively collect scannable files under a path.
export function collectFiles(target, ignores = DEFAULT_IGNORES, acc = []) {
  const stat = fs.statSync(target);
  if (stat.isFile()) {
    if (SCANNABLE.has(path.extname(target))) acc.push(target);
    return acc;
  }
  for (const entry of fs.readdirSync(target)) {
    if (ignores.has(entry) || entry.startsWith(".") && ignores.has(entry)) continue;
    if (ignores.has(entry)) continue;
    const full = path.join(target, entry);
    let st;
    try { st = fs.statSync(full); } catch { continue; }
    if (st.isDirectory()) {
      if (ignores.has(entry)) continue;
      collectFiles(full, ignores, acc);
    } else if (SCANNABLE.has(path.extname(entry))) {
      acc.push(full);
    }
  }
  return acc;
}

// Scan a single file's content and return findings.
export function scanContent(content, filePath) {
  const ext = path.extname(filePath);
  const findings = [];
  for (const rule of rules) {
    if (rule.exts && !rule.exts.includes(ext)) continue;
    rule.pattern.lastIndex = 0;
    let m;
    while ((m = rule.pattern.exec(content)) !== null) {
      const line = lineFromIndex(content, m.index);
      findings.push({
        ruleId: rule.id,
        title: rule.title,
        severity: rule.severity,
        file: filePath,
        line,
        message: rule.message,
        recommendation: rule.recommendation,
        snippet: snippetForLine(content, line),
      });
      if (m.index === rule.pattern.lastIndex) rule.pattern.lastIndex++;
    }
  }
  return findings;
}

// Scan a path (file or directory) and return all findings, sorted by severity.
export function scan(target, { minSeverity = "low" } = {}) {
  const files = collectFiles(target);
  let findings = [];
  for (const file of files) {
    let content;
    try { content = fs.readFileSync(file, "utf8"); } catch { continue; }
    findings.push(...scanContent(content, file));
  }
  const threshold = SEVERITY_ORDER[minSeverity] ?? 3;
  findings = findings.filter((f) => SEVERITY_ORDER[f.severity] <= threshold);
  findings.sort(
    (a, b) =>
      SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] ||
      a.file.localeCompare(b.file) ||
      a.line - b.line,
  );
  return { files: files.length, findings };
}
