import fs from "node:fs/promises";
import path from "node:path";

const CONFIG_FILENAMES = [".ci-triage-lite.yml", ".ci-triage-lite.yaml"];
const RULE_KEYS = new Set(["match", "type", "cause", "next", "context", "severity"]);
const LIST_KEYS = new Map([
  ["enabled-groups", "enabledGroups"],
  ["disabled-groups", "disabledGroups"],
  ["enabled-rules", "enabledRules"],
  ["disabled-rules", "disabledRules"]
]);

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

export function parseListInput(value = "") {
  const trimmed = String(value).trim();
  if (!trimmed) return [];

  const unwrapped = trimmed.startsWith("[") && trimmed.endsWith("]")
    ? trimmed.slice(1, -1)
    : trimmed;

  return unwrapped
    .split(",")
    .map(parseScalar)
    .map((entry) => entry.trim())
    .filter(Boolean);
}

function appendListValue(config, key, value) {
  config[key] = [...(config[key] || []), ...parseListInput(value)];
}

export function parseConfig(text) {
  const config = {
    rules: [],
    enabledGroups: [],
    disabledGroups: [],
    enabledRules: [],
    disabledRules: []
  };
  let inRules = false;
  let currentRule = null;
  let currentListKey = null;

  for (const rawLine of text.split(/\r?\n/)) {
    const lineWithoutComment = rawLine.replace(/\s+#.*$/, "");
    if (!lineWithoutComment.trim()) continue;

    const topLevel = lineWithoutComment.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (topLevel) {
      const key = topLevel[1];
      const value = topLevel[2];

      if (key === "rules") {
        inRules = true;
        currentRule = null;
        currentListKey = null;
        continue;
      }

      if (LIST_KEYS.has(key)) {
        inRules = false;
        currentRule = null;
        currentListKey = LIST_KEYS.get(key);
        appendListValue(config, currentListKey, value);
        continue;
      }

      inRules = false;
      currentRule = null;
      currentListKey = null;
      continue;
    }

    const listItem = lineWithoutComment.match(/^\s*-\s*(.*)$/);
    if (currentListKey && listItem && !inRules) {
      appendListValue(config, currentListKey, listItem[1]);
      continue;
    }

    if (/^rules:\s*$/.test(lineWithoutComment)) {
      inRules = true;
      currentListKey = null;
      continue;
    }

    if (!inRules) continue;

    const ruleStart = lineWithoutComment.match(/^\s*-\s+([A-Za-z0-9_-]+):\s*(.*)$/);
    if (ruleStart) {
      currentRule = {};
      config.rules.push(currentRule);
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

  return config;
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

export function mergeRuleOptions(...optionsList) {
  const merged = {
    enabledGroups: [],
    disabledGroups: [],
    enabledRules: [],
    disabledRules: []
  };

  for (const options of optionsList) {
    if (!options) continue;
    merged.enabledGroups.push(...(options.enabledGroups || []));
    merged.disabledGroups.push(...(options.disabledGroups || []));
    merged.enabledRules.push(...(options.enabledRules || []));
    merged.disabledRules.push(...(options.disabledRules || []));
  }

  return merged;
}

export async function loadConfig(cwd = process.cwd()) {
  for (const filename of CONFIG_FILENAMES) {
    const configPath = path.join(cwd, filename);
    try {
      const text = await fs.readFile(configPath, "utf8");
      const config = parseConfig(text);
      return {
        customRules: normalizeCustomRules(config.rules),
        ruleOptions: {
          enabledGroups: config.enabledGroups,
          disabledGroups: config.disabledGroups,
          enabledRules: config.enabledRules,
          disabledRules: config.disabledRules
        }
      };
    } catch (error) {
      if (error.code === "ENOENT") continue;
      throw error;
    }
  }

  return {
    customRules: [],
    ruleOptions: {}
  };
}

export async function loadConfigRules(cwd = process.cwd()) {
  const config = await loadConfig(cwd);
  return config.customRules;
}
