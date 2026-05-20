import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { analyzeJobLog } from "../src/analyze.js";
import { loadConfig, loadConfigRules, mergeRuleOptions, normalizeCustomRules, parseConfig, parseListInput } from "../src/config.js";

test("parses custom rule configuration", () => {
  const config = parseConfig(`
rules:
  - match: "AcmeQueueTimeout"
    type: acme-queue-timeout
    cause: "The Acme queue timed out."
    next: "Restart the Acme worker and retry the job."
    context: "Acme worker"
    severity: high
`);

  assert.equal(config.rules.length, 1);
  assert.equal(config.rules[0].match, "AcmeQueueTimeout");
  assert.equal(config.rules[0].type, "acme-queue-timeout");
  assert.equal(config.rules[0].context, "Acme worker");
});

test("parses rule group and rule selection configuration", () => {
  const config = parseConfig(`
enabled-groups:
  - core
  - javascript
disabled-groups: security, iac
enabled-rules: [security-scan-failure]
disabled-rules:
  - artifact-upload-missing-files
rules:
  - match: "AcmeQueueTimeout"
    type: acme-queue-timeout
    cause: "The Acme queue timed out."
    next: "Restart the Acme worker."
`);

  assert.deepEqual(config.enabledGroups, ["core", "javascript"]);
  assert.deepEqual(config.disabledGroups, ["security", "iac"]);
  assert.deepEqual(config.enabledRules, ["security-scan-failure"]);
  assert.deepEqual(config.disabledRules, ["artifact-upload-missing-files"]);
  assert.equal(config.rules.length, 1);
});

test("parses comma-separated and inline list inputs", () => {
  assert.deepEqual(parseListInput("core, javascript, playwright"), ["core", "javascript", "playwright"]);
  assert.deepEqual(parseListInput("[security-scan-failure, code-scanning-failure]"), ["security-scan-failure", "code-scanning-failure"]);
  assert.deepEqual(parseListInput(""), []);
});

test("custom rules take priority over core classifications", () => {
  const customRules = normalizeCustomRules(parseConfig(`
rules:
  - match: "Cannot find module 'left-pad'"
    type: project-left-pad-bootstrap
    cause: "Project bootstrap intentionally requires left-pad."
    next: "Install the project bootstrap dependency."
    context: "Project bootstrap"
    severity: high
`).rules);

  const result = analyzeJobLog({
    jobName: "test",
    customRules,
    ruleOptions: {
      enabledGroups: ["core"],
      disabledRules: ["project-left-pad-bootstrap"]
    },
    logText: `
Error: Cannot find module 'left-pad'
Require stack:
- /home/runner/work/example/example/index.js
  code: 'MODULE_NOT_FOUND'
`
  });

  assert.equal(result.type, "project-left-pad-bootstrap");
  assert.equal(result.context, "Project bootstrap");
  assert.equal(result.severity, "high");
  assert.match(result.next, /bootstrap dependency/);
});

test("loads .ci-triage-lite.yml from the workspace", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "ci-triage-lite-config-"));
  await writeFile(path.join(root, ".ci-triage-lite.yml"), `
rules:
  - match: "InternalDeployGate"
    type: internal-deploy-gate
    cause: "The internal deployment gate failed."
    next: "Check the deployment gate dashboard."
`);

  const config = await loadConfig(root);
  const rules = await loadConfigRules(root);

  assert.deepEqual(config.ruleOptions, {
    enabledGroups: [],
    disabledGroups: [],
    enabledRules: [],
    disabledRules: []
  });
  assert.equal(rules.length, 1);
  assert.equal(rules[0].type, "internal-deploy-gate");
  assert.equal(rules[0].severity, "medium");
});

test("loads rule options from .ci-triage-lite.yml", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "ci-triage-lite-config-"));
  await writeFile(path.join(root, ".ci-triage-lite.yml"), `
enabled-groups: core,javascript
disabled-rules:
  - artifact-upload-missing-files
`);

  const config = await loadConfig(root);

  assert.deepEqual(config.customRules, []);
  assert.deepEqual(config.ruleOptions.enabledGroups, ["core", "javascript"]);
  assert.deepEqual(config.ruleOptions.disabledRules, ["artifact-upload-missing-files"]);
});

test("merges rule options from config and action inputs", () => {
  assert.deepEqual(
    mergeRuleOptions(
      { enabledGroups: ["core"], disabledRules: ["artifact-upload-missing-files"] },
      { enabledGroups: ["javascript"], enabledRules: ["security-scan-failure"] }
    ),
    {
      enabledGroups: ["core", "javascript"],
      disabledGroups: [],
      enabledRules: ["security-scan-failure"],
      disabledRules: ["artifact-upload-missing-files"]
    }
  );
});
