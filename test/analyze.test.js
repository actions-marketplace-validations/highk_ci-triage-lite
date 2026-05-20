import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import assert from "node:assert/strict";
import { analyzeJobLog, normalizeLogLine, redactText, renderMarkdown } from "../src/analyze.js";

const fixtureDir = path.join(import.meta.dirname, "fixtures");

function fixture(name) {
  return fs.readFileSync(path.join(fixtureDir, name), "utf8");
}

test("classifies Playwright timeout failures", () => {
  const result = analyzeJobLog({
    jobName: "e2e",
    logText: fixture("playwright-timeout.log")
  });

  assert.equal(result.type, "playwright-failure");
  assert.equal(result.severity, "high");
  assert.match(result.relevantLines.join("\n"), /TimeoutError/);
  assert.match(result.next, /npx playwright test tests\/home\.spec\.ts:12 --trace=on/);
});

test("classifies Playwright runner configuration failures", () => {
  const result = analyzeJobLog({
    jobName: "visual-tests",
    logText: fixture("playwright-runner-config.log")
  });

  assert.equal(result.type, "playwright-failure");
  assert.equal(result.confidence, "high");
  assert.match(result.relevantLines[0], /Playwright Test did not expect/);
  assert.match(result.next, /trace|browser|project config/i);
});

test("classifies Playwright assertion failures before generic test failures", () => {
  const result = analyzeJobLog({
    jobName: "e2e",
    logText: fixture("playwright-assertion.log")
  });

  assert.equal(result.type, "playwright-failure");
  assert.equal(result.confidence, "high");
  assert.match(result.relevantLines[0], /toHaveURL/);
  assert.match(result.next, /npx playwright test tests\/empty_password_login\.spec\.ts:8 --trace=on/);
});

test("classifies npm dependency resolution failures", () => {
  const result = analyzeJobLog({
    jobName: "install",
    logText: fixture("npm-install.log")
  });

  assert.equal(result.type, "dependency-install");
  assert.match(result.cause, /dependency/i);
});

test("classifies npm audit security failures", () => {
  const result = analyzeJobLog({
    jobName: "test",
    logText: fixture("npm-audit.log")
  });

  assert.equal(result.type, "dependency-security-audit");
  assert.equal(result.severity, "high");
  assert.equal(result.confidence, "high");
  assert.match(result.cause, /security audit/i);
  assert.match(result.next, /npm audit fix/);
  assert.match(result.relevantLines.join("\n"), /GHSA-58qx-3vcg-4xpx/);
  assert.match(result.relevantLines.join("\n"), /1 moderate severity vulnerability/);
});

test("ignores npm install audit summaries when a later failure is decisive", () => {
  const result = analyzeJobLog({
    jobName: "check-generated",
    logText: fixture("generated-file-drift-with-audit-summary.log")
  });

  assert.equal(result.type, "generated-files-outdated");
  assert.match(result.relevantLines[0], /git diff --exit-code|diff --git/);
  assert.notEqual(result.type, "dependency-security-audit");
});

test("does not classify npm install audit advice as the primary failure", () => {
  const result = analyzeJobLog({
    jobName: "e2e",
    logText: fixture("oidc-with-audit-advice.log")
  });

  assert.equal(result.type, "missing-secret-or-env");
  assert.equal(result.context, "GitHub OIDC id-token permission missing");
  assert.match(result.next, /id-token: write/);
  assert.match(result.relevantLines.join("\n"), /npm audit fix/);
  assert.match(result.relevantLines.join("\n"), /Failed to fetch federated token/);
});

test("classifies dependency updates that cannot reach a fixed version", () => {
  const result = analyzeJobLog({
    jobName: "Dependabot",
    logText: fixture("dependency-update-not-possible.log")
  });

  assert.equal(result.type, "dependency-update-not-possible");
  assert.equal(result.severity, "high");
  assert.equal(result.confidence, "high");
  assert.match(result.cause, /cannot resolve a non-vulnerable version/);
  assert.match(result.next, /dependency constraints/);
  assert.match(result.relevantLines.join("\n"), /security_update_not_possible/);
  assert.match(result.relevantLines.join("\n"), /latest-resolvable-version/);
  assert.match(result.relevantLines.join("\n"), /lowest-non-vulnerable-version/);
});

test("classifies pnpm ignored build-script policy failures", () => {
  const result = analyzeJobLog({
    jobName: "build",
    logText: fixture("pnpm-ignored-builds.log")
  });

  assert.equal(result.type, "dependency-install-policy");
  assert.equal(result.context, "pnpm ignored dependency build scripts");
  assert.equal(result.confidence, "medium");
  assert.match(result.next, /pnpm approve-builds/);
  assert.match(result.relevantLines.join("\n"), /ERR_PNPM_IGNORED_BUILDS/);
});

test("classifies pnpm frozen lockfile config mismatches", () => {
  const result = analyzeJobLog({
    jobName: "ci",
    logText: fixture("pnpm-lockfile-config-mismatch.log")
  });

  assert.equal(result.type, "dependency-install-policy");
  assert.equal(result.context, "pnpm frozen lockfile configuration mismatch");
  assert.equal(result.confidence, "high");
  assert.match(result.next, /pnpm install --no-frozen-lockfile/);
  assert.match(result.relevantLines.join("\n"), /ERR_PNPM_LOCKFILE_CONFIG_MISMATCH/);
});

test("classifies Tailwind v4 nesting export failures", () => {
  const result = analyzeJobLog({
    jobName: "test / node 22",
    logText: fixture("tailwind-v4-nesting-export.log")
  });

  assert.equal(result.type, "package-export-error");
  assert.equal(result.context, "Tailwind CSS v4 migration likely");
  assert.equal(result.severity, "high");
  assert.equal(result.confidence, "high");
  assert.match(result.cause, /does not export/);
  assert.match(result.next, /@tailwindcss\/postcss/);
  assert.match(result.relevantLines.join("\n"), /ERR_PACKAGE_PATH_NOT_EXPORTED/);
});

test("classifies commitlint failures and ignores fetched branch noise", () => {
  const result = analyzeJobLog({
    jobName: "lint-commits",
    logText: fixture("commitlint-subject-case.log")
  });
  const relevant = result.relevantLines.join("\n");

  assert.equal(result.type, "commit-message-lint");
  assert.equal(result.severity, "medium");
  assert.equal(result.confidence, "high");
  assert.match(result.next, /conventional commit/);
  assert.match(relevant, /subject must not be sentence-case/);
  assert.doesNotMatch(relevant, /\[new branch\]/);
});

test("classifies repository policy label checks", () => {
  const result = analyzeJobLog({
    jobName: "verify-labels",
    logText: fixture("repository-policy-label.log")
  });

  assert.equal(result.type, "repository-policy-check");
  assert.equal(result.severity, "medium");
  assert.match(result.cause, /repository policy/i);
  assert.match(result.next, /metadata|title|changelog|documentation/i);
  assert.match(result.relevantLines[0], /Every PR must have/);
});

test("classifies changelog policy checks", () => {
  const result = analyzeJobLog({
    jobName: "changelog",
    logText: fixture("changelog-policy.log")
  });

  assert.equal(result.type, "repository-policy-check");
  assert.match(result.relevantLines.join("\n"), /Nothing has been added to CHANGELOG\.md/);
});

test("classifies missing command-line tools", () => {
  const result = analyzeJobLog({
    jobName: "android",
    logText: fixture("missing-command-tool.log")
  });

  assert.equal(result.type, "missing-command-or-tool");
  assert.equal(result.severity, "high");
  assert.match(result.next, /Install or set up/);
  assert.match(result.relevantLines[0], /sdkmanager: command not found/);
});

test("classifies toolchain version mismatches", () => {
  const result = analyzeJobLog({
    jobName: "go",
    logText: fixture("go-toolchain-version.log")
  });

  assert.equal(result.type, "toolchain-version-mismatch");
  assert.equal(result.severity, "high");
  assert.match(result.cause, /toolchain/);
  assert.match(result.relevantLines[0], /requires go >= 1\.25\.0/);
});

test("classifies golangci-lint config version mismatches before generic lint", () => {
  const result = analyzeJobLog({
    jobName: "golangci-lint",
    logText: fixture("golangci-config-version.log")
  });

  assert.equal(result.type, "toolchain-version-mismatch");
  assert.match(result.relevantLines[0], /unsupported version of the configuration/);
});

test("classifies OpenTofu and Terraform validation failures", () => {
  const tofu = analyzeJobLog({
    jobName: "tofu-fmt",
    logText: fixture("opentofu-fmt.log")
  });
  const terraform = analyzeJobLog({
    jobName: "terraform-lint",
    logText: fixture("terraform-lint.log")
  });

  assert.equal(tofu.type, "iac-validation");
  assert.equal(terraform.type, "iac-validation");
  assert.match(tofu.next, /Terraform\/OpenTofu/);
  assert.match(terraform.relevantLines[0], /terraform_unused_declarations/);
});

test("classifies dependency policy audits", () => {
  const result = analyzeJobLog({
    jobName: "vet-dependencies",
    logText: fixture("cargo-vet.log")
  });

  assert.equal(result.type, "dependency-policy-audit");
  assert.equal(result.severity, "high");
  assert.match(result.relevantLines.join("\n"), /Vetting Failed/);
  assert.match(result.next, /audit|exception/);
});

test("classifies security scanner findings", () => {
  const result = analyzeJobLog({
    jobName: "grype",
    logText: fixture("security-scan-high.log")
  });

  assert.equal(result.type, "security-scan-failure");
  assert.equal(result.severity, "high");
  assert.match(result.relevantLines.join("\n"), /BUILD FAILED: Found 12 HIGH/);
});

test("can disable a built-in rule group", () => {
  const result = analyzeJobLog({
    jobName: "grype",
    logText: fixture("security-scan-high.log"),
    ruleOptions: {
      disabledGroups: ["security"]
    }
  });

  assert.equal(result.type, "unknown");
});

test("can enable a specific rule when its group is disabled", () => {
  const result = analyzeJobLog({
    jobName: "grype",
    logText: fixture("security-scan-high.log"),
    ruleOptions: {
      disabledGroups: ["security"],
      enabledRules: ["security-scan-failure"]
    }
  });

  assert.equal(result.type, "security-scan-failure");
});

test("can disable a specific built-in rule by id", () => {
  const result = analyzeJobLog({
    jobName: "upload-artifact",
    logText: fixture("artifact-upload-missing.log"),
    ruleOptions: {
      disabledRules: ["artifact-upload-missing-files"]
    }
  });

  assert.equal(result.type, "unknown");
});

test("can restrict built-in matching to selected rule groups", () => {
  const result = analyzeJobLog({
    jobName: "test",
    logText: fixture("package-export-error.log"),
    ruleOptions: {
      enabledGroups: ["core"]
    }
  });

  assert.equal(result.type, "unknown");
});

test("classifies security findings even when another scan target is clean", () => {
  const result = analyzeJobLog({
    jobName: "trivy",
    logText: `
Run trivy image
No vulnerabilities found
BUILD FAILED: Found 2 HIGH
CVE-2025-1234 HIGH
`
  });

  assert.equal(result.type, "security-scan-failure");
  assert.equal(result.severity, "high");
});

test("does not classify clean security scanner output as a finding", () => {
  const result = analyzeJobLog({
    jobName: "trivy",
    logText: `
Run trivy image
Trivy scan completed
No vulnerabilities found
`
  });

  assert.equal(result.type, "unknown");
});

test("classifies Ruby Bundler dependency resolution failures", () => {
  const result = analyzeJobLog({
    jobName: "rubocop",
    logText: fixture("bundler-resolution.log")
  });

  assert.equal(result.type, "dependency-install");
  assert.match(result.relevantLines[0], /version solving has failed|Gemfile depends/);
});

test("classifies markdownlint failures as lint/typecheck", () => {
  const result = analyzeJobLog({
    jobName: "markdown-check",
    logText: fixture("markdownlint.log")
  });

  assert.equal(result.type, "lint-or-typecheck");
  assert.match(result.relevantLines[0], /MD060/);
});

test("classifies Maven and dotnet build tool failures", () => {
  const maven = analyzeJobLog({
    jobName: "maven",
    logText: fixture("maven-missing-profile.log")
  });
  const dotnet = analyzeJobLog({
    jobName: "dotnet",
    logText: fixture("dotnet-restore.log")
  });

  assert.equal(maven.type, "build-tool-failure");
  assert.equal(dotnet.type, "build-tool-failure");
  assert.match(maven.relevantLines[0], /requested profiles/);
  assert.match(dotnet.relevantLines[0], /MSB3202|Failed to restore project/);
});

test("classifies Docker login credential failures as missing secrets", () => {
  const result = analyzeJobLog({
    jobName: "docker-login",
    logText: fixture("docker-login-credentials.log")
  });

  assert.equal(result.type, "missing-secret-or-env");
  assert.match(result.relevantLines[0], /Username and password required/);
});

test("classifies CodeQL configuration failures", () => {
  const result = analyzeJobLog({
    jobName: "codeql",
    logText: fixture("codeql-configuration.log")
  });

  assert.equal(result.type, "code-scanning-failure");
  assert.match(result.relevantLines[0], /CodeQL job status|Analysis upload status|Uploading failed SARIF/);
});

test("classifies missing artifact upload outputs", () => {
  const result = analyzeJobLog({
    jobName: "upload-artifact",
    logText: fixture("artifact-upload-missing.log")
  });

  assert.equal(result.type, "artifact-upload-missing-files");
  assert.match(result.relevantLines.join("\n"), /No artifacts will be uploaded/);
});

test("prefers test failure over follow-on missing artifact upload output", () => {
  const result = analyzeJobLog({
    jobName: "test-and-upload",
    logText: `
Run npm test
Tests: 1 failed, 12 passed
Expected true
Received false
Run actions/upload-artifact@v4
No files were found with the provided path: ./test-results
No artifacts will be uploaded.
`
  });

  assert.equal(result.type, "test-failure");
  assert.match(result.next, /failing test|assertion/i);
});

test("classifies workflow gate failures", () => {
  const result = analyzeJobLog({
    jobName: "merge-gate",
    logText: fixture("workflow-gate.log")
  });

  assert.equal(result.type, "workflow-gate-failure");
  assert.match(result.next, /upstream failed job/);
});

test("does not treat a generic canceled operation as a workflow gate root cause", () => {
  const result = analyzeJobLog({
    jobName: "build",
    logText: `
Run build
The operation was canceled.
`
  });

  assert.equal(result.type, "unknown");
});

test("classifies pytest notebook failures as test failures", () => {
  const result = analyzeJobLog({
    jobName: "pytest",
    logText: fixture("pytest-notebook.log")
  });

  assert.equal(result.type, "test-failure");
  assert.match(result.relevantLines[0], /Notebook cell execution failed|FAILED/);
});

test("classifies generic package export failures without library context", () => {
  const result = analyzeJobLog({
    jobName: "test",
    logText: fixture("package-export-error.log")
  });

  assert.equal(result.type, "package-export-error");
  assert.equal(result.context, undefined);
  assert.equal(result.severity, "high");
  assert.equal(result.confidence, "high");
  assert.match(result.cause, /does not export/);
  assert.match(result.next, /package exports/);
  assert.doesNotMatch(result.next, /@tailwindcss\/postcss/);
});

test("does not classify package.json path mentions as package export failures", () => {
  const result = analyzeJobLog({
    jobName: "test",
    logText: `
Run npm test
Error reading /home/runner/work/example/example/node_modules/react/package.json
Process completed with exit code 1
`
  });

  assert.notEqual(result.type, "package-export-error");
});

test("classifies missing secret or environment failures", () => {
  const result = analyzeJobLog({
    jobName: "deploy",
    logText: fixture("missing-secret.log")
  });

  assert.equal(result.type, "missing-secret-or-env");
  assert.match(result.next, /secrets/i);
});

test("classifies missing module failures before broad Docker ENOENT matches", () => {
  const result = analyzeJobLog({
    jobName: "test",
    logText: fixture("missing-module.log")
  });

  assert.equal(result.type, "missing-package-or-module");
  assert.equal(result.context, undefined);
  assert.equal(result.severity, "high");
  assert.equal(result.confidence, "high");
  assert.match(result.cause, /package or module/i);
  assert.match(result.next, /dependencies/);
  assert.match(result.relevantLines.join("\n"), /Cannot find module 'left-pad'/);
});

test("classifies bundler module resolution failures", () => {
  const result = analyzeJobLog({
    jobName: "compile",
    logText: fixture("vite-module-resolution.log")
  });

  assert.equal(result.type, "module-resolution-error");
  assert.equal(result.severity, "high");
  assert.match(result.next, /declared in dependencies/);
  assert.match(result.relevantLines[0], /Rolldown failed to resolve import/);
});

test("trims known CLI and dependency-warning noise around missing module failures", () => {
  const result = analyzeJobLog({
    jobName: "test / node 20",
    logText: fixture("missing-module-with-cli-noise.log")
  });
  const relevant = result.relevantLines.join("\n");

  assert.equal(result.type, "missing-package-or-module");
  assert.match(relevant, /Cannot find module 'missing-test-package'/);
  assert.match(relevant, /MODULE_NOT_FOUND/);
  assert.doesNotMatch(relevant, /Browserslist/);
  assert.doesNotMatch(relevant, /update-browserslist-db/);
  assert.doesNotMatch(relevant, /CommonJS Node\.js API is deprecated/);
  assert.doesNotMatch(relevant, /Usage: tailwind-g-watch/);
  assert.doesNotMatch(relevant, /Show help : tailwind-g-watch/);
  assert.doesNotMatch(relevant, /Default Config/);
  assert.doesNotMatch(relevant, /Acquiring 18\.20\.8/);
  assert.doesNotMatch(relevant, /Extracting \.\.\./);
  assert.doesNotMatch(relevant, /\/usr\/bin\/tar/);
  assert.doesNotMatch(relevant, /Adding to the cache/);
});

test("adds Tailwind v4 context to missing PostCSS adapter failures", () => {
  const result = analyzeJobLog({
    jobName: "test / node 18",
    logText: fixture("missing-tailwind-postcss.log")
  });

  assert.equal(result.type, "missing-package-or-module");
  assert.equal(result.context, "Tailwind CSS v4 PostCSS adapter missing or unsupported");
  assert.equal(result.severity, "high");
  assert.equal(result.confidence, "medium");
  assert.match(result.next, /@tailwindcss\/postcss/);
  assert.match(result.next, /Node\.js 20/);
  assert.doesNotMatch(result.type, /docker/);
});

test("classifies npm test runtime errors and filters checkout noise", () => {
  const result = analyzeJobLog({
    jobName: "test",
    logText: fixture("node-error.log")
  });

  assert.equal(result.type, "test-failure");
  assert.match(result.relevantLines.join("\n"), /Intentional OpenAI dogfood failure/);
  assert.doesNotMatch(result.relevantLines.join("\n"), /hint: Using 'master'/);
  assert.doesNotMatch(result.relevantLines.join("\n"), /\[command\]\/usr\/bin\/git/);
});

test("classifies npm network resets as network failures instead of dependency installs", () => {
  const result = analyzeJobLog({
    jobName: "install",
    logText: `
Run npm ci
npm error code ECONNRESET
npm error network aborted while fetching https://registry.npmjs.org/react
`
  });

  assert.equal(result.type, "network-or-registry");
  assert.match(result.next, /retry once/);
});

test("adds coverage-specific context and next action to coverage threshold policy failures", () => {
  const result = analyzeJobLog({
    jobName: "coverage",
    logText: `
Run coverage gate
ERROR failedThreshold: global branch coverage threshold is 80 but actual is 72
`
  });

  assert.equal(result.type, "repository-policy-check");
  assert.equal(result.context, "coverage threshold");
  assert.match(result.next, /coverage report/);
  assert.doesNotMatch(result.next, /metadata|title|changelog/);
});

test("custom rules are not removed by built-in precision guards", () => {
  const result = analyzeJobLog({
    jobName: "custom",
    customRules: [
      {
        type: "artifact-upload-missing-files",
        severity: "high",
        source: "custom",
        patterns: [/CUSTOM_ARTIFACT_GATE/],
        cause: "The project-specific artifact gate failed.",
        next: "Follow the repository artifact gate instructions."
      }
    ],
    logText: `
CUSTOM_ARTIFACT_GATE
Tests: 1 failed, 2 passed
No artifacts will be uploaded.
`
  });

  assert.equal(result.type, "artifact-upload-missing-files");
  assert.equal(result.cause, "The project-specific artifact gate failed.");
});

test("redacts common secrets and custom patterns", () => {
  const text = "token=abc123\nsk-testsecret1234567890\ncustomer@example.com";
  const redacted = redactText(text, ["customer@example.com"]);

  assert.doesNotMatch(redacted, /abc123/);
  assert.doesNotMatch(redacted, /sk-testsecret/);
  assert.doesNotMatch(redacted, /customer@example.com/);
});

test("renders reusable markdown comment marker", () => {
  const analysis = analyzeJobLog({
    jobName: "install",
    logText: fixture("npm-install.log")
  });
  const markdown = renderMarkdown({ analyses: [analysis] });

  assert.match(markdown, /<!-- ci-triage-lite -->/);
  assert.match(markdown, /dependency-install/);
  assert.match(markdown, /Relevant log lines/);
});

test("escapes markdown-sensitive job names and preserves log code fences", () => {
  const markdown = renderMarkdown({
    analyses: [
      {
        jobName: "test [node](20)\n# injected",
        type: "unknown",
        severity: "medium",
        confidence: "low",
        cause: "Unknown.",
        next: "Inspect logs.",
        relevantLines: ["before", "```", "after"]
      },
      {
        jobName: "also *markdown*",
        type: "unknown",
        severity: "medium",
        confidence: "low",
        cause: "Unknown.",
        next: "Inspect logs.",
        relevantLines: ["before", "```", "after"]
      }
    ]
  });

  assert.match(markdown, /### test \\\[node\\\]\\\(20\\\) \\# injected/);
  assert.ok(markdown.includes("- **Also seen in:** also \\*markdown\\*"));
  assert.match(markdown, /````text\nbefore\n```\nafter\n````/);
});

test("deduplicates repeated matrix failures in markdown", () => {
  const node18 = analyzeJobLog({
    jobName: "test / node 18",
    logText: fixture("tailwind-v4-nesting-export.log").replace("Node.js v22.22.2", "Node.js v18.20.8")
  });
  const node22 = analyzeJobLog({
    jobName: "test / node 22",
    logText: fixture("tailwind-v4-nesting-export.log")
  });
  const markdown = renderMarkdown({ analyses: [node18, node22] });

  assert.match(markdown, /### test \/ node 18/);
  assert.match(markdown, /\*\*Type:\*\* package-export-error/);
  assert.match(markdown, /\*\*Context:\*\* Tailwind CSS v4 migration likely/);
  assert.match(markdown, /\*\*Also seen in:\*\* test \/ node 22/);
  assert.doesNotMatch(markdown, /### test \/ node 22/);
});

test("keeps package export failures with different context separate in markdown", () => {
  const generic = analyzeJobLog({
    jobName: "generic",
    logText: fixture("package-export-error.log")
  });
  const tailwind = analyzeJobLog({
    jobName: "tailwind",
    logText: fixture("tailwind-v4-nesting-export.log")
  });
  const markdown = renderMarkdown({ analyses: [generic, tailwind] });

  assert.match(markdown, /### generic/);
  assert.match(markdown, /### tailwind/);
  assert.doesNotMatch(markdown, /\*\*Also seen in:\*\* tailwind/);
});

test("normalizes GitHub log timestamps and ANSI escape sequences", () => {
  const line = "2026-05-20T15:45:44.4767145Z \u001b[36;1mecho \"TimeoutError\"\u001b[0m";
  assert.equal(normalizeLogLine(line), "echo \"TimeoutError\"");
});

test("normalizes gh run view job prefixes and caret-rendered ANSI escapes", () => {
  const line = "nightly-test (2)\tUNKNOWN STEP\t2026-05-20T02:01:15.3533423Z     ^[[2m  - waiting for getByTestId('todo-item')^[[22m";
  assert.equal(normalizeLogLine(line), "- waiting for getByTestId('todo-item')");
});

test("normalizes gh run view job prefixes without timestamps", () => {
  const line = "Dependabot\tUNKNOWN STEP\tError: The updater encountered one or more errors.";
  assert.equal(normalizeLogLine(line), "Error: The updater encountered one or more errors.");
});
