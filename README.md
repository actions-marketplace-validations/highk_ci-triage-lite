# CI Triage Lite

CI Triage Lite is a local-first GitHub Action that turns failed GitHub Actions logs into a compact, actionable failure report.

It is designed for teams that do not want to dig through long CI logs just to answer:

- What failed?
- What probably caused it?
- Which log lines matter?
- What should I try next?

## Status

Developer preview. The current version supports deterministic failure classification and optional OpenAI-compatible summaries. It has been dogfooded on a real GitHub Actions pull request.

Dogfood result: https://github.com/highk/ci-triage-lite/pull/1#issuecomment-4500102851

## What It Does

- Reads failed jobs from the current GitHub Actions workflow run
- Fetches failed job logs through the GitHub API
- Redacts common token/secret patterns
- Extracts relevant error lines
- Classifies common failures:
  - dependency install failures
  - test failures
  - Playwright failures
  - missing environment variables/secrets
  - missing packages/modules
  - Docker build failures
  - lint/typecheck failures
  - package export errors
  - network/registry failures
- Writes a GitHub step summary
- Optionally posts or updates a pull request comment
- Optionally adds an AI-assisted summary using an OpenAI-compatible API

Package and export errors can include contextual hints when the log is specific enough, for example a likely Tailwind CSS v4 migration issue or missing Tailwind v4 PostCSS adapter.

## Custom Rules

Add `.ci-triage-lite.yml` at the repository root to classify project-specific failures before the built-in rules run.

```yaml
rules:
  - match: "AcmeQueueTimeout"
    type: acme-queue-timeout
    cause: "The Acme queue timed out."
    next: "Restart the Acme worker and retry the job."
    context: "Acme worker"
    severity: high
```

For the initial custom-rule support, CI Triage Lite reads a small YAML subset rather than full YAML syntax. Each rule uses one regex-style `match` string. `match`, `type`, `cause`, and `next` are required. `context` and `severity` are optional, and `severity` defaults to `medium`.

## Usage

Add this job after your normal CI jobs:

```yaml
name: CI

on:
  pull_request:

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npm ci
      - run: npm test

  triage:
    needs: [test]
    if: always()
    runs-on: ubuntu-latest
    permissions:
      actions: read
      contents: read
      pull-requests: write
      issues: write
    steps:
      - uses: actions/checkout@v4
      - uses: highk/ci-triage-lite@v0
        with:
          github-token: ${{ github.token }}
          comment-mode: update
```

For AI-assisted summaries:

```yaml
      - uses: highk/ci-triage-lite@v0
        with:
          github-token: ${{ github.token }}
          openai-api-key: ${{ secrets.OPENAI_API_KEY }}
          model: gpt-5.4-mini
          reasoning-effort: low
```

For OpenAI-compatible providers:

```yaml
      - uses: highk/ci-triage-lite@v0
        with:
          github-token: ${{ github.token }}
          openai-api-key: ${{ secrets.DEEPSEEK_API_KEY }}
          openai-base-url: https://api.deepseek.com/v1
          model: deepseek-chat
          temperature: "0.2"
          max-tokens: "600"
```

For provider-specific options, pass a JSON object:

```yaml
      - uses: highk/ci-triage-lite@v0
        with:
          github-token: ${{ github.token }}
          openai-api-key: ${{ secrets.OPENROUTER_API_KEY }}
          openai-base-url: https://openrouter.ai/api/v1
          model: openai/gpt-5.4-mini
          extra-body-json: '{"provider":{"sort":"throughput"}}'
```

## Example Output

For a Playwright timeout, CI Triage Lite posts a PR comment like:

```md
## CI Triage Lite

A failed workflow was triaged from the most relevant log lines.

### e2e

- **Type:** playwright-failure
- **Severity:** high
- **Confidence:** medium
- **Likely cause:** A Playwright browser test failed or timed out.
- **Next action:** Reproduce with `npx playwright test tests/home.spec.ts:12 --trace=on`, then inspect the trace and selector state.
```

## Inputs

| Input | Required | Default | Description |
|---|---:|---|---|
| `github-token` | yes | `${{ github.token }}` | Token used to read workflow logs and post PR comments. |
| `openai-api-key` | no | | Optional OpenAI-compatible API key. |
| `openai-base-url` | no | `https://api.openai.com/v1` | OpenAI-compatible API base URL. |
| `model` | no | `gpt-5.4-mini` | Model used for optional AI summaries. |
| `temperature` | no | | Optional chat completions temperature. Omitted when blank. |
| `max-tokens` | no | | Optional `max_tokens` value for the AI summary. Omitted when blank. |
| `reasoning-effort` | no | | Optional OpenAI-style `reasoning_effort` value. Omitted when blank. |
| `extra-body-json` | no | | Optional JSON object merged into the chat completions request body for provider-specific settings. |
| `max-log-lines` | no | `160` | Maximum relevant log lines to keep per failed job. |
| `comment-mode` | no | `update` | One of `new`, `update`, `summary-only`. |
| `redact-patterns` | no | | Newline-separated regular expressions to redact. |
| `fail-on-error` | no | `false` | Set to `true` if this action should fail when triage cannot complete. |

## Failure Behavior

CI Triage Lite is fail-soft by default. If the triage step itself cannot complete, it writes a warning to the step summary and exits successfully so it does not block the pull request.

Set `fail-on-error: true` if you prefer strict behavior.

## Security Notes

- This action reads workflow logs. Treat logs as potentially sensitive.
- Common token patterns are redacted before analysis.
- Add project-specific `redact-patterns` for internal hostnames, customer identifiers, or secrets.
- If `openai-api-key` is not provided, no AI provider is called.
- If `openai-api-key` is provided, the extracted relevant log lines are sent to the configured OpenAI-compatible endpoint.
- `extra-body-json` is inserted into the chat completions request. Do not put secrets in this field.
- This repository does not include its own workflow files because GitHub Marketplace requires an action repository to avoid workflow files.

## Local Development

```bash
npm test
npm run lint
```

For end-to-end dogfooding, use a separate test repository and add the workflow from the Usage section.

## Product Direction

The open-source Action should remain useful on its own. The paid product path is a hosted GitHub App that adds:

- zero-YAML install
- failure history
- flaky failure detection
- Slack alerts
- team rules
- repeated-failure GitHub issues
- optional managed fix PRs

## License

MIT
