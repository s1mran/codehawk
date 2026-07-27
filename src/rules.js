// Detection rules for the static security scanner.
// Each rule: { id, title, severity, exts (null = all), pattern (global regex),
//              message, recommendation }.
// Severity: "critical" | "high" | "medium" | "low".

const JS = [".js", ".jsx", ".ts", ".tsx", ".mjs", ".cjs"];
const PY = [".py"];
const WEB = [...JS, ".vue", ".svelte", ".html"];

export const rules = [
  // ---- Secrets ----------------------------------------------------------
  {
    id: "aws-access-key",
    title: "Hardcoded AWS access key ID",
    severity: "critical",
    exts: null,
    pattern: /\bAKIA[0-9A-Z]{16}\b/g,
    message: "An AWS access key ID appears to be hardcoded in source.",
    recommendation: "Move it to an environment variable or a secrets manager and rotate the key.",
  },
  {
    id: "private-key",
    title: "Private key committed to source",
    severity: "critical",
    exts: null,
    pattern: /-----BEGIN (?:RSA |EC |OPENSSH |DSA |PGP )?PRIVATE KEY-----/g,
    message: "A private key block is embedded in the file.",
    recommendation: "Remove the key, rotate it, and load private keys from a secure store at runtime.",
  },
  {
    id: "generic-secret-assignment",
    title: "Hardcoded secret in assignment",
    severity: "high",
    exts: null,
    // key = "long-ish literal"  — for suggestive names only, to limit noise.
    pattern: /\b(?:api[_-]?key|secret|passwd|password|token|access[_-]?token|client[_-]?secret)\b\s*[:=]\s*["'`][^"'`]{8,}["'`]/gi,
    message: "A credential-like value is assigned to a literal string.",
    recommendation: "Read secrets from environment variables or a vault, never from source.",
  },
  {
    id: "slack-token",
    title: "Hardcoded Slack token",
    severity: "high",
    exts: null,
    pattern: /\bxox[baprs]-[0-9A-Za-z-]{10,}\b/g,
    message: "A Slack token appears to be hardcoded.",
    recommendation: "Revoke the token and load it from configuration at runtime.",
  },

  // ---- Injection / code execution --------------------------------------
  {
    id: "js-eval",
    title: "Use of eval()",
    severity: "high",
    exts: JS,
    pattern: /\beval\s*\(/g,
    message: "eval() executes arbitrary code and is a common injection vector.",
    recommendation: "Replace eval() with a safe parser (e.g. JSON.parse) or explicit logic.",
  },
  {
    id: "js-function-ctor",
    title: "Dynamic Function constructor",
    severity: "high",
    exts: JS,
    pattern: /\bnew\s+Function\s*\(/g,
    message: "new Function() compiles a string into code, like eval().",
    recommendation: "Avoid constructing functions from strings; use a static implementation.",
  },
  {
    id: "js-child-process-concat",
    title: "Shell command built from a variable",
    severity: "high",
    exts: JS,
    pattern: /\b(?:exec|execSync)\s*\(\s*(?:`[^`]*\$\{|['"][^'"]*['"]\s*\+)/g,
    message: "A shell command is assembled with interpolation/concatenation — possible command injection.",
    recommendation: "Use execFile/spawn with an argument array instead of a single shell string.",
  },
  {
    id: "py-os-system",
    title: "os.system with interpolation",
    severity: "high",
    exts: PY,
    pattern: /os\.system\s*\(\s*(?:f["']|["'][^"']*["']\s*[%+]|.*\+)/g,
    message: "os.system() with a built string is a command-injection risk.",
    recommendation: "Use subprocess.run([...], shell=False) with an argument list.",
  },
  {
    id: "sql-string-concat",
    title: "SQL query built by concatenation",
    severity: "high",
    exts: null,
    pattern: /(?:SELECT|INSERT|UPDATE|DELETE)\b[^;'"]*["'`]\s*\+\s*\w|(?:SELECT|INSERT|UPDATE|DELETE)\b[^;]*\$\{/gi,
    message: "A SQL statement is built with string concatenation/interpolation — SQL injection risk.",
    recommendation: "Use parameterized queries / prepared statements instead of string building.",
  },

  // ---- Deserialization --------------------------------------------------
  {
    id: "py-yaml-load",
    title: "yaml.load without SafeLoader",
    severity: "high",
    exts: PY,
    pattern: /yaml\.load\s*\((?![^)]*Safe)/g,
    message: "yaml.load() can instantiate arbitrary Python objects.",
    recommendation: "Use yaml.safe_load() instead.",
  },
  {
    id: "py-pickle",
    title: "Untrusted pickle deserialization",
    severity: "medium",
    exts: PY,
    pattern: /\bpickle\.loads?\s*\(/g,
    message: "pickle can execute arbitrary code when loading untrusted data.",
    recommendation: "Avoid pickle for untrusted input; use JSON or a safe schema.",
  },

  // ---- Weak crypto ------------------------------------------------------
  {
    id: "weak-hash",
    title: "Weak hash algorithm (MD5/SHA1)",
    severity: "medium",
    exts: null,
    pattern: /createHash\s*\(\s*["'](?:md5|sha1)["']\)|\bhashlib\.(?:md5|sha1)\s*\(/gi,
    message: "MD5 and SHA-1 are broken for security purposes.",
    recommendation: "Use SHA-256 or better; for passwords use bcrypt/scrypt/argon2.",
  },

  // ---- XSS --------------------------------------------------------------
  {
    id: "js-inner-html",
    title: "Assignment to innerHTML",
    severity: "medium",
    exts: WEB,
    pattern: /\.innerHTML\s*=/g,
    message: "Writing to innerHTML with untrusted data enables XSS.",
    recommendation: "Use textContent, or sanitize with a library like DOMPurify.",
  },
  {
    id: "react-dangerous-html",
    title: "dangerouslySetInnerHTML",
    severity: "medium",
    exts: JS,
    pattern: /dangerouslySetInnerHTML/g,
    message: "dangerouslySetInnerHTML bypasses React's XSS protection.",
    recommendation: "Sanitize the HTML (e.g. DOMPurify) before rendering, or avoid raw HTML.",
  },

  // ---- Misc -------------------------------------------------------------
  {
    id: "tls-verify-disabled",
    title: "TLS certificate verification disabled",
    severity: "high",
    exts: null,
    pattern: /rejectUnauthorized\s*:\s*false|verify\s*=\s*False|NODE_TLS_REJECT_UNAUTHORIZED\s*=\s*['"]?0/g,
    message: "TLS verification is turned off, exposing traffic to MITM attacks.",
    recommendation: "Enable certificate verification; pin or install the proper CA instead.",
  },
];

export const SEVERITY_ORDER = { critical: 0, high: 1, medium: 2, low: 3 };
