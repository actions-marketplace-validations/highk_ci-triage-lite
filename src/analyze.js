const DEFAULT_MAX_LINES = 160;

const RULES = [
  {
    type: "package-export-error",
    severity: "high",
    patterns: [
      /ERR_PACKAGE_PATH_NOT_EXPORTED/i,
      /Package subpath ['"].+['"] is not defined by ["']exports["']/i,
      /node_modules\/(?:@[^/\s]+\/)?[^/\s]+\/package\.json/i
    ],
    cause: "Installed package does not export the imported subpath.",
    next: "Check the import path, package exports, and package version compatibility."
  },
  {
    type: "dependency-install-policy",
    severity: "high",
    patterns: [
      /ERR_PNPM_IGNORED_BUILDS/i,
      /pnpm approve-builds/i,
      /ERR_PNPM_LOCKFILE_CONFIG_MISMATCH/i,
      /Cannot proceed with the frozen installation/i,
      /settings\.[A-Za-z0-9_-]+.*doesn't match the value found in the lockfile/i,
      /YN0028:/i,
      /lockfile would have been modified by this install/i,
      /immutable install/i
    ],
    cause: "The package manager blocked install because CI policy or lockfile metadata did not match the repository state.",
    next: "Re-run the install with the same package-manager version, update the lockfile or package-manager policy metadata, and commit the resulting config changes."
  },
  {
    type: "dependency-install",
    severity: "high",
    patterns: [
      /npm ERR!/i,
      /npm error/i,
      /ERR_PNPM_/i,
      /yarn install.*failed/i,
      /Could not resolve dependency/i,
      /No matching version found/i
    ],
    cause: "Package installation or dependency resolution failed.",
    next: "Re-run the package-manager command locally, inspect the lockfile diff, and verify registry/auth configuration."
  },
  {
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
    type: "test-failure",
    severity: "high",
    patterns: [
      /npm test/i,
      /FAIL\s+[\w./-]+/i,
      /failed tests?/i,
      /AssertionError/i,
      /^Error: .+/m,
      /Expected .* Received/i,
      /Tests:\s+\d+\s+failed/i
    ],
    cause: "One or more automated tests failed.",
    next: "Run the named failing test locally, inspect the assertion output, and confirm whether the product behavior or test expectation changed."
  },
  {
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
    type: "missing-secret-or-env",
    severity: "high",
    patterns: [
      /Missing required.*(env|secret|environment)/i,
      /process\.env\.[A-Z0-9_]+.*undefined/i,
      /The.*secret.*was not found/i,
      /Environment variable .* is required/i,
      /Failed to fetch federated token from GitHub/i,
      /write permissions to id-token/i,
      /auth-type.*correct/i
    ],
    cause: "A required secret or environment variable appears to be missing.",
    next: "Check repository/environment secrets and confirm the workflow exposes the variable to the failing step."
  },
  {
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
    type: "lint-or-typecheck",
    severity: "medium",
    patterns: [
      /eslint/i,
      /prettier/i,
      /tsc .* exited/i,
      /Type .* is not assignable/i,
      /TS\d{4}/
    ],
    cause: "Linting, formatting, or type checking failed.",
    next: "Run the same lint/typecheck command locally and fix the first reported diagnostic before re-running CI."
  },
  {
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
  ["playwright-failure", 35],
  ["module-resolution-error", 35],
  ["generated-files-outdated", 35],
  ["commit-message-lint", 35],
  ["missing-package-or-module", 30],
  ["missing-secret-or-env", 30],
  ["dependency-security-audit", 30],
  ["dependency-install", 20],
  ["lint-or-typecheck", 20],
  ["test-failure", 10]
]);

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
    if (/Failed to fetch federated token from GitHub|write permissions to id-token|auth-type.*correct/i.test(line)) score += 6;
    if (/ERR_PNPM_IGNORED_BUILDS|pnpm approve-builds|ERR_PNPM_LOCKFILE_CONFIG_MISMATCH|Cannot proceed with the frozen installation|settings\.[A-Za-z0-9_-]+.*doesn't match/i.test(line)) score += 6;
    if (/commitlint|subject must not be .* \[subject-case\]|found \d+ problems?, \d+ warnings?|conventional-changelog\/commitlint/i.test(line)) score += 6;
    if (/# npm audit report|Severity:\s+(low|moderate|high|critical)|github\.com\/advisories\/GHSA-|severity vulnerabilit|npm audit fix/i.test(line)) score += 5;
    if (/failed to resolve import|Rolldown failed to resolve import|Module not found:.*(?:Can't|Cannot) resolve|Cannot resolve module/i.test(line)) score += 6;
    if (/git diff --exit-code|^diff --git a\/|Please do NOT modify this file|public\/mockServiceWorker\.js/i.test(line)) score += 5;
    if (/security_update_not_possible|update_not_possible|latest possible version|earliest fixed version|latest-resolvable-version|lowest-non-vulnerable-version|Error running package manager command/i.test(line)) score += 5;
    if (/Cannot find module|Cannot find package|ERR_MODULE_NOT_FOUND|MODULE_NOT_FOUND|Require stack:/i.test(line)) score += 5;
    if (/warning|deprecated/i.test(line)) score += 1;
    if (NOISE.some((pattern) => pattern.test(line.trim()))) score -= 4;

    if (score > 0) {
      const start = Math.max(0, index - 2);
      const end = Math.min(lines.length, index + 3);
      for (let cursor = start; cursor < end; cursor += 1) {
        scored.push({ index: cursor, line: lines[cursor] });
      }
    }
  }

  const seen = new Set();
  const relevant = [];
  for (const entry of scored.sort((a, b) => a.index - b.index)) {
    if (seen.has(entry.index)) continue;
    seen.add(entry.index);
    const trimmed = entry.line.slice(0, 500);
    if (trimmed.trim() && !NOISE.some((pattern) => pattern.test(trimmed.trim()))) relevant.push(trimmed);
    if (relevant.length >= maxLines) break;
  }

  if (relevant.length === 0) {
    return lines.filter((line) => line.trim()).slice(-Math.min(maxLines, 40));
  }

  return relevant;
}

export function classifyFailure(lines, customRules = []) {
  const text = lines.join("\n");
  const matches = [];

  for (const rule of [...customRules, ...RULES]) {
    const hitCount = rule.patterns.filter((pattern) => pattern.test(text)).length;
    if (hitCount >= (rule.minHits || 1)) {
      matches.push({ ...rule, hitCount });
    }
  }

  matches.sort((a, b) => {
    if (a.source === "custom" && b.source !== "custom") return -1;
    if (a.source !== "custom" && b.source === "custom") return 1;
    if (a.hitCount === b.hitCount) {
      return (TYPE_PRIORITY.get(b.type) || 0) - (TYPE_PRIORITY.get(a.type) || 0);
    }
    return b.hitCount - a.hitCount;
  });

  if (matches.length === 0) {
    return {
      type: "unknown",
      severity: "medium",
      cause: "The failure did not match a known deterministic pattern.",
      next: "Inspect the relevant log lines and reproduce the failing command locally.",
      confidence: "low"
    };
  }

  const best = matches[0];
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
    /No matching version found/i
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
    /write permissions to id-token/i
  ],
  "missing-package-or-module": [
    /Cannot find module/i,
    /Cannot find package/i,
    /ERR_MODULE_NOT_FOUND/i,
    /MODULE_NOT_FOUND/i,
    /Require stack:/i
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
  "generated-files-outdated": [
    /git diff --exit-code/i,
    /^diff --git a\//i,
    /Please do NOT modify this file/i,
    /public\/mockServiceWorker\.js/i
  ],
  "lint-or-typecheck": [
    /eslint/i,
    /prettier/i,
    /TS\d{4}/,
    /Type .* is not assignable/i
  ],
  "test-failure": [
    /FAIL\s+[\w./-]+/i,
    /AssertionError/i,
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

export function analyzeJobLog({ jobName, logText, maxLines = DEFAULT_MAX_LINES, redactPatterns = [], customRules = [] }) {
  const redacted = redactText(logText, redactPatterns);
  const extractedLines = extractRelevantLines(redacted, Number(maxLines) || DEFAULT_MAX_LINES);
  const classification = classifyFailure(extractedLines, customRules);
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
      `### ${analysis.jobName}`,
      "",
      `- **Type:** ${analysis.type}`,
      `- **Severity:** ${analysis.severity}`,
      `- **Confidence:** ${analysis.confidence}`
    );

    if (analysis.context) {
      parts.push(`- **Context:** ${analysis.context}`);
    }

    parts.push(
      `- **Likely cause:** ${analysis.cause}`,
      `- **Next action:** ${analysis.next}`
    );

    if (alsoSeenIn.length > 0) {
      parts.push(`- **Also seen in:** ${alsoSeenIn.join(", ")}`);
    }

    parts.push(
      "",
      "<details>",
      "<summary>Relevant log lines</summary>",
      "",
      "```text",
      ...analysis.relevantLines.slice(0, 80),
      "```",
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
