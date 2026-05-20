const DEFAULT_MAX_LINES = 160;

const RULES = [
  {
    id: "javascript-package-export",
    group: "javascript",
    tags: ["node", "package-exports", "module-resolution"],
    type: "package-export-error",
    severity: "high",
    requiredPatterns: [
      /ERR_PACKAGE_PATH_NOT_EXPORTED/i,
      /Package subpath ['"].+['"] is not defined by ["']exports["']/i
    ],
    patterns: [
      /ERR_PACKAGE_PATH_NOT_EXPORTED/i,
      /Package subpath ['"].+['"] is not defined by ["']exports["']/i,
      /node_modules\/(?:@[^/\s]+\/)?[^/\s]+\/package\.json/i
    ],
    cause: "Installed package does not export the imported subpath.",
    next: "Check the import path, package exports, and package version compatibility."
  },
  {
    id: "pnpm-ignored-builds",
    group: "javascript",
    tags: ["pnpm", "install-policy"],
    type: "dependency-install-policy",
    severity: "high",
    patterns: [
      /ERR_PNPM_IGNORED_BUILDS/i,
      /pnpm approve-builds/i
    ],
    context: "pnpm ignored dependency build scripts",
    cause: "pnpm blocked dependency build scripts because they were not approved for CI.",
    next: "Run `pnpm approve-builds` for the flagged packages, commit the resulting pnpm policy metadata, and rerun the frozen CI install."
  },
  {
    id: "pnpm-frozen-lockfile-config-mismatch",
    group: "javascript",
    tags: ["pnpm", "lockfile", "install-policy"],
    type: "dependency-install-policy",
    severity: "high",
    patterns: [
      /ERR_PNPM_LOCKFILE_CONFIG_MISMATCH/i,
      /Cannot proceed with the frozen installation/i,
      /settings\.[A-Za-z0-9_-]+.*doesn't match the value found in the lockfile/i
    ],
    context: "pnpm frozen lockfile configuration mismatch",
    cause: "pnpm frozen install failed because lockfile metadata differs from CI package-manager settings.",
    next: "Run `pnpm install --no-frozen-lockfile` with the same pnpm version used in CI, commit the updated lockfile, and verify `.npmrc` or package-manager settings are aligned."
  },
  {
    id: "yarn-immutable-install",
    group: "javascript",
    tags: ["yarn", "lockfile", "install-policy"],
    type: "dependency-install-policy",
    severity: "high",
    patterns: [
      /YN0028:/i,
      /lockfile would have been modified by this install/i,
      /immutable install/i
    ],
    cause: "Yarn immutable install failed because the lockfile would change in CI.",
    next: "Run Yarn locally with the same version used in CI, commit the updated lockfile, and rerun the immutable install."
  },
  {
    id: "npm-install-failure",
    group: "javascript",
    tags: ["npm", "install"],
    type: "dependency-install",
    severity: "high",
    patterns: [
      /npm ERR!/i,
      /npm error/i,
      /Could not resolve dependency/i,
      /No matching version found/i
    ],
    cause: "npm package installation or dependency resolution failed.",
    next: "Re-run the npm command locally, inspect the lockfile diff, and verify registry/auth configuration."
  },
  {
    id: "pnpm-install-failure",
    group: "javascript",
    tags: ["pnpm", "install"],
    type: "dependency-install",
    severity: "high",
    patterns: [
      /ERR_PNPM_/i
    ],
    cause: "pnpm package installation or dependency resolution failed.",
    next: "Re-run the pnpm command locally with the same pnpm version used in CI, inspect the lockfile diff, and verify registry/auth configuration."
  },
  {
    id: "yarn-install-failure",
    group: "javascript",
    tags: ["yarn", "install"],
    type: "dependency-install",
    severity: "high",
    patterns: [
      /yarn install.*failed/i
    ],
    cause: "Yarn package installation or dependency resolution failed.",
    next: "Re-run the Yarn command locally with the same Yarn version used in CI, inspect the lockfile diff, and verify registry/auth configuration."
  },
  {
    id: "language-dependency-resolution",
    group: "dependency",
    tags: ["bundler", "python", "php", "dependency-resolution"],
    type: "dependency-install",
    severity: "high",
    patterns: [
      /version solving has failed/i,
      /because Gemfile depends on/i,
      /Bundler could not find compatible versions/i,
      /Your requirements could not be resolved to an installable set of packages/i,
      /ResolutionImpossible/i
    ],
    cause: "Package installation or dependency resolution failed.",
    next: "Re-run the package-manager command locally, inspect dependency constraints and lockfile changes, and verify registry/auth configuration."
  },
  {
    id: "dependency-policy-audit",
    group: "dependency-policy",
    tags: ["supply-chain", "cargo", "audit"],
    type: "dependency-policy-audit",
    severity: "high",
    minHits: 2,
    patterns: [
      /cargo vet --locked/i,
      /Vetting Failed/i,
      /\d+ unvetted dependenc/i,
      /missing \["safe-to-(?:run|deploy)"\]/i,
      /cargo-deny/i,
      /Check deny bans/i,
      /\b(?:banned|denied|unmaintained|unsound|vulnerab(?:ility|ilities?))\b/i
    ],
    cause: "A dependency policy or supply-chain audit rejected one or more dependencies.",
    next: "Review the dependency audit output, add or update the required audit/exception metadata, or change the dependency before rerunning CI."
  },
  {
    id: "npm-audit-vulnerability",
    group: "security",
    tags: ["npm", "audit", "dependency-security"],
    type: "dependency-security-audit",
    severity: "high",
    minHits: 2,
    patterns: [
      /# npm audit report/i,
      /Severity:\s+(low|moderate|high|critical)/i,
      /https:\/\/github\.com\/advisories\/GHSA-/i,
      /\d+\s+(low|moderate|high|critical)\s+severity vulnerabilit/i
    ],
    cause: "A dependency security audit found one or more vulnerable packages.",
    next: "Review the advisory, update the affected dependency or lockfile with `npm audit fix` when appropriate, and rerun dependency and test checks."
  },
  {
    id: "dependency-update-not-possible",
    group: "dependency-policy",
    tags: ["dependabot", "security-update", "dependency-resolution"],
    type: "dependency-update-not-possible",
    severity: "high",
    patterns: [
      /security_update_not_possible|update_not_possible/i,
      /latest possible version .* can be installed/i,
      /earliest fixed version/i,
      /latest-resolvable-version/i,
      /lowest-non-vulnerable-version/i,
      /Error running package manager command:.*\b(?:npm|pnpm|yarn)\b.*\bupdate\b/i
    ],
    cause: "A dependency update cannot resolve a non-vulnerable version with the current dependency constraints.",
    next: "Review the dependency constraints, lockfile, and transitive dependency path; update or replace the blocking package before rerunning the security update."
  },
  {
    id: "generic-test-failure",
    group: "core",
    tags: ["test"],
    type: "test-failure",
    severity: "high",
    patterns: [
      /npm test/i,
      /FAIL\s+[\w./-]+/i,
      /failed tests?/i,
      /AssertionError/i,
      /Traceback \(most recent call last\)/i,
      /Notebook cell execution failed/i,
      /short test summary info/i,
      /\bFAILED\s+[\w./:-]+/,
      /\d+\s+failed,\s+\d+\s+passed/i,
      /^Error: .+/m,
      /Expected .* Received/i,
      /Tests:\s+\d+\s+failed/i
    ],
    cause: "One or more automated tests failed.",
    next: "Run the named failing test locally, inspect the assertion output, and confirm whether the product behavior or test expectation changed."
  },
  {
    id: "playwright-test-failure",
    group: "playwright",
    tags: ["playwright", "browser-test"],
    type: "playwright-failure",
    severity: "high",
    patterns: [
      /@playwright\/test/i,
      /Playwright Test did not expect test\.describe\(\) to be called here/i,
      /No tests found/i,
      /TimeoutError:.*locator/i,
      /expect\(.*\)\.(?:toHaveURL|toBeVisible|toHaveCount|toContainText)/i,
      /strict mode violation/i,
      /locator\.(?:click|fill): Test timeout/i,
      /npx playwright show-trace/i,
      /browserType\.launch/i,
      /playwright test/i
    ],
    cause: "A Playwright browser test failed or timed out.",
    next: "Open the trace/video if available, check selector stability, and reproduce with the same browser/project config."
  },
  {
    id: "missing-secret-or-env",
    group: "core",
    tags: ["secret", "environment"],
    type: "missing-secret-or-env",
    severity: "high",
    patterns: [
      /Missing required.*(env|secret|environment)/i,
      /process\.env\.[A-Z0-9_]+.*undefined/i,
      /The.*secret.*was not found/i,
      /Environment variable .* is required/i,
      /Failed to fetch federated token from GitHub/i,
      /write permissions to id-token/i,
      /auth-type.*correct/i,
      /Username and password required/i,
      /input must be set to a non-empty string/i,
      /ensure it is available in this workflow context/i
    ],
    cause: "A required secret or environment variable appears to be missing.",
    next: "Check repository/environment secrets and confirm the workflow exposes the variable to the failing step."
  },
  {
    id: "commit-message-lint",
    group: "repo-policy",
    tags: ["commitlint", "repository-policy"],
    type: "commit-message-lint",
    severity: "medium",
    patterns: [
      /commitlint/i,
      /subject must not be .* \[subject-case\]/i,
      /found \d+ problems?, \d+ warnings?/i,
      /conventional-changelog\/commitlint/i
    ],
    cause: "One or more commit messages do not satisfy the repository's commitlint rules.",
    next: "Rewrite the flagged commit subject or body to match the repository's conventional commit rules, then rerun the commit lint job."
  },
  {
    id: "repository-policy-check",
    group: "repo-policy",
    tags: ["repository-policy"],
    type: "repository-policy-check",
    severity: "medium",
    patterns: [
      /Every PR must have/i,
      /Did not find a backport label/i,
      /Validate PR Title/i,
      /subjectPatternError/i,
      /The PR title must/i,
      /Nothing has been added to CHANGELOG\.md/i,
      /Changelog differences:/i,
      /BLOCK \[[^\]]+\]/i,
      /does not have sufficient net approvals/i,
      /Missing approvals from:/i,
      /Approval threshold:/i,
      /Scope Guard.*drift/i,
      /Modo --strict: bloqueando/i,
      /controller\(s\) .*declarados/i,
      /Empty issue, please add at least one/i,
      /failedThreshold/i,
      /coverage.*threshold/i
    ],
    cause: "A repository policy check failed before or outside the main test suite.",
    next: "Update the PR metadata, title, changelog, documentation, or policy-specific file requested by the failing check, then rerun CI."
  },
  {
    id: "missing-package-or-module",
    group: "javascript",
    tags: ["node", "module-resolution", "missing-package"],
    type: "missing-package-or-module",
    severity: "high",
    patterns: [
      /Cannot find module ['"][^'"]+['"]/i,
      /Cannot find package ['"][^'"]+['"]/i,
      /Error \[ERR_MODULE_NOT_FOUND\]/i,
      /MODULE_NOT_FOUND/i,
      /Require stack:/i,
      /Install (?:@[^/\s]+\/)?[A-Za-z0-9._-]+(?:\/[A-Za-z0-9._-]+)?/i
    ],
    cause: "A required package or module is missing from the runtime environment.",
    next: "Check that the package is declared in dependencies, installed in CI, and compatible with the job runtime."
  },
  {
    id: "missing-command-or-tool",
    group: "core",
    tags: ["tooling", "path"],
    type: "missing-command-or-tool",
    severity: "high",
    patterns: [
      /(?:line \d+:\s*)?[A-Za-z0-9._/-]+:\s+command not found/i,
      /command not found:\s+[A-Za-z0-9._/-]+/i,
      /No results matching query were found for .+/i,
      /executable file not found in \$?PATH/i,
      /Unable to locate executable file:/i
    ],
    cause: "The CI job expected a command-line tool that was not available on the runner.",
    next: "Install or set up the missing tool before the failing step, verify PATH changes, and pin the setup action or tool version when needed."
  },
  {
    id: "module-resolution-error",
    group: "javascript",
    tags: ["bundler", "module-resolution"],
    type: "module-resolution-error",
    severity: "high",
    patterns: [
      /failed to resolve import/i,
      /Rolldown failed to resolve import/i,
      /Could not resolve ['"][^'"]+['"]/i,
      /Module not found:.*(?:Can't|Cannot) resolve/i,
      /Cannot resolve module/i
    ],
    cause: "The bundler or runtime could not resolve an imported module path.",
    next: "Check that the imported package or file exists, is declared in dependencies, and matches the bundler's module resolution settings."
  },
  {
    id: "toolchain-version-mismatch",
    group: "core",
    tags: ["toolchain", "version"],
    type: "toolchain-version-mismatch",
    severity: "high",
    patterns: [
      /go\.mod requires go >= .+ \(running go .+\)/i,
      /requires go >= .+ running go/i,
      /unsupported version of the configuration/i,
      /Unsupported class file major version/i,
      /The current .+ version .+ is not supported/i,
      /requires .+ version .+ or (?:later|newer)/i
    ],
    cause: "The job is running with a toolchain or configuration version that is incompatible with the project.",
    next: "Align the CI setup version with the project metadata, lockfile, or tool config before rerunning the failing job."
  },
  {
    id: "generated-files-outdated",
    group: "repo-policy",
    tags: ["generated-files", "repository-policy"],
    type: "generated-files-outdated",
    severity: "medium",
    minHits: 2,
    patterns: [
      /git diff --exit-code/i,
      /^diff --git a\//m,
      /Please do NOT modify this file/i,
      /public\/mockServiceWorker\.js/i
    ],
    cause: "A generated file changed after running the repository's generation step.",
    next: "Run the generation command locally, review the generated diff, commit the updated generated files, and rerun CI."
  },
  {
    id: "build-tool-failure",
    group: "build-tools",
    tags: ["maven", "gradle", "dotnet", "build"],
    type: "build-tool-failure",
    severity: "high",
    patterns: [
      /FAILURE: Build failed with an exception/i,
      /BUILD FAILED in .+/i,
      /Failed to execute goal/i,
      /\[ERROR\] The requested profiles .+ do not exist/i,
      /MissingProfilesException/i,
      /error MSB\d{4}/i,
      /Failed to restore project/i
    ],
    cause: "A language build tool failed during build, restore, or project configuration.",
    next: "Run the same build command locally, inspect the first build-tool diagnostic, and fix the project configuration, missing file, or failing build task."
  },
  {
    id: "code-scanning-failure",
    group: "security",
    tags: ["codeql", "code-scanning"],
    type: "code-scanning-failure",
    severity: "medium",
    patterns: [
      /CodeQL job status was configuration error/i,
      /Analysis upload status is failed/i,
      /Uploading failed SARIF file/i,
      /codeql-failed-run\.sarif/i
    ],
    cause: "A code scanning analysis job failed because the scanner or analysis configuration did not complete successfully.",
    next: "Inspect the CodeQL or scanner diagnostic output, fix the analysis configuration or extractor failure, and rerun the code scanning job."
  },
  {
    id: "artifact-upload-missing-files",
    group: "core",
    tags: ["artifact", "upload"],
    type: "artifact-upload-missing-files",
    severity: "medium",
    patterns: [
      /No files were found with the provided path/i,
      /No artifacts will be uploaded/i,
      /Multiple search paths detected/i,
      /Path does not exist:/
    ],
    cause: "An artifact upload step could not find the expected report or output files.",
    next: "Check whether the earlier build/test step produced the expected files and update the artifact path or generation step before rerunning CI."
  },
  {
    id: "workflow-gate-failure",
    group: "core",
    tags: ["workflow", "gate"],
    type: "workflow-gate-failure",
    severity: "medium",
    patterns: [
      /Some of the required to succeed jobs failed/i,
      /required .* jobs failed/i
    ],
    cause: "A workflow gate failed because one or more upstream required jobs failed.",
    next: "Open the upstream failed job named by the gate before changing code."
  },
  {
    id: "iac-validation",
    group: "iac",
    tags: ["terraform", "opentofu", "tflint"],
    type: "iac-validation",
    severity: "medium",
    patterns: [
      /Terraform exited with code \d+/i,
      /OpenTofu exited with code \d+/i,
      /Failure during .*\/(?:tofu|terraform) call : exited with code \d+/i,
      /\b(?:terraform|tofu) fmt\b.*(?:-check|-diff)/i,
      /terraform_unused_declarations/i,
      /\btflint\b/i
    ],
    cause: "Infrastructure-as-code formatting, linting, or validation failed.",
    next: "Run the same Terraform/OpenTofu lint, fmt, or validation command locally, review the reported file or diff, and commit the corrected IaC changes."
  },
  {
    id: "docker-build",
    group: "docker",
    tags: ["docker", "build"],
    type: "docker-build",
    severity: "medium",
    patterns: [
      /docker build/i,
      /failed to solve/i,
      /executor failed running/i,
      /COPY failed/i,
      /no such file or directory/i
    ],
    cause: "Docker build or image setup failed.",
    next: "Check Dockerfile paths, build context, base image availability, and the exact failing layer."
  },
  {
    id: "security-scan-failure",
    group: "security",
    tags: ["trivy", "grype", "snyk", "vulnerability"],
    type: "security-scan-failure",
    severity: "high",
    minHits: 2,
    requiredPatterns: [
      /BUILD FAILED: Found \d+ (?:LOW|MEDIUM|HIGH|CRITICAL)/i,
      /\d+\s+(?:LOW|MEDIUM|HIGH|CRITICAL)\b/i,
      /\bCVE-\d{4}-\d+\b/i,
      /(?:[1-9]\d*)\s+vulnerabilit(?:y|ies) (?:found|detected)/i
    ],
    patterns: [
      /BUILD FAILED: Found \d+ (?:LOW|MEDIUM|HIGH|CRITICAL)/i,
      /\b(?:Grype|Trivy|Snyk)\b/i,
      /\d+\s+(?:LOW|MEDIUM|HIGH|CRITICAL)\b/i,
      /\bCVE-\d{4}-\d+\b/i,
      /vulnerabilit(?:y|ies) (?:found|detected)/i
    ],
    excludePatterns: [
      /No vulnerabilit(?:y|ies) found/i,
      /0 vulnerabilit(?:y|ies) found/i,
      /No (?:OS package|language-specific|application dependency )?vulnerabilit(?:y|ies) detected/i
    ],
    cause: "A security scanner found vulnerabilities or policy-blocking findings.",
    next: "Review the scanner report, update or suppress affected packages/images according to repository policy, and rerun the scan."
  },
  {
    id: "lint-or-typecheck",
    group: "core",
    tags: ["lint", "typecheck"],
    type: "lint-or-typecheck",
    severity: "medium",
    patterns: [
      /eslint/i,
      /prettier/i,
      /rubocop/i,
      /markdownlint/i,
      /error MD\d{3}\//i,
      /golangci-lint/i,
      /ruff (?:format|check)/i,
      /\bmypy\b/i,
      /SonarScanner execution/i,
      /tsc .* exited/i,
      /Type .* is not assignable/i,
      /TS\d{4}/
    ],
    cause: "Linting, formatting, or type checking failed.",
    next: "Run the same lint/typecheck command locally and fix the first reported diagnostic before re-running CI."
  },
  {
    id: "network-or-registry",
    group: "core",
    tags: ["network", "registry"],
    type: "network-or-registry",
    severity: "medium",
    patterns: [
      /ETIMEDOUT/i,
      /ECONNRESET/i,
      /ENOTFOUND/i,
      /rate limit/i,
      /503 Service Unavailable/i
    ],
    cause: "The job likely hit a network, registry, or external-service failure.",
    next: "Check whether the dependency endpoint is healthy, then retry once before changing code."
  }
];

const NOISE = [
  /##\[group\]/,
  /##\[endgroup\]/,
  /^Run /,
  /^echo /,
  /^exit \d+/,
  /^hint:/,
  /^shell:/,
  /^env:/,
  /^\[command\]\/usr\/bin\/git/,
  /^git version /,
  /^Initialized empty Git repository/,
  /^From https:\/\/github.com\//,
  /^\s*\* \[new (?:branch|tag|ref)\]\s+/,
  /^HEAD is now at /,
  /^Note: switching to /,
  /^You are in 'detached HEAD' state/,
  /^If you want to create a new branch/,
  /^Or undo this operation with:/,
  /^Turn off this advice by setting/,
  /^npx update-browserslist-db@latest$/,
  /^Why you should do it regularly:/,
  /^Browserslist: caniuse-lite is outdated/i,
  /^The CommonJS Node\.js API is deprecated/i,
  /^See https:\/\/stylelint\.io\/migration-guide\/to-16/i,
  /^Usage: tailwind-g-watch\b/,
  /^Show help : tailwind-g-watch -h$/,
  /^Default Config : .*\/tailwind\.config\.js$/,
  /^Acquiring \d+(?:\.\d+){0,2} - .+ from https:\/\/github\.com\/actions\/node-versions\//,
  /^Extracting \.\.\.$/,
  /^\[command\]\/usr\/bin\/tar\b/,
  /^Adding to the cache \.\.\.$/,
  /^Found in cache @ /,
  /^\(Use `node --trace-deprecation \.\.\.` to show where the warning was created\)/,
  /^\(node:\d+\) \[DEP\d+\] DeprecationWarning:/,
  /^node: v\d+/,
  /^npm: \d+/,
  /^yarn: \d+/,
  /^run `npm fund` for details$/,
  /^🤖 ~ starting update ~/,
  /^🤖 ~ Failed to parse GITHUB_REGISTRIES_PROXY/,
  /^🤖 ~ finished:/,
  /^Fetching job details$/,
  /^Pulling image ghcr\.io\/dependabot\//,
  /^Pulled image ghcr\.io\/dependabot\//,
  /^(Created|Started) (proxy )?container[: ]/,
  /^Successfully sent metric /,
  /^updater \| Updating certificates/,
  /^updater \| rehash: warning:/,
  /^updater \| \d+ added, \d+ removed; done\.$/,
  /^updater \| Running hooks /,
  /^updater \| fetch_files command /,
  /^updater \| \d{4}\/\d{2}\/\d{2} .* INFO <job_\d+> (Started process PID|Process PID|Total execution time|Starting job processing|Job definition:|Requirements to unlock|Requirements update strategy|Finished job processing)/,
  /^updater \| \d{4}\/\d{2}\/\d{2} .* INFO Results:/,
  /^proxy \| /,
  /^\d{4}\/\d{2}\/\d{2} .* \* authenticating git server request/,
  /^Progress: resolved /,
  /^Failure running container /,
  /^Cleaned up container /,
  /^Cleaning up orphan processes$/,
  /Download action repository/i,
  /Post job cleanup/i
];

const ANSI_PATTERN = /[\u001B\u009B][[\]()#;?]*(?:(?:(?:[a-zA-Z\d]*(?:;[a-zA-Z\d]*)*)?\u0007)|(?:(?:\d{1,4}(?:;\d{0,4})*)?[\dA-PR-TZcf-nq-uy=><~]))/g;
const CARET_ANSI_PATTERN = /\^\[\[[0-9;]*[A-Za-z]/g;
const GH_CLI_LOG_PREFIX_PATTERN = /^[^\t\r\n]+\t[^\t\r\n]+(?:\t\uFEFF?|\s*$)/;
const GITHUB_TIMESTAMP_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d+Z\s+/;
const TYPE_PRIORITY = new Map([
  ["package-export-error", 40],
  ["dependency-install-policy", 40],
  ["dependency-update-not-possible", 40],
  ["dependency-policy-audit", 40],
  ["playwright-failure", 35],
  ["module-resolution-error", 35],
  ["generated-files-outdated", 35],
  ["commit-message-lint", 35],
  ["repository-policy-check", 35],
  ["toolchain-version-mismatch", 38],
  ["missing-command-or-tool", 34],
  ["build-tool-failure", 34],
  ["code-scanning-failure", 34],
  ["docker-build", 34],
  ["iac-validation", 35],
  ["security-scan-failure", 35],
  ["missing-package-or-module", 37],
  ["missing-secret-or-env", 30],
  ["artifact-upload-missing-files", 25],
  ["workflow-gate-failure", 24],
  ["network-or-registry", 32],
  ["dependency-security-audit", 30],
  ["dependency-install", 20],
  ["lint-or-typecheck", 20],
  ["test-failure", 10]
]);

function toSelectionSet(values = []) {
  return new Set(values.map((value) => String(value).trim()).filter(Boolean));
}

function normalizeRuleOptions(options = {}) {
  return {
    enabledGroups: toSelectionSet(options.enabledGroups),
    disabledGroups: toSelectionSet(options.disabledGroups),
    enabledRules: toSelectionSet(options.enabledRules),
    disabledRules: toSelectionSet(options.disabledRules)
  };
}

function ruleIdentityMatches(selection, rule) {
  return selection.has(rule.id) || selection.has(rule.type);
}

function isRuleEnabled(rule, options) {
  if (rule.source === "custom") return true;
  if (ruleIdentityMatches(options.disabledRules, rule)) return false;
  if (ruleIdentityMatches(options.enabledRules, rule)) return true;
  if (options.disabledGroups.has(rule.group)) return false;
  if (options.enabledGroups.size > 0) return options.enabledGroups.has(rule.group);
  return true;
}

export function normalizeLogLine(line) {
  return line
    .replace(ANSI_PATTERN, "")
    .replace(CARET_ANSI_PATTERN, "")
    .replace(GH_CLI_LOG_PREFIX_PATTERN, "")
    .replace(GITHUB_TIMESTAMP_PATTERN, "")
    .trimEnd();
}

export function redactText(text, patterns = []) {
  let redacted = text;
  for (const pattern of patterns) {
    if (!pattern.trim()) continue;
    try {
      redacted = redacted.replace(new RegExp(pattern, "g"), "[redacted]");
    } catch {
      redacted = redacted.replaceAll(pattern, "[redacted]");
    }
  }
  redacted = redacted.replace(/(ghp|github_pat|sk-[A-Za-z0-9_-]{8,})[A-Za-z0-9_-]*/g, "[redacted]");
  redacted = redacted.replace(/(token|password|secret|api[_-]?key)=([^\s]+)/gi, "$1=[redacted]");
  return redacted;
}

export function extractRelevantLines(logText, maxLines = DEFAULT_MAX_LINES) {
  const lines = logText.split(/\r?\n/).map(normalizeLogLine);
  const scored = [];

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (!line.trim()) continue;

    let score = 0;
    if (/error|failed|fatal|exception|traceback|assertion|timeout/i.test(line)) score += 4;
    if (/npm ERR!|npm error|ERR_PNPM|FAIL |TimeoutError|TS\d{4}|failed to solve/i.test(line)) score += 5;
    if (/Failed to fetch federated token from GitHub|write permissions to id-token|auth-type.*correct|Username and password required|input must be set to a non-empty string|ensure it is available in this workflow context/i.test(line)) score += 6;
    if (/ERR_PNPM_IGNORED_BUILDS|pnpm approve-builds|ERR_PNPM_LOCKFILE_CONFIG_MISMATCH|Cannot proceed with the frozen installation|settings\.[A-Za-z0-9_-]+.*doesn't match/i.test(line)) score += 6;
    if (/commitlint|subject must not be .* \[subject-case\]|found \d+ problems?, \d+ warnings?|conventional-changelog\/commitlint/i.test(line)) score += 6;
    if (/# npm audit report|Severity:\s+(low|moderate|high|critical)|github\.com\/advisories\/GHSA-|severity vulnerabilit|npm audit fix/i.test(line)) score += 5;
    if (/failed to resolve import|Rolldown failed to resolve import|Module not found:.*(?:Can't|Cannot) resolve|Cannot resolve module/i.test(line)) score += 6;
    if (/git diff --exit-code|^diff --git a\/|Please do NOT modify this file|public\/mockServiceWorker\.js/i.test(line)) score += 5;
    if (/security_update_not_possible|update_not_possible|latest possible version|earliest fixed version|latest-resolvable-version|lowest-non-vulnerable-version|Error running package manager command/i.test(line)) score += 5;
    if (/Cannot find module|Cannot find package|ERR_MODULE_NOT_FOUND|MODULE_NOT_FOUND|Require stack:/i.test(line)) score += 5;
    if (/version solving has failed|because Gemfile depends on|Bundler could not find compatible versions|Your requirements could not be resolved|ResolutionImpossible/i.test(line)) score += 6;
    if (/cargo vet --locked|Vetting Failed|\d+ unvetted dependenc|missing \["safe-to-(?:run|deploy)"\]|cargo-deny|Check deny bans/i.test(line)) score += 6;
    if (/Every PR must have|Did not find a backport label|Validate PR Title|subjectPatternError|Nothing has been added to CHANGELOG\.md|BLOCK \[[^\]]+\]|does not have sufficient net approvals|Missing approvals from:|Approval threshold:|Scope Guard.*drift|Modo --strict: bloqueando|controller\(s\) .*declarados|Empty issue, please add at least one|failedThreshold|coverage.*threshold/i.test(line)) score += 6;
    if (/(?:line \d+:\s*)?[A-Za-z0-9._/-]+:\s+command not found|No results matching query were found for|executable file not found in \$?PATH|Unable to locate executable file:/i.test(line)) score += 6;
    if (/go\.mod requires go >=|unsupported version of the configuration|Unsupported class file major version|requires .+ version .+ or (?:later|newer)/i.test(line)) score += 6;
    if (/FAILURE: Build failed with an exception|BUILD FAILED in|Failed to execute goal|\[ERROR\] The requested profiles|MissingProfilesException|error MSB\d{4}|Failed to restore project/i.test(line)) score += 6;
    if (/CodeQL job status was configuration error|Analysis upload status is failed|Uploading failed SARIF file|codeql-failed-run\.sarif/i.test(line)) score += 6;
    if (/No files were found with the provided path|No artifacts will be uploaded|Multiple search paths detected|Path does not exist:/i.test(line)) score += 5;
    if (/Some of the required to succeed jobs failed|required .* jobs failed/i.test(line)) score += 5;
    if (/Terraform exited with code|OpenTofu exited with code|Failure during .*\/(?:tofu|terraform) call|\b(?:terraform|tofu) fmt\b.*(?:-check|-diff)|terraform_unused_declarations|\btflint\b/i.test(line)) score += 6;
    if (/BUILD FAILED: Found \d+ (?:LOW|MEDIUM|HIGH|CRITICAL)|\b(?:Grype|Trivy|Snyk)\b|\bCVE-\d{4}-\d+\b|vulnerabilit(?:y|ies) (?:found|detected)/i.test(line)) score += 6;
    if (/rubocop|markdownlint|error MD\d{3}\/|golangci-lint|ruff (?:format|check)|\bmypy\b|SonarScanner execution/i.test(line)) score += 5;
    if (/Traceback \(most recent call last\)|Notebook cell execution failed|short test summary info|\d+\s+failed,\s+\d+\s+passed/i.test(line) || /\bFAILED\s+[\w./:-]+/.test(line)) score += 6;
    if (/warning|deprecated/i.test(line)) score += 1;
    if (NOISE.some((pattern) => pattern.test(line.trim()))) score -= 4;

    if (score > 0) {
      const start = Math.max(0, index - 2);
      const end = Math.min(lines.length, index + 3);
      for (let cursor = start; cursor < end; cursor += 1) {
        scored.push({ index: cursor, line: lines[cursor], score: Math.max(1, score - Math.abs(cursor - index)) });
      }
    }
  }

  const seen = new Set();
  const selected = [];
  for (const entry of scored.sort((a, b) => b.score - a.score || a.index - b.index)) {
    if (seen.has(entry.index)) continue;
    seen.add(entry.index);
    const trimmed = entry.line.slice(0, 500);
    if (trimmed.trim() && !NOISE.some((pattern) => pattern.test(trimmed.trim()))) {
      selected.push({ index: entry.index, line: trimmed });
    }
    if (selected.length >= maxLines) break;
  }

  const relevant = selected.sort((a, b) => a.index - b.index).map((entry) => entry.line);

  if (relevant.length === 0) {
    return lines.filter((line) => line.trim()).slice(-Math.min(maxLines, 40));
  }

  return relevant;
}

export function classifyFailure(lines, customRules = [], ruleOptions = {}) {
  const text = lines.join("\n");
  const matches = [];
  const options = normalizeRuleOptions(ruleOptions);

  for (const rule of [...customRules, ...RULES]) {
    if (!isRuleEnabled(rule, options)) continue;
    const hasRequiredEvidence = !rule.requiredPatterns || rule.requiredPatterns.some((pattern) => pattern.test(text));
    if (!hasRequiredEvidence) continue;
    if (rule.excludePatterns?.some((pattern) => pattern.test(text)) && !rule.requiredPatterns) continue;
    const hitCount = rule.patterns.filter((pattern) => pattern.test(text)).length;
    if (hitCount >= (rule.minHits || 1)) {
      matches.push({ ...rule, hitCount });
    }
  }

  const filteredMatches = matches.filter((match) => {
    if (match.source === "custom") return true;

    if (
      match.type === "artifact-upload-missing-files"
      && matches.some((candidate) => candidate.type === "test-failure" || candidate.type === "playwright-failure")
    ) {
      return false;
    }

    if (
      match.type === "dependency-install"
      && matches.some((candidate) => candidate.type === "network-or-registry")
      && /\b(?:ECONNRESET|ETIMEDOUT|ENOTFOUND|503 Service Unavailable)\b/i.test(text)
    ) {
      return false;
    }

    return true;
  });

  filteredMatches.sort((a, b) => {
    if (a.source === "custom" && b.source !== "custom") return -1;
    if (a.source !== "custom" && b.source === "custom") return 1;
    if (a.hitCount === b.hitCount) {
      return (TYPE_PRIORITY.get(b.type) || 0) - (TYPE_PRIORITY.get(a.type) || 0);
    }
    return b.hitCount - a.hitCount;
  });

  if (filteredMatches.length === 0) {
    return {
      type: "unknown",
      severity: "medium",
      cause: "The failure did not match a known deterministic pattern.",
      next: "Inspect the relevant log lines and reproduce the failing command locally.",
      confidence: "low"
    };
  }

  const best = filteredMatches[0];
  const classification = {
    type: best.type,
    severity: best.severity,
    context: best.context,
    cause: best.cause,
    next: best.next,
    confidence: best.hitCount >= 2 ? "high" : "medium"
  };

  return applyContextHints(classification, text);
}

function applyContextHints(classification, text) {
  if (
    classification.type === "dependency-install-policy"
    && /ERR_PNPM_IGNORED_BUILDS/i.test(text)
  ) {
    return {
      ...classification,
      context: "pnpm ignored dependency build scripts",
      next: "Run `pnpm approve-builds` for the flagged packages, commit the resulting pnpm policy metadata, and rerun the frozen CI install."
    };
  }

  if (
    classification.type === "dependency-install-policy"
    && /ERR_PNPM_LOCKFILE_CONFIG_MISMATCH|settings\.[A-Za-z0-9_-]+.*doesn't match the value found in the lockfile/i.test(text)
  ) {
    return {
      ...classification,
      context: "pnpm frozen lockfile configuration mismatch",
      next: "Run `pnpm install --no-frozen-lockfile` with the same pnpm version used in CI, commit the updated lockfile, and verify `.npmrc` or package-manager settings are aligned."
    };
  }

  if (
    classification.type === "missing-secret-or-env"
    && /Failed to fetch federated token from GitHub|write permissions to id-token/i.test(text)
  ) {
    return {
      ...classification,
      context: "GitHub OIDC id-token permission missing",
      next: "Add `permissions: id-token: write` to the workflow or job that performs OIDC login, then rerun the failing job."
    };
  }

  if (
    classification.type === "missing-package-or-module"
    && /@tailwindcss\/postcss/i.test(text)
    && /Tailwind CSS v4/i.test(text)
  ) {
    return {
      ...classification,
      context: "Tailwind CSS v4 PostCSS adapter missing or unsupported",
      next: "Install `@tailwindcss/postcss` for Tailwind CSS v4 builds and verify the CI job uses a supported Node.js version, typically Node.js 20 or newer."
    };
  }

  if (
    classification.type === "package-export-error"
    && /ERR_PACKAGE_PATH_NOT_EXPORTED/i.test(text)
    && /Package subpath ['"]\.\/nesting\/index\.js['"] is not defined by ["']exports["']/i.test(text)
    && /node_modules\/tailwindcss\/package\.json/i.test(text)
  ) {
    return {
      ...classification,
      context: "Tailwind CSS v4 migration likely",
      next: "Check the import path, package exports, and package version compatibility. For Tailwind CSS v4, replace the v3 `tailwindcss/nesting/index.js` import and PostCSS wiring with `@tailwindcss/postcss`, or pin Tailwind CSS v3 until the migration is complete."
    };
  }

  if (
    classification.type === "repository-policy-check"
    && /coverage.*threshold|failedThreshold/i.test(text)
  ) {
    return {
      ...classification,
      context: "coverage threshold",
      next: "Open the coverage report, identify the files or lines below threshold, and add tests or adjust the repository coverage policy before rerunning CI."
    };
  }

  return classification;
}

function extractFirstTestLocation(lines) {
  const text = lines.join("\n");
  const match = text.match(/([\w./-]+\.(?:spec|test)\.[cm]?[jt]sx?):(\d+)(?::\d+)?/);
  if (!match) return "";
  return `${match[1]}:${match[2]}`;
}

function buildNextAction(classification, lines) {
  const testLocation = extractFirstTestLocation(lines);
  if (classification.type === "playwright-failure" && testLocation) {
    return `Reproduce with \`npx playwright test ${testLocation} --trace=on\`, then inspect the trace and selector state.`;
  }

  if (classification.type === "test-failure" && testLocation) {
    return `Run the focused test around \`${testLocation}\`, inspect the assertion output, and confirm whether behavior or expectations changed.`;
  }

  return classification.next;
}

const PRIMARY_EVIDENCE_PATTERNS = {
  "commit-message-lint": [
    /commitlint/i,
    /subject must not be .* \[subject-case\]/i,
    /found \d+ problems?, \d+ warnings?/i,
    /conventional-changelog\/commitlint/i
  ],
  "repository-policy-check": [
    /Every PR must have/i,
    /Did not find a backport label/i,
    /Validate PR Title/i,
    /subjectPatternError/i,
    /The PR title must/i,
    /Nothing has been added to CHANGELOG\.md/i,
    /Changelog differences:/i,
    /BLOCK \[[^\]]+\]/i,
    /does not have sufficient net approvals/i,
    /Missing approvals from:/i,
    /Approval threshold:/i,
    /Scope Guard.*drift/i,
    /Modo --strict: bloqueando/i,
    /controller\(s\) .*declarados/i,
    /Empty issue, please add at least one/i,
    /failedThreshold/i,
    /coverage.*threshold/i
  ],
  "dependency-install-policy": [
    /ERR_PNPM_IGNORED_BUILDS/i,
    /pnpm approve-builds/i,
    /ERR_PNPM_LOCKFILE_CONFIG_MISMATCH/i,
    /Cannot proceed with the frozen installation/i,
    /settings\.[A-Za-z0-9_-]+.*doesn't match the value found in the lockfile/i,
    /YN0028:/i,
    /lockfile would have been modified by this install/i,
    /immutable install/i
  ],
  "dependency-install": [
    /npm ERR!/i,
    /npm error/i,
    /ERR_PNPM_/i,
    /Could not resolve dependency/i,
    /No matching version found/i,
    /version solving has failed/i,
    /because Gemfile depends on/i,
    /Bundler could not find compatible versions/i,
    /Your requirements could not be resolved/i,
    /ResolutionImpossible/i
  ],
  "dependency-policy-audit": [
    /cargo vet --locked/i,
    /Vetting Failed/i,
    /\d+ unvetted dependenc/i,
    /missing \["safe-to-(?:run|deploy)"\]/i,
    /cargo-deny/i,
    /Check deny bans/i,
    /\b(?:banned|denied|unmaintained|unsound|vulnerab(?:ility|ilities?))\b/i
  ],
  "dependency-security-audit": [
    /# npm audit report/i,
    /Severity:\s+(low|moderate|high|critical)/i,
    /github\.com\/advisories\/GHSA-/i,
    /severity vulnerabilit/i
  ],
  "missing-secret-or-env": [
    /Missing required.*(env|secret|environment)/i,
    /Environment variable .* is required/i,
    /Failed to fetch federated token from GitHub/i,
    /write permissions to id-token/i,
    /Username and password required/i,
    /input must be set to a non-empty string/i,
    /ensure it is available in this workflow context/i
  ],
  "missing-package-or-module": [
    /Cannot find module/i,
    /Cannot find package/i,
    /ERR_MODULE_NOT_FOUND/i,
    /MODULE_NOT_FOUND/i,
    /Require stack:/i
  ],
  "missing-command-or-tool": [
    /(?:line \d+:\s*)?[A-Za-z0-9._/-]+:\s+command not found/i,
    /command not found:\s+[A-Za-z0-9._/-]+/i,
    /No results matching query were found for .+/i,
    /executable file not found in \$?PATH/i,
    /Unable to locate executable file:/i
  ],
  "package-export-error": [
    /ERR_PACKAGE_PATH_NOT_EXPORTED/i,
    /Package subpath ['"].+['"] is not defined by ["']exports["']/i
  ],
  "playwright-failure": [
    /@playwright\/test/i,
    /Playwright Test did not expect test\.describe\(\) to be called here/i,
    /No tests found/i,
    /TimeoutError:.*locator/i,
    /expect\(.*\)\.(?:toHaveURL|toBeVisible|toHaveCount|toContainText)/i,
    /strict mode violation/i,
    /locator\.(?:click|fill): Test timeout/i,
    /npx playwright show-trace/i,
    /playwright test/i
  ],
  "module-resolution-error": [
    /failed to resolve import/i,
    /Rolldown failed to resolve import/i,
    /Could not resolve ['"][^'"]+['"]/i,
    /Module not found:.*(?:Can't|Cannot) resolve/i,
    /Cannot resolve module/i
  ],
  "toolchain-version-mismatch": [
    /go\.mod requires go >= .+ \(running go .+\)/i,
    /requires go >= .+ running go/i,
    /unsupported version of the configuration/i,
    /Unsupported class file major version/i,
    /The current .+ version .+ is not supported/i,
    /requires .+ version .+ or (?:later|newer)/i
  ],
  "generated-files-outdated": [
    /git diff --exit-code/i,
    /^diff --git a\//i,
    /Please do NOT modify this file/i,
    /public\/mockServiceWorker\.js/i
  ],
  "build-tool-failure": [
    /FAILURE: Build failed with an exception/i,
    /BUILD FAILED in .+/i,
    /Failed to execute goal/i,
    /\[ERROR\] The requested profiles .+ do not exist/i,
    /MissingProfilesException/i,
    /error MSB\d{4}/i,
    /Failed to restore project/i
  ],
  "code-scanning-failure": [
    /CodeQL job status was configuration error/i,
    /Analysis upload status is failed/i,
    /Uploading failed SARIF file/i,
    /codeql-failed-run\.sarif/i
  ],
  "artifact-upload-missing-files": [
    /No files were found with the provided path/i,
    /No artifacts will be uploaded/i,
    /Multiple search paths detected/i,
    /Path does not exist:/i
  ],
  "workflow-gate-failure": [
    /Some of the required to succeed jobs failed/i,
    /required .* jobs failed/i
  ],
  "iac-validation": [
    /Terraform exited with code \d+/i,
    /OpenTofu exited with code \d+/i,
    /Failure during .*\/(?:tofu|terraform) call : exited with code \d+/i,
    /\b(?:terraform|tofu) fmt\b.*(?:-check|-diff)/i,
    /terraform_unused_declarations/i,
    /\btflint\b/i
  ],
  "security-scan-failure": [
    /BUILD FAILED: Found \d+ (?:LOW|MEDIUM|HIGH|CRITICAL)/i,
    /\b(?:Grype|Trivy|Snyk)\b/i,
    /\d+\s+(?:LOW|MEDIUM|HIGH|CRITICAL)\b/i,
    /\bCVE-\d{4}-\d+\b/i,
    /vulnerabilit(?:y|ies) (?:found|detected)/i
  ],
  "lint-or-typecheck": [
    /eslint/i,
    /prettier/i,
    /rubocop/i,
    /markdownlint/i,
    /error MD\d{3}\//i,
    /golangci-lint/i,
    /ruff (?:format|check)/i,
    /\bmypy\b/i,
    /SonarScanner execution/i,
    /TS\d{4}/,
    /Type .* is not assignable/i
  ],
  "test-failure": [
    /FAIL\s+[\w./-]+/i,
    /AssertionError/i,
    /Traceback \(most recent call last\)/i,
    /Notebook cell execution failed/i,
    /short test summary info/i,
    /\bFAILED\s+[\w./:-]+/,
    /\d+\s+failed,\s+\d+\s+passed/i,
    /^Error: .+/i,
    /Expected .* Received/i,
    /Tests:\s+\d+\s+failed/i
  ]
};

function prioritizeEvidenceLines(lines, classification) {
  const patterns = PRIMARY_EVIDENCE_PATTERNS[classification.type];
  if (!patterns) return lines;

  const primary = [];
  const secondary = [];
  for (const line of lines) {
    if (patterns.some((pattern) => pattern.test(line))) {
      primary.push(line);
    } else {
      secondary.push(line);
    }
  }

  if (primary.length === 0) return lines;
  return [...primary, ...secondary];
}

export function analyzeJobLog({
  jobName,
  logText,
  maxLines = DEFAULT_MAX_LINES,
  redactPatterns = [],
  customRules = [],
  ruleOptions = {}
}) {
  const redacted = redactText(logText, redactPatterns);
  const extractedLines = extractRelevantLines(redacted, Number(maxLines) || DEFAULT_MAX_LINES);
  const classification = classifyFailure(extractedLines, customRules, ruleOptions);
  const relevantLines = prioritizeEvidenceLines(extractedLines, classification);

  return {
    jobName,
    ...classification,
    next: buildNextAction(classification, relevantLines),
    relevantLines
  };
}

function analysisSignature(analysis) {
  const anchor = analysis.relevantLines.find((line) => (
    /Error \[[A-Z0-9_]+\]/.test(line)
    || /npm ERR!/i.test(line)
    || /ERR_PNPM/i.test(line)
    || /Cannot find module/i.test(line)
    || /Cannot find package/i.test(line)
    || /ERR_MODULE_NOT_FOUND/i.test(line)
    || /MODULE_NOT_FOUND/i.test(line)
    || /Install (?:@[^/\s]+\/)?[A-Za-z0-9._-]+(?:\/[A-Za-z0-9._-]+)?/i.test(line)
    || /(?:line \d+:\s*)?[A-Za-z0-9._/-]+:\s+command not found/i.test(line)
    || /Vetting Failed|\d+ unvetted dependenc|missing \["safe-to-(?:run|deploy)"\]/i.test(line)
    || /Every PR must have|Did not find a backport label|subjectPatternError|Nothing has been added to CHANGELOG\.md|BLOCK \[[^\]]+\]|does not have sufficient net approvals|Missing approvals from:|Modo --strict: bloqueando|Empty issue, please add at least one/i.test(line)
    || /go\.mod requires go >=|unsupported version of the configuration|Unsupported class file major version/i.test(line)
    || /FAILURE: Build failed with an exception|BUILD FAILED in|Failed to execute goal|MissingProfilesException|error MSB\d{4}|Failed to restore project/i.test(line)
    || /CodeQL job status was configuration error|Analysis upload status is failed|Uploading failed SARIF file|codeql-failed-run\.sarif/i.test(line)
    || /No files were found with the provided path|No artifacts will be uploaded|Path does not exist:/i.test(line)
    || /Some of the required to succeed jobs failed|required .* jobs failed/i.test(line)
    || /Terraform exited with code|OpenTofu exited with code|terraform_unused_declarations|Failure during .*\/(?:tofu|terraform) call/i.test(line)
    || /BUILD FAILED: Found \d+ (?:LOW|MEDIUM|HIGH|CRITICAL)|\bCVE-\d{4}-\d+\b/i.test(line)
    || /version solving has failed|because Gemfile depends on|Your requirements could not be resolved/i.test(line)
    || /error MD\d{3}\/|SonarScanner execution/i.test(line)
    || /Notebook cell execution failed|short test summary info|\d+\s+failed,\s+\d+\s+passed/i.test(line)
    || /\bFAILED\s+[\w./:-]+/.test(line)
    || /TimeoutError/i.test(line)
    || /AssertionError/i.test(line)
    || /TS\d{4}/.test(line)
    || /failed to solve/i.test(line)
  )) || analysis.relevantLines[0] || "";

  return [
    analysis.type,
    analysis.context || "",
    analysis.cause,
    anchor.replace(/Node\.js v\d+\.\d+\.\d+/g, "Node.js vX")
  ].join("\n");
}

function groupAnalyses(analyses) {
  const groups = [];
  const indexes = new Map();

  for (const analysis of analyses) {
    const signature = analysisSignature(analysis);
    const existingIndex = indexes.get(signature);
    if (existingIndex !== undefined) {
      groups[existingIndex].alsoSeenIn.push(analysis.jobName);
      continue;
    }

    indexes.set(signature, groups.length);
    groups.push({ primary: analysis, alsoSeenIn: [] });
  }

  return groups;
}

function escapeMarkdownText(value) {
  return String(value)
    .replace(/\r?\n/g, " ")
    .replace(/([\\`*_{}\[\]<>()#+.!|-])/g, "\\$1");
}

function renderCodeFence(lines) {
  const maxBacktickRun = lines.reduce((max, line) => {
    const runs = String(line).match(/`+/g) || [];
    return Math.max(max, ...runs.map((run) => run.length));
  }, 0);
  const fence = "`".repeat(Math.max(3, maxBacktickRun + 1));

  return [
    `${fence}text`,
    ...lines,
    fence
  ];
}

export function renderMarkdown({ analyses, aiSummary }) {
  const parts = [
    "<!-- ci-triage-lite -->",
    "## CI Triage Lite",
    "",
    "A failed workflow was triaged from the most relevant log lines."
  ];

  for (const { primary: analysis, alsoSeenIn } of groupAnalyses(analyses)) {
    parts.push(
      "",
      `### ${escapeMarkdownText(analysis.jobName)}`,
      "",
      `- **Type:** ${analysis.type}`,
      `- **Severity:** ${analysis.severity}`,
      `- **Confidence:** ${analysis.confidence}`
    );

    if (analysis.context) {
      parts.push(`- **Context:** ${escapeMarkdownText(analysis.context)}`);
    }

    parts.push(
      `- **Likely cause:** ${analysis.cause}`,
      `- **Next action:** ${analysis.next}`
    );

    if (alsoSeenIn.length > 0) {
      parts.push(`- **Also seen in:** ${alsoSeenIn.map(escapeMarkdownText).join(", ")}`);
    }

    parts.push(
      "",
      "<details>",
      "<summary>Relevant log lines</summary>",
      "",
      ...renderCodeFence(analysis.relevantLines.slice(0, 80)),
      "",
      "</details>"
    );
  }

  if (aiSummary) {
    parts.push("", "### AI-assisted summary", "", aiSummary);
  }

  parts.push("", "_Generated by CI Triage Lite. Verify before applying changes._");
  return `${parts.join("\n")}\n`;
}
