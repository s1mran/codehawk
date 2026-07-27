import fs from "node:fs";
import path from "node:path";
import * as core from "@actions/core";
import * as github from "@actions/github";
import { reviewPullRequest, SEV_ORDER } from "./pr/pipeline.js";

function env(name, def = "") {
  return process.env[name] ?? def;
}

async function run() {
  const ctx = github.context;
  if (!ctx.payload.pull_request) {
    core.info("Not a pull_request event — nothing to review.");
    return;
  }

  const token = env("GITHUB_TOKEN") || env("INPUT_GITHUB_TOKEN");
  if (!token) throw new Error("GITHUB_TOKEN is required.");
  const octokit = github.getOctokit(token);

  const { owner, repo } = ctx.repo;
  const prNumber = ctx.payload.pull_request.number;
  const workspace = env("GITHUB_WORKSPACE", process.cwd());
  const apiKey =
    env("AI_API_KEY") || env("OPENAI_API_KEY") || env("ANTHROPIC_API_KEY");
  if (!apiKey) core.warning("No AI API key set — running static scan only.");

  const config = {
    provider: env("AI_PROVIDER", "openai"),
    apiKey,
    model: env("AI_MODEL"),
    baseURL: env("AI_BASE_URL") || undefined,
    staticScan: env("STATIC_SCAN", "true") !== "false",
    onWarn: (m) => core.warning(m),
    // Action reads changed-file contents straight from the checkout.
    getFileContent: async (p) => {
      const abs = path.join(workspace, p);
      return fs.existsSync(abs) ? fs.readFileSync(abs, "utf8") : null;
    },
  };

  const { findings, counts, worst, result, filesReviewed } =
    await reviewPullRequest(octokit, { owner, repo, prNumber }, config);

  core.info(`Reviewed ${filesReviewed} file(s); posted ${result.posted} finding(s) as ${result.mode}.`);
  core.setOutput("findings", String(findings.length));
  core.setOutput("critical", String(counts.critical));
  core.setOutput("high", String(counts.high));

  const gate = SEV_ORDER[env("FAIL_ON", "high")] ?? 1;
  if (worst <= gate) {
    core.setFailed(
      `codehawk gate: found ${findings.length} issue(s) at or above "${env("FAIL_ON", "high")}".`,
    );
  }
}

run().catch((err) => core.setFailed(err.stack || err.message));
