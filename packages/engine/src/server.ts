import { timingSafeEqual } from "node:crypto";
import Fastify, { type FastifyInstance } from "fastify";
import {
  EngineHealthSchema,
  SpikeHelloRequestSchema,
  SpikeHelloResponseSchema,
  ToolHelloRequestSchema,
  ToolHelloResponseSchema
} from "@notulagentic/shared";

export interface EngineOptions {
  sessionToken: string;
  n8nUrl?: string;
  webhookSecret?: string;
  version?: string;
}

function safeTokenMatch(actual: string | undefined, expected: string): boolean {
  if (!actual) return false;
  const a = Buffer.from(actual, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export function createEngineServer(options: EngineOptions): FastifyInstance {
  const version = options.version ?? "0.1.0";
  const startedAt = Date.now();
  const app = Fastify({ logger: false });

  app.addHook("onRequest", async (request, reply) => {
    if (request.url === "/health" && request.method === "GET") {
      return;
    }
    const header = request.headers["x-na-token"];
    const token = Array.isArray(header) ? header[0] : header;
    if (!safeTokenMatch(token, options.sessionToken)) {
      return reply.code(401).send({ ok: false, error: "unauthorized" });
    }
  });

  app.get("/health", async () => {
    return EngineHealthSchema.parse({
      ok: true,
      service: "notulagentic-engine",
      version,
      pid: process.pid,
      uptimeSec: Number(((Date.now() - startedAt) / 1000).toFixed(2))
    });
  });

  app.post("/tools/hello", async (request, reply) => {
    const parsed = ToolHelloRequestSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        ok: false,
        error: "invalid_payload",
        issues: parsed.error.issues
      });
    }
    return ToolHelloResponseSchema.parse({
      ok: true,
      echoed: parsed.data.message,
      source: parsed.data.source,
      handledBy: "engine",
      pid: process.pid,
      timestamp: new Date().toISOString()
    });
  });

  app.post("/spike/hello", async (request, reply) => {
    const parsed = SpikeHelloRequestSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        ok: false,
        error: "invalid_payload",
        issues: parsed.error.issues
      });
    }

    if (!options.n8nUrl || !options.webhookSecret) {
      return reply.code(503).send({
        ok: false,
        error: "n8n_not_configured"
      });
    }

    const start = Date.now();
    const webhookUrl = `${options.n8nUrl.replace(/\/$/, "")}/webhook/na/hello`;
    const res = await fetch(webhookUrl, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-na-secret": options.webhookSecret
      },
      body: JSON.stringify({ message: parsed.data.message })
    });

    const text = await res.text();
    if (!res.ok) {
      return reply.code(502).send({
        ok: false,
        error: "n8n_webhook_failed",
        status: res.status,
        body: text.slice(0, 500)
      });
    }

    let rawJson: unknown;
    try {
      rawJson = JSON.parse(text);
    } catch {
      return reply.code(502).send({
        ok: false,
        error: "n8n_invalid_json",
        body: text.slice(0, 500)
      });
    }

    const n8nReply = ToolHelloResponseSchema.safeParse(rawJson);
    if (!n8nReply.success) {
      return reply.code(502).send({
        ok: false,
        error: "n8n_invalid_schema",
        issues: n8nReply.error.issues
      });
    }

    return SpikeHelloResponseSchema.parse({
      ok: true,
      enginePid: process.pid,
      workflowId: "na-hello-v1",
      n8nReply: n8nReply.data,
      roundTripMs: Date.now() - start
    });
  });

  return app;
}
