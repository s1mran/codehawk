import { REVIEW_SYSTEM, SUMMARY_SYSTEM, userDiffMessage } from "./prompts.js";

// Pull a JSON array/object out of a model response that may be fenced or noisy.
export function extractJson(text) {
  if (!text) return null;
  let t = text.trim();
  const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) t = fence[1].trim();
  const start = t.search(/[[{]/);
  if (start === -1) return null;
  const end = Math.max(t.lastIndexOf("]"), t.lastIndexOf("}"));
  try {
    return JSON.parse(t.slice(start, end + 1));
  } catch {
    return null;
  }
}

// ---- Provider adapters ----------------------------------------------------
// Each returns a plain-text completion for (system, user).

async function callOpenAI({ system, user, model, apiKey, baseURL }) {
  const { default: OpenAI } = await import("openai");
  const client = new OpenAI({ apiKey, baseURL });
  const resp = await client.chat.completions.create({
    model: model || "gpt-4o-mini",
    temperature: 0,
    max_tokens: 3000,
    messages: [
      { role: "system", content: system },
      { role: "user", content: user },
    ],
  });
  return resp.choices?.[0]?.message?.content?.trim() || "";
}

async function callClaude({ system, user, model, apiKey }) {
  const { default: Anthropic } = await import("@anthropic-ai/sdk");
  const client = new Anthropic({ apiKey });
  const resp = await client.messages.create({
    model: model || "claude-opus-4-8",
    max_tokens: 4000,
    thinking: { type: "adaptive" },
    system,
    messages: [{ role: "user", content: user }],
  });
  return resp.content
    .filter((b) => b.type === "text")
    .map((b) => b.text)
    .join("")
    .trim();
}

export function makeProvider(config) {
  const provider = (config.provider || "openai").toLowerCase();
  if (provider === "openai" || provider === "openai-compatible") {
    return ({ system, user }) => callOpenAI({ system, user, ...config });
  }
  if (provider === "claude" || provider === "anthropic") {
    return ({ system, user }) => callClaude({ system, user, ...config });
  }
  throw new Error(`Unsupported AI provider: ${provider}`);
}

// ---- Review pipeline ------------------------------------------------------

// Review one file's patch. Returns findings [{path, line, severity, title, comment}].
export async function reviewFile(complete, filePath, patch, allowedLines) {
  const raw = await complete({
    system: REVIEW_SYSTEM,
    user: userDiffMessage(filePath, patch),
  });
  const parsed = extractJson(raw);
  if (!Array.isArray(parsed)) return [];
  return parsed
    .filter((f) => f && Number.isInteger(f.line) && f.comment)
    .filter((f) => !allowedLines || allowedLines.has(f.line)) // only added lines
    .map((f) => ({
      path: filePath,
      line: f.line,
      severity: (f.severity || "low").toLowerCase(),
      title: f.title || "Review comment",
      comment: f.comment,
    }));
}

// Consolidate all findings into a markdown summary.
export async function summarize(complete, findings) {
  if (findings.length === 0) return "No issues found — the changes look clean. ✅";
  const raw = await complete({
    system: SUMMARY_SYSTEM,
    user: JSON.stringify(findings, null, 2),
  });
  return raw || fallbackSummary(findings);
}

function fallbackSummary(findings) {
  const counts = { critical: 0, high: 0, medium: 0, low: 0 };
  for (const f of findings) counts[f.severity] = (counts[f.severity] || 0) + 1;
  return `Automated review found ${findings.length} item(s): ${counts.critical} critical, ${counts.high} high, ${counts.medium} medium, ${counts.low} low.`;
}
