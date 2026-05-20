import fs from "node:fs/promises";
import path from "node:path";

const CONFIG_FILENAMES = [".ci-triage-lite.yml", ".ci-triage-lite.yaml"];
const RULE_KEYS = new Set(["match", "type", "cause", "next", "context", "severity"]);

function parseScalar(value) {
  const trimmed = value.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"'))
    || (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

export function parseConfig(text) {
  const rules = [];
  let inRules = false;
  let currentRule = null;

  for (const rawLine of text.split(/\r?\n/)) {
    const lineWithoutComment = rawLine.replace(/\s+#.*$/, "");
    if (!lineWithoutComment.trim()) continue;

    if (/^rules:\s*$/.test(lineWithoutComment)) {
      inRules = true;
      continue;
    }

    if (!inRules) continue;

    const ruleStart = lineWithoutComment.match(/^\s*-\s+([A-Za-z0-9_-]+):\s*(.*)$/);
    if (ruleStart) {
      currentRule = {};
      rules.push(currentRule);
      const key = ruleStart[1];
      if (RULE_KEYS.has(key)) currentRule[key] = parseScalar(ruleStart[2]);
      continue;
    }

    const property = lineWithoutComment.match(/^\s+([A-Za-z0-9_-]+):\s*(.*)$/);
    if (property && currentRule) {
      const key = property[1];
      if (RULE_KEYS.has(key)) currentRule[key] = parseScalar(property[2]);
      continue;
    }

    if (/^\S/.test(lineWithoutComment)) break;
  }

  return { rules };
}

function compileMatch(match) {
  try {
    return new RegExp(match, "i");
  } catch {
    return new RegExp(match.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
  }
}

export function normalizeCustomRules(rules = []) {
  return rules
    .filter((rule) => rule.match && rule.type && rule.cause && rule.next)
    .map((rule) => ({
      type: rule.type,
      severity: rule.severity || "medium",
      context: rule.context || undefined,
      patterns: [compileMatch(rule.match)],
      cause: rule.cause,
      next: rule.next,
      source: "custom"
    }));
}

export async function loadConfigRules(cwd = process.cwd()) {
  for (const filename of CONFIG_FILENAMES) {
    const configPath = path.join(cwd, filename);
    try {
      const text = await fs.readFile(configPath, "utf8");
      return normalizeCustomRules(parseConfig(text).rules);
    } catch (error) {
      if (error.code === "ENOENT") continue;
      throw error;
    }
  }

  return [];
}
