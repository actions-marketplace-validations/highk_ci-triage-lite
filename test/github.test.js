import test from "node:test";
import assert from "node:assert/strict";
import { getNextPagePath, listFailedJobs, upsertPrComment } from "../src/github.js";

function jsonResponse(body, headers = {}) {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: {
      "content-type": "application/json",
      ...headers
    }
  });
}

function installFetchMock(responses) {
  const originalFetch = globalThis.fetch;
  const calls = [];

  globalThis.fetch = async (url, options = {}) => {
    calls.push({ url: String(url), options });
    const next = responses.shift();
    if (!next) throw new Error(`Unexpected fetch call: ${url}`);
    return typeof next === "function" ? next(url, options) : next;
  };

  return {
    calls,
    restore() {
      globalThis.fetch = originalFetch;
    }
  };
}

test("extracts the next GitHub API page from a Link header", () => {
  const link = [
    '<https://api.github.com/repositories/1/issues/2/comments?per_page=100&page=2>; rel="next"',
    '<https://api.github.com/repositories/1/issues/2/comments?per_page=100&page=4>; rel="last"'
  ].join(", ");

  assert.equal(getNextPagePath(link), "/repositories/1/issues/2/comments?per_page=100&page=2");
});

test("listFailedJobs follows paginated workflow job results", async () => {
  const fetchMock = installFetchMock([
    jsonResponse(
      {
        jobs: [
          { id: 1, conclusion: "success" },
          { id: 2, conclusion: "failure" }
        ]
      },
      {
        link: '<https://api.github.com/repos/acme/widget/actions/runs/123/jobs?per_page=100&page=2>; rel="next"'
      }
    ),
    jsonResponse({
      jobs: [
        { id: 3, conclusion: "timed_out" },
        { id: 4, conclusion: "cancelled" }
      ]
    })
  ]);

  try {
    const jobs = await listFailedJobs({
      token: "ghs_token",
      owner: "acme",
      repo: "widget",
      runId: "123"
    });

    assert.deepEqual(jobs.map((job) => job.id), [2, 3]);
    assert.equal(fetchMock.calls.length, 2);
    assert.match(fetchMock.calls[1].url, /page=2/);
  } finally {
    fetchMock.restore();
  }
});

test("upsertPrComment searches paginated comments before creating a new comment", async () => {
  const fetchMock = installFetchMock([
    jsonResponse(
      [{ id: 10, body: "unrelated comment" }],
      {
        link: '<https://api.github.com/repos/acme/widget/issues/7/comments?per_page=100&page=2>; rel="next"'
      }
    ),
    jsonResponse([{ id: 20, body: "old report\n<!-- ci-triage-lite -->" }]),
    jsonResponse({ id: 20, body: "new report\n<!-- ci-triage-lite -->" })
  ]);

  try {
    await upsertPrComment({
      token: "ghs_token",
      owner: "acme",
      repo: "widget",
      issueNumber: 7,
      body: "new report\n<!-- ci-triage-lite -->",
      mode: "update"
    });

    assert.equal(fetchMock.calls.length, 3);
    assert.match(fetchMock.calls[1].url, /page=2/);
    assert.match(fetchMock.calls[2].url, /\/repos\/acme\/widget\/issues\/comments\/20$/);
    assert.equal(fetchMock.calls[2].options.method, "PATCH");
    assert.equal(JSON.parse(fetchMock.calls[2].options.body).body, "new report\n<!-- ci-triage-lite -->");
  } finally {
    fetchMock.restore();
  }
});
