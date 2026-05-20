import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { analyzeJobLog } from "../src/analyze.js";
import { loadConfigRules, normalizeCustomRules, parseConfig } from "../src/config.js";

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

  const rules = await loadConfigRules(root);

  assert.equal(rules.length, 1);
  assert.equal(rules[0].type, "internal-deploy-gate");
  assert.equal(rules[0].severity, "medium");
});
