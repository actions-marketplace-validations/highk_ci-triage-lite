import test from "node:test";
import assert from "node:assert/strict";
import { buildChatCompletionsBody } from "../src/openai.js";

const analyses = [
  {
    jobName: "test",
    type: "test-failure",
    cause: "One or more automated tests failed.",
    relevantLines: ["Error: example failure"]
  }
];

test("builds a minimal OpenAI-compatible chat completions body", () => {
  const body = buildChatCompletionsBody({
    model: "gpt-5.4-mini",
    analyses
  });

  assert.equal(body.model, "gpt-5.4-mini");
  assert.equal(body.messages.length, 2);
  assert.equal(body.temperature, undefined);
  assert.equal(body.max_tokens, undefined);
  assert.equal(body.reasoning_effort, undefined);
});

test("adds optional sampling, token, and reasoning inputs", () => {
  const body = buildChatCompletionsBody({
    model: "gpt-5.4-mini",
    analyses,
    temperature: "0.1",
    maxTokens: "600",
    reasoningEffort: "low"
  });

  assert.equal(body.temperature, 0.1);
  assert.equal(body.max_tokens, 600);
  assert.equal(body.reasoning_effort, "low");
});

test("includes deterministic context in the OpenAI prompt", () => {
  const body = buildChatCompletionsBody({
    model: "gpt-5.4-mini",
    analyses: [{
      jobName: "test",
      type: "package-export-error",
      context: "Tailwind CSS v4 migration likely",
      cause: "Installed package does not export the imported subpath.",
      relevantLines: ["Error [ERR_PACKAGE_PATH_NOT_EXPORTED]"]
    }]
  });

  assert.match(body.messages[1].content, /Context: Tailwind CSS v4 migration likely/);
});

test("merges provider-specific extra body before explicit core fields", () => {
  const body = buildChatCompletionsBody({
    model: "deepseek-chat",
    analyses,
    extraBodyJson: JSON.stringify({
      model: "wrong-model",
      stream: false,
      response_format: { type: "json_object" }
    })
  });

  assert.equal(body.model, "deepseek-chat");
  assert.equal(body.stream, false);
  assert.deepEqual(body.response_format, { type: "json_object" });
});

test("rejects non-object extra body JSON", () => {
  assert.throws(() => buildChatCompletionsBody({
    model: "gpt-5.4-mini",
    analyses,
    extraBodyJson: "[]"
  }), /extra-body-json must be a JSON object/);
});
