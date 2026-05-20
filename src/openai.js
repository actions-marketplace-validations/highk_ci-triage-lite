function parseNumberInput(value, name) {
  if (value === undefined || value === null || value === "") return undefined;
  const number = Number(value);
  if (!Number.isFinite(number)) {
    throw new Error(`${name} must be a number.`);
  }
  return number;
}

function parseJsonObjectInput(value, name) {
  if (!value) return {};
  const parsed = JSON.parse(value);
  if (!parsed || Array.isArray(parsed) || typeof parsed !== "object") {
    throw new Error(`${name} must be a JSON object.`);
  }
  return parsed;
}

export function buildPrompt(analyses) {
  return analyses.map((analysis) => [
    `Job: ${analysis.jobName}`,
    `Deterministic type: ${analysis.type}`,
    ...(analysis.context ? [`Context: ${analysis.context}`] : []),
    `Cause: ${analysis.cause}`,
    "Relevant lines:",
    analysis.relevantLines.slice(0, 60).join("\n")
  ].join("\n")).join("\n\n---\n\n");
}

export function buildChatCompletionsBody({
  model,
  analyses,
  temperature,
  maxTokens,
  reasoningEffort,
  extraBodyJson
}) {
  const prompt = buildPrompt(analyses);
  const extraBody = parseJsonObjectInput(extraBodyJson, "extra-body-json");

  const body = {
    ...extraBody,
    model,
    messages: [
      {
        role: "system",
        content: "You summarize CI failures for developers. Be concise. Cite concrete evidence from logs. Do not invent facts."
      },
      {
        role: "user",
        content: `Summarize these CI failures in 3 bullets max and suggest the next command or file to inspect.\n\n${prompt}`
      }
    ]
  };

  const parsedTemperature = parseNumberInput(temperature, "temperature");
  if (parsedTemperature !== undefined) body.temperature = parsedTemperature;

  const parsedMaxTokens = parseNumberInput(maxTokens, "max-tokens");
  if (parsedMaxTokens !== undefined) body.max_tokens = parsedMaxTokens;

  if (reasoningEffort) {
    body.reasoning_effort = reasoningEffort;
  }

  return body;
}

export async function summarizeWithOpenAI({
  apiKey,
  baseUrl,
  model,
  analyses,
  temperature,
  maxTokens,
  reasoningEffort,
  extraBodyJson
}) {
  if (!apiKey) return "";

  const endpoint = `${baseUrl.replace(/\/$/, "")}/chat/completions`;
  const body = buildChatCompletionsBody({
    model,
    analyses,
    temperature,
    maxTokens,
    reasoningEffort,
    extraBodyJson
  });

  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${apiKey}`
    },
    body: JSON.stringify(body)
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`OpenAI-compatible API failed: ${response.status} ${body.slice(0, 300)}`);
  }

  const json = await response.json();
  return json.choices?.[0]?.message?.content?.trim() || "";
}
