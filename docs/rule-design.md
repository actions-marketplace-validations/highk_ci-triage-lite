# Rule Design

CI Triage Lite is deterministic-first. Built-in rules should make failed GitHub Actions logs easier to scan without pretending to understand every project, framework, or language equally well.

The current built-in rules are strongest for Node.js, TypeScript, npm/pnpm/yarn, package exports, npm audit, and Playwright workflows. Broader language-specific rule packs should be added only after there is real log evidence and a deterministic next action.

## Goals

Rules should:

- have a stable `id`, `group`, and useful `tags`
- extract the lines a maintainer would inspect first
- assign a stable failure type
- explain the likely cause without overclaiming
- suggest one practical next action
- work without an AI provider
- remain useful across repeated failures and matrix jobs

Rules should not:

- encode one project's internal workflow as a core behavior
- overfit to a single library when a broader failure type exists
- claim a root cause that the log does not prove
- hide the relevant evidence lines
- require an AI summary to be understandable

## Core Taxonomy

Prefer broad failure types at the core level:

- `dependency-install`
- `dependency-security-audit`
- `dependency-update-not-possible`
- `package-export-error`
- `missing-package-or-module`
- `missing-secret-or-env`
- `playwright-failure`
- `test-failure`
- `lint-or-typecheck`
- `docker-build`
- `network-or-registry`

Use `context` for specific ecosystems, libraries, or migrations when the evidence is strong enough.

For example:

```text
type: package-export-error
context: Tailwind CSS v4 migration likely
```

This is better than making `tailwind-v4-migration` a top-level type because the underlying failure is still a package export error.

## When To Add A Core Rule

Add or promote a built-in rule only when most of these are true:

- the failure appears in real CI logs or a representative public fixture
- the evidence in the log is specific enough to classify deterministically
- the next action is materially different from existing rules
- the pattern is likely to occur across more than one repository
- the rule can be tested with a small fixture
- the rule will not steal obvious matches from a more specific existing rule

Good core-rule candidates:

- `npm audit` security reports with advisory links and severity lines
- package manager dependency resolution failures
- dependency security updates that cannot resolve a fixed version
- missing required environment variables
- Playwright locator timeouts
- package export errors

Weak core-rule candidates:

- a single project's staging lock message
- a private service timeout with an internal name
- a one-off script output that only makes sense in one repository
- a library-specific migration hint when a broader type already explains the failure

## Custom Rules

Use `.ci-triage-lite.yml` for repository-specific behavior.

Custom rules are appropriate when:

- the failure name is internal to the repository or company
- the next action depends on local runbooks
- the pattern is useful but unlikely to generalize
- a team wants different wording from the built-in rule
- the failure is caused by a project-specific service, fixture, or test harness

Example:

```yaml
rules:
  - match: "Cannot find module 'internal-test-harness'"
    type: internal-test-harness-missing
    cause: "The internal test harness package was not installed in CI."
    next: "Check the private registry token and rerun npm ci."
    context: "Private npm registry"
    severity: high
```

## Rule Groups And Selection

Built-in rules should be selectable by both broad group and individual rule id.

Use `group` for coarse product behavior:

- `core`
- `javascript`
- `playwright`
- `security`
- `repo-policy`
- `dependency-policy`
- `dependency`
- `build-tools`
- `iac`
- `docker`

Use `id` for a stable individual on/off switch. The `type` shown in output should stay broader than the implementation rule. For example, `pnpm-frozen-lockfile-config-mismatch` and `yarn-immutable-install` can both output `dependency-install-policy` while keeping separate ids and next actions.

Use `tags` for ecosystem and documentation metadata such as `npm`, `pnpm`, `lockfile`, or `codeql`. Tags are not part of the current public selection API.

Selection precedence:

- custom rules are always enabled
- disabled rule ids win over enabled groups
- enabled rule ids can opt back into a disabled group
- disabled groups win over enabled groups
- if no enabled groups are configured, all built-in groups are considered enabled

When adding a rule, prefer a specific id and next action over growing a large generic pattern list. This keeps rule selection useful and avoids making one noisy rule disable an entire failure type.

## Context Hints

Context hints should be added only when the log contains enough evidence.

Use context hints for:

- likely framework migrations
- known package-manager behaviors
- repeated failure shapes with a clear ecosystem meaning

Do not use context hints when:

- the evidence is only a package name without a specific error
- the hint would guess at user intent
- the next action is the same as the generic rule

## Fixture Policy

Every new built-in rule should include a fixture or test case.

Fixtures should be:

- short enough to review
- representative of real GitHub Actions output
- stripped of secrets and private identifiers
- focused on the failure evidence
- paired with assertions for `type`, `cause`, `next`, and key relevant lines

When using public logs for design, reduce them to a minimal fixture before committing. Do not commit large copied job logs.

## Relevant Line Quality

Relevant lines should include:

- the command or failure header when useful
- the first actionable error
- package names, file paths, test names, advisory links, or missing variables
- immediate context needed to reproduce or investigate

Relevant lines should avoid:

- runner image setup noise
- checkout boilerplate
- cache restore details
- funding notices
- generic post-job cleanup
- repeated stack frames that do not add information

## Rule Ordering

Rules are ranked by match count, with custom rules taking priority over built-in rules.

When adding a rule, check whether it can incorrectly override broader or more specific rules. If needed, add fixture coverage for both cases.

Examples:

- missing module errors should not be classified as Docker failures just because `no such file or directory` appears nearby
- package export errors should stay distinct from generic dependency install failures
- npm audit failures should not become generic test failures

## Future Rule Packs

Do not claim first-class support for every stack until the rules exist and are covered by fixtures.

Potential future packs:

- Python: pip, poetry, pytest, mypy
- Ruby: bundler, Rails, RSpec
- Go: go test, go mod
- Rust: cargo test, cargo clippy
- JVM: Maven, Gradle, JUnit

Each pack should start from real logs, not from a guessed taxonomy.
