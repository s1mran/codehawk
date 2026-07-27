import { chunkDiff, addedLineNumbers } from "./chunk.js";
import { makeProvider, reviewFile, summarize } from "./reviewer.js";
import { getPullRequestFiles, postReview } from "./github.js";
import { scanContent } from "../scanner.js";

const SEV_ORDER = { critical: 0, high: 1, medium: 2, low: 3 };

export function tally(findings) {
  const c = { critical: 0, high: 0, medium: 0, low: 0 };
  for (const f of findings) c[f.severity] = (c[f.severity] || 0) + 1;
  return c;
}

// Shared review core used by BOTH the GitHub Action and the hosted App.
// `config.getFileContent(path)` is injected by the caller:
//   - Action: read from the checked-out workspace
//   - App:    fetch the blob via the GitHub API
export async function reviewPullRequest(octokit, coords, config = {}) {
  const { owner, repo, prNumber } = coords;
  const complete = config.apiKey
    ? makeProvider({
        provider: config.provider,
        apiKey: config.apiKey,
        model: config.model,
        baseURL: config.baseURL,
      })
    : null;

  const files = await getPullRequestFiles(octokit, owner, repo, prNumber);
  const findings = [];

  for (const file of files) {
    const allowed = addedLineNumbers(file.patch);

    if (complete) {
      for (const chunk of chunkDiff(file.patch, 400)) {
        try {
          findings.push(...(await reviewFile(complete, file.path, chunk, allowed)));
        } catch (err) {
          config.onWarn?.(`AI review failed for ${file.path}: ${err.message}`);
        }
      }
    }

    if (config.staticScan !== false && config.getFileContent) {
      try {
        const content = await config.getFileContent(file.path);
        if (content) {
          for (const f of scanContent(content, file.path)) {
            if (allowed.has(f.line)) {
              findings.push({
                path: f.path,
                line: f.line,
                severity: f.severity,
                title: f.title,
                comment: `${f.message}\n\n→ ${f.recommendation}`,
              });
            }
          }
        }
      } catch (err) {
        config.onWarn?.(`Static scan failed for ${file.path}: ${err.message}`);
      }
    }
  }

  // De-duplicate by path:line:title
  const seen = new Set();
  const unique = findings.filter((f) => {
    const key = `${f.path}:${f.line}:${f.title}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  const summary = complete
    ? await summarize(complete, unique)
    : staticSummary(unique);

  const result = await postReview(octokit, owner, repo, prNumber, summary, unique);
  const counts = tally(unique);
  const worst = Math.min(...unique.map((f) => SEV_ORDER[f.severity]), 99);

  return { findings: unique, counts, worst, result, filesReviewed: files.length };
}

function staticSummary(findings) {
  if (!findings.length) return "No issues found by the static scanner. ✅";
  const c = tally(findings);
  return `Static scan found ${findings.length} issue(s): ${c.critical} critical, ${c.high} high, ${c.medium} medium, ${c.low} low.`;
}

export { SEV_ORDER };
