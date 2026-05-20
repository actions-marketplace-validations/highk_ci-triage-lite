# GitHub Marketplace Action Listing Draft

## Name

CI Triage Lite

## Short Description

Summarize failed GitHub Actions logs into actionable PR comments.

## Categories

- Continuous integration
- Code quality
- Testing

## Description

CI Triage Lite reads failed GitHub Actions jobs, extracts the relevant error lines, classifies common CI failure types, and writes a compact report to the pull request or job summary.

It is built for teams that want a lightweight first pass before digging through long CI logs.

Current failure classes:

- dependency install failures
- test failures
- Playwright failures
- missing environment variables or secrets
- Docker build failures
- lint/typecheck failures
- network or registry failures

Key properties:

- local-first GitHub Action
- no external AI provider unless an API key is configured
- common token/secret redaction
- fail-soft by default
- optional OpenAI-compatible summary
- configurable model, base URL, temperature, token limit, reasoning effort, and provider-specific JSON body options

## Recommended Usage

```yaml
- uses: highk/ci-triage-lite@v0
  with:
    github-token: ${{ github.token }}
    comment-mode: update
```

OpenAI-compatible provider example:

```yaml
- uses: highk/ci-triage-lite@v0
  with:
    github-token: ${{ github.token }}
    openai-api-key: ${{ secrets.DEEPSEEK_API_KEY }}
    openai-base-url: https://api.deepseek.com/v1
    model: deepseek-chat
```

## Security Note

This action reads workflow logs. If an AI API key is configured, extracted relevant log lines are sent to the configured OpenAI-compatible endpoint. Without an AI API key, analysis stays inside the GitHub Actions runner.
