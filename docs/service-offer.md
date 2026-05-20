# GitHub Actions CI Failure Audit

## One-Line Promise

I will find the recurring causes behind your GitHub Actions failures and install a lightweight triage report so your team stops digging through long logs.

## Who This Is For

- Small engineering teams using GitHub Actions
- Open-source maintainers with recurring red CI
- Teams with Playwright, Node.js, TypeScript, Docker, or Python workflows
- Teams where failed checks slow down reviews
- Teams that want lightweight deterministic triage before adopting a hosted CI analytics platform

## Who This Is Not For

- Teams that need a full hosted dashboard immediately
- Teams that cannot share CI logs or grant repository access
- Teams looking for broad AI code review rather than CI failure cleanup
- Teams not using GitHub Actions

## Intro Package

Price:

`$99-$299` fixed price for early customers, depending on repository size and workflow complexity.

Scope:

- one GitHub repository
- one to three GitHub Actions workflows
- recent failed runs reviewed manually
- CI Triage Lite installed on at least one workflow
- repository-specific `.ci-triage-lite.yml` rules added when useful

Deliverables:

- CI failure summary with recurring failure classes
- top noisy log sources and cleanup recommendations
- CI Triage Lite pull request or patch
- custom rule examples for project-specific failures
- safe redaction recommendations if logs contain sensitive identifiers
- short remediation list ranked by impact

Typical turnaround:

`1-3 business days` after access is available.

## Contact

Public repository:

Open a CI Failure Audit request:

https://github.com/highk/ci-triage-lite/issues/new?template=ci_failure_audit.yml

Private repository, private logs, or paid audit inquiry:

Email `astrail.tools@gmail.com`

## Optional Monthly Follow-Up

Price:

`$99-$299/month`

Deliverables:

- monthly CI failure summary
- repeated failure tracking
- workflow cleanup recommendations
- new custom rules for recurring project-specific failures
- lightweight Slack or issue reporting setup when appropriate

## Why CI Triage Lite

CI Triage Lite is deterministic-first. It does not require an AI provider to be useful.

The Action can:

- classify common failure types
- deduplicate matrix failures
- trim recurring runner/setup noise
- post or update PR comments
- run without external AI calls
- optionally add OpenAI-compatible summaries
- load repo-specific `.ci-triage-lite.yml` custom rules

Dogfood examples:

- Missing module classification: https://github.com/highk/tailwind-g-watch/pull/16#issuecomment-4501445898
- Custom rule override: https://github.com/highk/tailwind-g-watch/pull/17#issuecomment-4501571335

## Engagement Flow

1. Confirm the repository and workflow scope.
2. Review recent failed runs and common log patterns.
3. Add CI Triage Lite to one workflow.
4. Add redaction and custom rules where useful.
5. Open a pull request or provide a patch.
6. Deliver a short written failure audit.

## Access Needed

Preferred:

- temporary repository collaborator access, or
- a fork/branch where a pull request can be opened

Minimum:

- failed GitHub Actions log links or exported logs
- workflow YAML files
- permission to suggest a patch

## Outreach Message

Subject: Quick GitHub Actions failure audit

Hi,

I noticed your repo has recurring GitHub Actions failures. I built a small open-source Action, CI Triage Lite, that turns failed logs into deterministic PR comments and supports repo-specific custom rules.

I am offering a few fixed-price CI failure audits while validating the workflow. The deliverable is simple: I review recent failures, install the triage Action on one workflow, add useful custom rules, and send a short remediation list.

Repo: https://github.com/highk/ci-triage-lite

Audit request: https://github.com/highk/ci-triage-lite/issues/new?template=ci_failure_audit.yml

Private details: astrail.tools@gmail.com

Would that be useful for your team?
