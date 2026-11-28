import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { createEngineServer } from "../server.js";

const fixturesDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
  "..",
  "..",
  "fixtures"
);

const servers: FastifyInstance[] = [];

afterEach(async () => {
  while (servers.length > 0) {
    await servers.pop()?.close();
  }
});

describe("Engine Job API, tools lifecycle, SSE, and cancellation", () => {
  it("runs /jobs -> /tools/parse -> /tools/analyze -> /tools/finalize and serves SSE", async () => {
    const app = createEngineServer({ sessionToken: "tok-1" });
    servers.push(app);
    const headers = { "x-na-token": "tok-1" };

    const createRes = await app.inject({
      method: "POST",
      url: "/jobs",
      headers,
      payload: { filePath: path.join(fixturesDir, "sample-report.md") }
    });
    expect(createRes.statusCode).toBe(201);
    const jobId = createRes.json().job.id as string;

    const parseRes = await app.inject({
      method: "POST",
      url: "/tools/parse",
      headers,
      payload: { jobId }
    });
    expect(parseRes.statusCode).toBe(200);
    expect(parseRes.json().inputType).toBe("document");

    const analyzeRes = await app.inject({
      method: "POST",
      url: "/tools/analyze",
      headers,
      payload: { jobId }
    });
    expect(analyzeRes.statusCode).toBe(200);

    const finalizeRes = await app.inject({
      method: "POST",
      url: "/tools/finalize",
      headers,
      payload: { jobId }
    });
    expect(finalizeRes.statusCode).toBe(200);
    expect(finalizeRes.json().result.extractive.length).toBeGreaterThan(0);

    const getRes = await app.inject({ method: "GET", url: `/jobs/${jobId}`, headers });
    expect(getRes.statusCode).toBe(200);
    expect(getRes.json().job.status).toBe("completed");
    expect(getRes.json().result.jobId).toBe(jobId);

    const sseRes = await app.inject({ method: "GET", url: `/jobs/${jobId}/events`, headers });
    expect(sseRes.statusCode).toBe(200);
    expect(sseRes.headers["content-type"]).toContain("text/event-stream");
    expect(sseRes.body).toContain('"status":"completed"');
  });

  it("cancels a job and rejects subsequent /tools/* with 409 Conflict", async () => {
    const app = createEngineServer({ sessionToken: "tok-2" });
    servers.push(app);
    const headers = { "x-na-token": "tok-2" };

    const createRes = await app.inject({
      method: "POST",
      url: "/jobs",
      headers,
      payload: { filePath: path.join(fixturesDir, "sample-sales.csv") }
    });
    const jobId = createRes.json().job.id as string;

    const cancelRes = await app.inject({
      method: "POST",
      url: `/jobs/${jobId}/cancel`,
      headers
    });
    expect(cancelRes.statusCode).toBe(200);
    expect(cancelRes.json().job.status).toBe("cancelled");

    const parseAfterCancel = await app.inject({
      method: "POST",
      url: "/tools/parse",
      headers,
      payload: { jobId }
    });
    expect(parseAfterCancel.statusCode).toBe(409);
  });
});
