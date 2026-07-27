import { test } from "node:test";
import assert from "node:assert/strict";
import { scanContent } from "../src/scanner.js";

test("detects hardcoded AWS key", () => {
  const findings = scanContent('const k = "AKIAIOSFODNN7EXAMPLE";', "a.js");
  assert.ok(findings.some((f) => f.ruleId === "aws-access-key"));
});

test("detects eval", () => {
  const findings = scanContent("eval(userInput)", "a.js");
  assert.ok(findings.some((f) => f.ruleId === "js-eval"));
});

test("detects SQL string concatenation", () => {
  const findings = scanContent(
    'db.query("SELECT * FROM users WHERE id = " + id)',
    "a.js",
  );
  assert.ok(findings.some((f) => f.ruleId === "sql-string-concat"));
});

test("detects weak hash", () => {
  const findings = scanContent('crypto.createHash("md5")', "a.js");
  assert.ok(findings.some((f) => f.ruleId === "weak-hash"));
});

test("reports correct line numbers", () => {
  const src = "line1\nline2\neval(x)\n";
  const findings = scanContent(src, "a.js");
  const evalFinding = findings.find((f) => f.ruleId === "js-eval");
  assert.equal(evalFinding.line, 3);
});

test("respects language extension filter", () => {
  // js-eval should not fire on a .py file
  const findings = scanContent("eval(x)", "a.py");
  assert.ok(!findings.some((f) => f.ruleId === "js-eval"));
});

test("clean code produces no findings", () => {
  const findings = scanContent("export const add = (a, b) => a + b;", "a.js");
  assert.equal(findings.length, 0);
});
