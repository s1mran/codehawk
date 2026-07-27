import fs from "node:fs";
import express from "express";
import { App } from "@octokit/app";
import { createNodeMiddleware } from "@octokit/webhooks";
import { reviewPullRequest } from "../pr/pipeline.js";

// ---- Config from environment ---------------------------------------------
const PORT = process.env.PORT || 8080;
const APP_ID = process.env.APP_ID;
const WEBHOOK_SECRET = process.env.WEBHOOK_SECRET;
const PRIVATE_KEY = process.env.PRIVATE_KEY_PATH
  ? fs.readFileSync(process.env.PRIVATE_KEY_PATH, "utf8")
  : process.env.PRIVATE_KEY;

const AI = {
  provider: process.env.AI_PROVIDER || "openai",
  apiKey: process.env.AI_API_KEY || process.env.OPENAI_API_KEY || process.env.ANTHROPIC_API_KEY,
  model: process.env.AI_MODEL,
  baseURL: process.env.AI_BASE_URL || undefined,
  staticScan: process.env.STATIC_SCAN !== "false",
};

if (!APP_ID || !PRIVATE_KEY || !WEBHOOK_SECRET) {
  console.error("Missing APP_ID / PRIVATE_KEY(_PATH) / WEBHOOK_SECRET. See .env.example.");
  process.exit(1);
}

const ghApp = new App({
  appId: APP_ID,
  privateKey: PRIVATE_KEY,
  webhooks: { secret: WEBHOOK_SECRET },
});

// Fetch a file's content via the API (the App has no local checkout).
function makeFileFetcher(octokit, owner, repo, ref) {
  return async (path) => {
    try {
      const res = await octokit.rest.repos.getContent({ owner, repo, path, ref });
      if (Array.isArray(res.data) || !res.data.content) return null;
      return Buffer.from(res.data.content, "base64").toString("utf8");
    } catch {
      return null;
    }
  };
}

async function handlePr({ octokit, payload }) {
  const owner = payload.repository.owner.login;
  const repo = payload.repository.name;
  const prNumber = payload.pull_request.number;
  const headSha = payload.pull_request.head.sha;
  console.log(`🦅 Reviewing ${owner}/${repo}#${prNumber} @ ${headSha.slice(0, 7)}`);

  try {
    const { findings, result } = await reviewPullRequest(
      octokit,
      { owner, repo, prNumber },
      { ...AI, getFileContent: makeFileFetcher(octokit, owner, repo, headSha), onWarn: console.warn },
    );
    console.log(`✅ ${owner}/${repo}#${prNumber}: ${findings.length} finding(s), posted as ${result.mode}.`);
  } catch (err) {
    console.error(`❌ Review failed for ${owner}/${repo}#${prNumber}:`, err.message);
  }
}

ghApp.webhooks.on(
  ["pull_request.opened", "pull_request.reopened", "pull_request.synchronize"],
  handlePr,
);

// ---- HTTP server ----------------------------------------------------------
const server = express();
server.get("/healthz", (_req, res) => res.json({ ok: true, app: "codehawk" }));
server.get("/", (_req, res) =>
  res.type("html").send(
    `<h1>🦅 codehawk</h1><p>AI code review + security scanning for pull requests.</p>
     <p><a href="https://github.com/apps/codehawk">Install the GitHub App</a> · <a href="/healthz">health</a></p>`,
  ),
);
server.use(createNodeMiddleware(ghApp.webhooks, { path: "/webhook" }));

server.listen(PORT, () => console.log(`codehawk app listening on :${PORT} (webhook: /webhook)`));
