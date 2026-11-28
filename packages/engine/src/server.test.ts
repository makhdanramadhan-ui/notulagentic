import { afterEach, describe, expect, it } from "vitest";
import Fastify, { type FastifyInstance } from "fastify";
import { createEngineServer } from "./server.js";

const servers: FastifyInstance[] = [];

afterEach(async () => {
  while (servers.length > 0) {
    const s = servers.pop();
    if (s) await s.close();
  }
});

describe("engine server", () => {
  it("exposes /health without auth and protects /tools/hello", async () => {
    const app = createEngineServer({ sessionToken: "secret-token" });
    servers.push(app);

    const health = await app.inject({ method: "GET", url: "/health" });
    expect(health.statusCode).toBe(200);
    expect(health.json().ok).toBe(true);

    const unauth = await app.inject({
      method: "POST",
      url: "/tools/hello",
      payload: { message: "halo" }
    });
    expect(unauth.statusCode).toBe(401);

    const auth = await app.inject({
      method: "POST",
      url: "/tools/hello",
      headers: { "x-na-token": "secret-token" },
      payload: { message: "halo", source: "unit-test" }
    });
    expect(auth.statusCode).toBe(200);
    expect(auth.json()).toMatchObject({
      ok: true,
      echoed: "halo",
      source: "unit-test",
      handledBy: "engine"
    });
  });

  it("relays /spike/hello through n8n webhook with X-NA-Secret", async () => {
    const mockN8n = Fastify();
    servers.push(mockN8n);

    mockN8n.post("/webhook/na/hello", async (req, reply) => {
      if (req.headers["x-na-secret"] !== "webhook-secret") {
        return reply.code(401).send({ ok: false });
      }
      const body = req.body as { message: string };
      return {
        ok: true,
        echoed: body.message,
        source: "n8n",
        handledBy: "engine",
        pid: process.pid,
        timestamp: new Date().toISOString()
      };
    });

    const n8nUrl = await mockN8n.listen({ host: "127.0.0.1", port: 0 });
    const engine = createEngineServer({
      sessionToken: "session-123",
      n8nUrl,
      webhookSecret: "webhook-secret"
    });
    servers.push(engine);

    const res = await engine.inject({
      method: "POST",
      url: "/spike/hello",
      headers: { "x-na-token": "session-123" },
      payload: { message: "uji spike" }
    });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      ok: true,
      workflowId: "na-hello-v1",
      n8nReply: {
        ok: true,
        echoed: "uji spike",
        source: "n8n",
        handledBy: "engine"
      }
    });
  });
});
