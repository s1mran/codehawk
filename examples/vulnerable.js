// Deliberately insecure sample used to demonstrate codehawk. Do not ship this.
import { execSync } from "node:child_process";
import crypto from "node:crypto";

const apiKey = "REPLACE_WITH_ENV_VAR_placeholder";
const dbPassword = "example_placeholder_pw_123";

export function runReport(name) {
  // command injection: user input concatenated into a shell string
  return execSync("generate-report --for " + name);
}

export function lookupUser(db, id) {
  // SQL injection via string concatenation
  return db.query("SELECT * FROM users WHERE id = " + id);
}

export function hashPassword(pw) {
  // weak hash for a password
  return crypto.createHash("md5").update(pw).digest("hex");
}

export function render(el, userHtml) {
  // XSS sink
  el.innerHTML = userHtml;
}

export function evaluate(expr) {
  return eval(expr); // arbitrary code execution
}
