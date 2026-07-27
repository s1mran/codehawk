// GitHub interactions for the PR reviewer. Works with any Octokit instance
// (from @actions/github or @octokit/rest), so it's reusable as an Action or App.

export async function getPullRequestFiles(octokit, owner, repo, prNumber) {
  const files = await octokit.paginate(octokit.rest.pulls.listFiles, {
    owner,
    repo,
    pull_number: prNumber,
    per_page: 100,
  });
  return files
    .filter((f) => f.patch && f.status !== "removed")
    .map((f) => ({ path: f.filename, patch: f.patch, status: f.status }));
}

// Format one finding as an inline comment body.
function commentBody(f) {
  const badge = { critical: "🔴", high: "🟠", medium: "🟡", low: "🔵" }[f.severity] || "•";
  return `${badge} **${f.severity.toUpperCase()} — ${f.title}**\n\n${f.comment}`;
}

// Post a single consolidated review with inline comments. Falls back to a
// summary-only review if GitHub rejects the inline positions (HTTP 422).
export async function postReview(octokit, owner, repo, prNumber, summary, findings) {
  const comments = findings.map((f) => ({
    path: f.path,
    line: f.line,
    side: "RIGHT",
    body: commentBody(f),
  }));

  try {
    await octokit.rest.pulls.createReview({
      owner,
      repo,
      pull_number: prNumber,
      event: "COMMENT",
      body: `### 🦅 codehawk review\n\n${summary}`,
      comments,
    });
    return { posted: comments.length, mode: "inline" };
  } catch (err) {
    // Some line positions can be invalid (context lines, moved code) → 422.
    // Fall back to a single review that lists findings in the body.
    const list = findings
      .map((f) => `- \`${f.path}:${f.line}\` **${f.severity}** — ${f.title}: ${f.comment}`)
      .join("\n");
    await octokit.rest.pulls.createReview({
      owner,
      repo,
      pull_number: prNumber,
      event: "COMMENT",
      body: `### 🦅 codehawk review\n\n${summary}\n\n<details><summary>Findings</summary>\n\n${list}\n\n</details>`,
    });
    return { posted: findings.length, mode: "summary", reason: err.message };
  }
}
