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
