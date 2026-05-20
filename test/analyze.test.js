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

test("classifies npm dependency resolution failures", () => {
  const result = analyzeJobLog({
    jobName: "install",
    logText: fixture("npm-install.log")
  });

  assert.equal(result.type, "dependency-install");
  assert.match(result.cause, /dependency/i);
});

test("classifies missing secret or environment failures", () => {
  const result = analyzeJobLog({
    jobName: "deploy",
    logText: fixture("missing-secret.log")
  });

  assert.equal(result.type, "missing-secret-or-env");
  assert.match(result.next, /secrets/i);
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

test("normalizes GitHub log timestamps and ANSI escape sequences", () => {
  const line = "2026-05-20T15:45:44.4767145Z \u001b[36;1mecho \"TimeoutError\"\u001b[0m";
  assert.equal(normalizeLogLine(line), "echo \"TimeoutError\"");
});
