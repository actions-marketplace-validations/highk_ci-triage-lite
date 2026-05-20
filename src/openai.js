export async function summarizeWithOpenAI({ apiKey, baseUrl, model, analyses }) {
  if (!apiKey) return "";

  const endpoint = `${baseUrl.replace(/\/$/, "")}/chat/completions`;
  const prompt = analyses.map((analysis) => [
    `Job: ${analysis.jobName}`,
    `Deterministic type: ${analysis.type}`,
    `Cause: ${analysis.cause}`,
    "Relevant lines:",
    analysis.relevantLines.slice(0, 60).join("\n")
  ].join("\n")).join("\n\n---\n\n");

  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${apiKey}`
    },
    body: JSON.stringify({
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
      ],
      temperature: 0.2
    })
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`OpenAI-compatible API failed: ${response.status} ${body.slice(0, 300)}`);
  }

  const json = await response.json();
  return json.choices?.[0]?.message?.content?.trim() || "";
}
