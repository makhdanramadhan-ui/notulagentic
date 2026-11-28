import path from "node:path";
import { fileURLToPath } from "node:url";
import Fastify, { type FastifyInstance } from "fastify";
import { afterEach, describe, expect, it } from "vitest";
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

  it("runs M3 LLM flow with in-memory key and fails without silent fallback on 429", async () => {
    let failMode = false;
    const mockLlm = Fastify();
    servers.push(mockLlm);

    mockLlm.post("/v1/chat/completions", async (req, reply) => {
      if (req.headers.authorization !== "Bearer sk-mock-safe") {
        return reply.code(401).send({ error: "unauthorized" });
      }
      if (failMode) {
        return reply.code(429).send({ error: "rate limit" });
      }
      return {
        choices: [
          {
            message: {
              content: JSON.stringify({
                summary: [
                  { text: "Total penjualan mencapai 1.590.", refIds: ["m:sheet:Penjualan/col:Total/sum"] },
                  { text: "Total penjualan mencapai 8.888.", refIds: ["m:sheet:Penjualan/col:Total/sum"] }
                ]
              })
            }
          }
        ]
      };
    });

    const llmUrl = `${await mockLlm.listen({ host: "127.0.0.1", port: 0 })}/v1`;
    const app = createEngineServer({ sessionToken: "tok-3" });
    servers.push(app);
    const headers = { "x-na-token": "tok-3" };

    await app.inject({
      method: "POST",
      url: "/internal/keys",
      headers,
      payload: { ref: "key-mock", apiKey: "sk-mock-safe" }
    });
    await app.inject({
      method: "POST",
      url: "/providers",
      headers,
      payload: {
        id: "prov-mock",
        preset: "custom",
        label: "Mock Cloud",
        baseUrl: llmUrl,
        apiKeyRef: "key-mock",
        defaultModel: "mock-v1",
        supportsJsonMode: true
      }
    });

    const createOk = await app.inject({
      method: "POST",
      url: "/jobs",
      headers,
      payload: {
        filePath: path.join(fixturesDir, "sample-sales.xlsx"),
        mode: { kind: "llm", provider: "Mock Cloud", model: "mock-v1", profileId: "prov-mock" }
      }
    });
    const jobId = createOk.json().job.id as string;

    await app.inject({ method: "POST", url: "/tools/parse", headers, payload: { jobId } });
    await app.inject({ method: "POST", url: "/tools/analyze", headers, payload: { jobId } });
    const llmRes = await app.inject({ method: "POST", url: "/llm/chat", headers, payload: { jobId } });
    expect(llmRes.statusCode).toBe(200);
    const finRes = await app.inject({ method: "POST", url: "/tools/finalize", headers, payload: { jobId } });
    expect(finRes.statusCode).toBe(200);
    expect(finRes.json().result.summary[0].status).toBe("ok");
    expect(finRes.json().result.summary[1].status).toBe("number_mismatch");

    failMode = true;
    const createFail = await app.inject({
      method: "POST",
      url: "/jobs",
      headers,
      payload: {
        filePath: path.join(fixturesDir, "sample-sales.xlsx"),
        mode: { kind: "llm", provider: "Mock Cloud", model: "mock-v1", profileId: "prov-mock" }
      }
    });
    const failJobId = createFail.json().job.id as string;
    await app.inject({ method: "POST", url: "/tools/parse", headers, payload: { jobId: failJobId } });
    await app.inject({ method: "POST", url: "/tools/analyze", headers, payload: { jobId: failJobId } });
    const llmFail = await app.inject({
      method: "POST",
      url: "/llm/chat",
      headers,
      payload: { jobId: failJobId }
    });
    expect(llmFail.statusCode).toBe(500);
    const jobAfter = await app.inject({ method: "GET", url: `/jobs/${failJobId}`, headers });
    expect(jobAfter.json().job.status).toBe("failed");
    expect(jobAfter.json().job.error).toContain("Kuota provider habis");
  });
});
