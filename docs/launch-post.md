# Launch Post Draft

## Short Version

I built CI Triage Lite, a small GitHub Action that summarizes failed GitHub Actions logs into PR comments.

It does deterministic log extraction first, then classifies common failures like Playwright timeouts, dependency install failures, missing secrets, Docker build errors, and typecheck/lint failures. AI summaries are optional; without an API key it stays inside the runner.

Repo: https://github.com/highk/ci-triage-lite

## Longer Version

I kept running into the same problem: a PR goes red, everyone opens a long Actions log, scrolls around, and eventually finds the one line that matters.

CI Triage Lite is a small attempt to shorten that loop.

It runs after your normal CI jobs, fetches failed job logs, redacts common secret patterns, extracts the relevant failure lines, classifies the failure, and writes a compact PR comment or job summary.

Example failure classes:

- Playwright timeout
- npm/pnpm/yarn dependency install failure
- missing environment variable or secret
- Docker build failure
- TypeScript/lint failure
- transient network or registry failure

It is fail-soft by default, so the triage step should not block your PR if the tool itself has a problem.

AI summaries are optional and use a configurable OpenAI-compatible `/chat/completions` endpoint, so you can point it at OpenAI, DeepSeek, OpenRouter, LiteLLM, or another compatible gateway.

Usage:

```yaml
- uses: highk/ci-triage-lite@v0
  with:
    github-token: ${{ github.token }}
    comment-mode: update
```

Repo: https://github.com/highk/ci-triage-lite
