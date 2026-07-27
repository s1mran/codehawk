import fs from "node:fs";
import { execSync } from "node:child_process";

// Lazily import the SDK so the scanner works without it installed / keyed.
async function getClient() {
  if (!process.env.ANTHROPIC_API_KEY) {
    throw new Error(
      "ANTHROPIC_API_KEY is not set. Export it to use AI review, or run `codehawk scan` for static analysis only.",
    );
  }
  const { default: Anthropic } = await import("@anthropic-ai/sdk");
  return new Anthropic();
}

const SYSTEM = `You are a principal engineer performing a rigorous code review.
Review the code (or diff) the user provides. Focus, in order, on:
1. Security vulnerabilities (injection, auth, secrets, unsafe deserialization, SSRF, path traversal).
2. Correctness bugs (edge cases, error handling, race conditions, off-by-one).
3. Reliability and resource issues (leaks, unbounded work, missing timeouts).
4. Clarity and maintainability — only when it materially matters.

Rules:
- Be specific: cite the exact line or symbol and explain the concrete failure, not generalities.
- Prefer a few high-confidence findings over many speculative ones.
- For each finding give: severity (critical/high/medium/low), what's wrong, and the fix.
- If the code is solid, say so plainly. Do not invent problems.
- Output concise GitHub-flavored markdown.`;

function gatherInput({ file, diff }) {
  if (diff) {
    const out = execSync("git diff --unified=3 HEAD", { encoding: "utf8" });
    if (!out.trim()) throw new Error("No staged/unstaged changes found in `git diff`.");
    return { label: "the following git diff", body: out };
  }
  if (!file) throw new Error("Provide a file path, or use --diff to review changes.");
  const body = fs.readFileSync(file, "utf8");
  return { label: `\`${file}\``, body };
}

// Stream a senior-level review from Claude to stdout.
export async function aiReview({ file, diff }) {
  const client = await getClient();
  const { label, body } = gatherInput({ file, diff });

  const stream = client.messages.stream({
    model: "claude-opus-4-8",
    max_tokens: 8000,
    thinking: { type: "adaptive" },
    system: SYSTEM,
    messages: [
      {
        role: "user",
        content: `Review ${label}:\n\n\`\`\`\n${body}\n\`\`\``,
      },
    ],
  });

  process.stdout.write("\n");
  stream.on("text", (delta) => process.stdout.write(delta));
  const final = await stream.finalMessage();
  process.stdout.write("\n");
  return final;
}
