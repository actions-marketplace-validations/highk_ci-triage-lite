import fs from "node:fs/promises";

export function readInput(name, fallback = "") {
  const candidates = [
    `INPUT_${name.replace(/ /g, "_").toUpperCase()}`,
    `INPUT_${name.replace(/ /g, "_").replace(/-/g, "_").toUpperCase()}`
  ];

  for (const key of candidates) {
    if (process.env[key]) return process.env[key];
  }

  return fallback;
}

export async function readEvent() {
  const eventPath = process.env.GITHUB_EVENT_PATH;
  if (!eventPath) return {};
  return JSON.parse(await fs.readFile(eventPath, "utf8"));
}

export function getRepo() {
  const repo = process.env.GITHUB_REPOSITORY || "";
  const [owner, name] = repo.split("/");
  if (!owner || !name) throw new Error("GITHUB_REPOSITORY must be set as owner/repo.");
  return { owner, repo: name };
}

const GITHUB_API_BASE = "https://api.github.com";

async function githubFetchResponse(path, { token, method = "GET", body, accept = "application/vnd.github+json" } = {}) {
  const response = await fetch(`${GITHUB_API_BASE}${path}`, {
    method,
    headers: {
      accept,
      authorization: `Bearer ${token}`,
      "x-github-api-version": "2022-11-28",
      ...(body ? { "content-type": "application/json" } : {})
    },
    redirect: "follow",
    body: body ? JSON.stringify(body) : undefined
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`GitHub API ${method} ${path} failed: ${response.status} ${text.slice(0, 300)}`);
  }

  return response;
}

async function githubFetch(path, options = {}) {
  const response = await githubFetchResponse(path, options);
  const contentType = response.headers.get("content-type") || "";
  if (contentType.includes("application/json")) return response.json();
  return response.text();
}

export function getNextPagePath(linkHeader) {
  if (!linkHeader) return "";

  for (const part of linkHeader.split(",")) {
    const match = part.trim().match(/^<([^>]+)>;\s*rel="next"$/);
    if (!match) continue;

    const nextUrl = new URL(match[1], GITHUB_API_BASE);
    return `${nextUrl.pathname}${nextUrl.search}`;
  }

  return "";
}

async function githubFetchAllPages(path, { token, collectionKey } = {}) {
  const results = [];
  let nextPath = path;

  while (nextPath) {
    const response = await githubFetchResponse(nextPath, { token });
    const data = await response.json();
    const items = collectionKey ? data[collectionKey] : data;

    if (Array.isArray(items)) results.push(...items);
    nextPath = getNextPagePath(response.headers.get("link"));
  }

  return results;
}

export async function listFailedJobs({ token, owner, repo, runId }) {
  const jobs = await githubFetchAllPages(`/repos/${owner}/${repo}/actions/runs/${runId}/jobs?per_page=100`, {
    token,
    collectionKey: "jobs"
  });
  return jobs.filter((job) => job.conclusion === "failure" || job.conclusion === "timed_out");
}

export async function fetchJobLog({ token, owner, repo, jobId }) {
  return githubFetch(`/repos/${owner}/${repo}/actions/jobs/${jobId}/logs`, { token });
}

export async function upsertPrComment({ token, owner, repo, issueNumber, body, mode }) {
  if (!issueNumber || mode === "summary-only") return;

  if (mode === "update") {
    const comments = await githubFetchAllPages(`/repos/${owner}/${repo}/issues/${issueNumber}/comments?per_page=100`, { token });
    const existing = comments.find((comment) => comment.body?.includes("<!-- ci-triage-lite -->"));
    if (existing) {
      await githubFetch(`/repos/${owner}/${repo}/issues/comments/${existing.id}`, {
        token,
        method: "PATCH",
        body: { body }
      });
      return;
    }
  }

  await githubFetch(`/repos/${owner}/${repo}/issues/${issueNumber}/comments`, {
    token,
    method: "POST",
    body: { body }
  });
}

export async function appendStepSummary(markdown) {
  const summaryPath = process.env.GITHUB_STEP_SUMMARY;
  if (!summaryPath) return;
  await fs.appendFile(summaryPath, markdown);
}
