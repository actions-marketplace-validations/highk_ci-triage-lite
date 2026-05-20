import { analyzeJobLog, renderMarkdown } from "./analyze.js";
import { loadConfig, mergeRuleOptions, parseListInput } from "./config.js";
import { summarizeWithOpenAI } from "./openai.js";
import {
  appendStepSummary,
  fetchJobLog,
  getRepo,
  listFailedJobs,
  readEvent,
  readInput,
  upsertPrComment
} from "./github.js";

async function main() {
  const token = readInput("github-token");
  const apiKey = readInput("openai-api-key");
  const baseUrl = readInput("openai-base-url", "https://api.openai.com/v1");
  const model = readInput("model", "gpt-5.4-mini");
  const temperature = readInput("temperature");
  const maxTokens = readInput("max-tokens");
  const reasoningEffort = readInput("reasoning-effort");
  const extraBodyJson = readInput("extra-body-json");
  const maxLogLines = Number(readInput("max-log-lines", "160"));
  const commentMode = readInput("comment-mode", "update");
  const redactPatterns = readInput("redact-patterns", "").split(/\r?\n/).filter(Boolean);
  const inputRuleOptions = {
    enabledGroups: parseListInput(readInput("enabled-rule-groups")),
    disabledGroups: parseListInput(readInput("disabled-rule-groups")),
    enabledRules: parseListInput(readInput("enabled-rules")),
    disabledRules: parseListInput(readInput("disabled-rules"))
  };
  const runId = process.env.GITHUB_RUN_ID;

  if (!token) throw new Error("github-token is required.");
  if (!runId) throw new Error("GITHUB_RUN_ID is required.");

  const { owner, repo } = getRepo();
  const event = await readEvent();
  const issueNumber = event.pull_request?.number;
  const failedJobs = await listFailedJobs({ token, owner, repo, runId });
  const config = await loadConfig();
  const customRules = config.customRules;
  const ruleOptions = mergeRuleOptions(config.ruleOptions, inputRuleOptions);

  if (failedJobs.length === 0) {
    await appendStepSummary("## CI Triage Lite\n\nNo failed jobs found for this workflow run.\n");
    return;
  }

  const analyses = [];
  for (const job of failedJobs) {
    const logText = await fetchJobLog({ token, owner, repo, jobId: job.id });
    analyses.push(analyzeJobLog({
      jobName: job.name,
      logText,
      maxLines: maxLogLines,
      redactPatterns,
      customRules,
      ruleOptions
    }));
  }

  let aiSummary = "";
  if (apiKey) {
    try {
      aiSummary = await summarizeWithOpenAI({
        apiKey,
        baseUrl,
        model,
        analyses,
        temperature,
        maxTokens,
        reasoningEffort,
        extraBodyJson
      });
    } catch (error) {
      aiSummary = `AI summary failed: \`${error.message}\``;
    }
  }

  const markdown = renderMarkdown({ analyses, aiSummary });
  await appendStepSummary(markdown);
  await upsertPrComment({ token, owner, repo, issueNumber, body: markdown, mode: commentMode });
}

main().catch((error) => {
  const message = `CI Triage Lite could not complete its own analysis: ${error.message}`;
  console.warn(message);
  appendStepSummary(`## CI Triage Lite\n\n> ${message}\n`).catch(() => {});

  if (readInput("fail-on-error", "false").toLowerCase() === "true") {
    process.exitCode = 1;
  }
});
