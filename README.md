# 🦅 codehawk

**AI code review + security scanning on every pull request.** Drop-in GitHub Action that reviews the diff with an LLM, runs a built-in static security scanner, posts inline review comments, and gates CI — plus a local CLI.

- 🤖 **AI review** — provider-agnostic (OpenAI-compatible or Claude). Reviews only added lines, posts a single consolidated review with inline comments.
- 🔒 **Static security scan** — no external services: hardcoded secrets, command/SQL injection, weak crypto, unsafe deserialization, XSS sinks, disabled TLS verification, and more.
- 🚦 **CI gate** — fail the build when findings reach a severity threshold.
- 🧩 **Two surfaces** — a GitHub Action for PRs and a `codehawk` CLI for local/CI use.

---

## Quick start — GitHub Action

Add `.github/workflows/codehawk.yml` to your repo:

```yaml
name: codehawk
on: pull_request
permissions:
  contents: read
  pull-requests: write
jobs:
  review:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: <your-org>/codehawk@v1
        with:
          github-token: ${{ secrets.GITHUB_TOKEN }}
          ai-provider: openai        # or: claude
          ai-api-key: ${{ secrets.OPENAI_API_KEY }}
          ai-model: gpt-4o-mini      # or: claude-opus-4-8
          fail-on: high
```

Leave `ai-api-key` empty to run the **static scanner only** (no LLM, no key needed).

### Inputs

| Input          | Default          | Description |
|----------------|------------------|-------------|
| `github-token` | `${{ github.token }}` | Reads the PR, posts review comments. |
| `ai-provider`  | `openai`         | `openai` (any OpenAI-compatible endpoint) or `claude`. |
| `ai-api-key`   | *(empty)*        | Provider key. Empty → static scan only. |
| `ai-model`     | provider default | e.g. `gpt-4o-mini`, `claude-opus-4-8`. |
| `ai-base-url`  | *(empty)*        | Custom OpenAI-compatible base URL. |
| `fail-on`      | `high`           | `critical` \| `high` \| `medium` \| `low`. |
| `static-scan`  | `true`           | Toggle the built-in scanner. |

---

## Quick start — CLI

```bash
npx codehawk scan .                       # static security scan
npx codehawk scan src --fail-on high      # gate in CI
ANTHROPIC_API_KEY=sk-... npx codehawk review src/auth.js   # AI review of a file
npx codehawk review --diff                # AI review of the current git diff
```

`scan --json` emits machine-readable findings for pipelines.

---

## How it works

```
PR opened ──▶ list changed files + patches
           ──▶ chunk each diff (token-safe)
           ──▶ AI review (added lines only)  ─┐
           ──▶ static security scan          ─┴─▶ de-dupe ─▶ one consolidated PR review
                                                          ─▶ CI gate (fail-on)
```

The AI reviewer is instructed to comment **only on added lines** and to prefer a few
high-confidence findings over noise. Inline positions that GitHub rejects fall back to a
summary listing, so a review is always posted.

---

## Detections (static scanner)

Secrets (AWS keys, private keys, Slack tokens, credential assignments) · `eval` / `new Function` ·
shell-command injection · SQL string concatenation · `yaml.load` / `pickle` · weak hashes (MD5/SHA1) ·
`innerHTML` / `dangerouslySetInnerHTML` XSS sinks · disabled TLS verification. Rules live in
[`src/rules.js`](src/rules.js) and are easy to extend.

---

## Development

```bash
npm install
npm test                 # unit tests for the scanner
node bin/cli.js scan examples   # scan the deliberately-vulnerable sample
```

## License

MIT © Simran Sidhu
