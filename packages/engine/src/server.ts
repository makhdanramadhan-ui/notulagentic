import { timingSafeEqual } from "node:crypto";
import Fastify, { type FastifyInstance } from "fastify";
import { z } from "zod";
import {
  CliAgentSchema,
  CreateJobRequestSchema,
  EngineHealthSchema,
  InputTypeSchema,
  JobStatusSchema,
  PresetIdSchema,
  ProviderProfileSchema,
  SpikeHelloRequestSchema,
  SpikeHelloResponseSchema,
  ToolHelloRequestSchema,
  ToolHelloResponseSchema
} from "@notulagentic/shared";
import { exportResultToDocx } from "./export/docx.js";
import { exportResultToMarkdown } from "./export/markdown.js";
import { createN8nDeployer } from "./routines/n8nDeployer.js";
import { registerRoutineRoutes } from "./routines/routes.js";
import { modelCatalogKey, registerChatRoutes } from "./chat/routes.js";
import { JobCancelledError, JobCoordinator, JobNotFoundError } from "./jobs/coordinator.js";
import {
  callChatCompletion,
  detectLocalProviders,
  listProviderModels
} from "./llm/client.js";
import { cliAgentStatus, listCliModels } from "./llm/cliAgents.js";
import { PROVIDER_PRESETS } from "./llm/presets.js";
import { detectFile } from "./parsers/detect.js";
import { EngineStore } from "./store/database.js";

export interface EngineOptions {
  sessionToken: string;
  dbPath?: string;
  dataDir?: string;
  n8nUrl?: string;
  webhookSecret?: string;
  version?: string;
  telegramApiBase?: string;
  n8nOwnerEmail?: string;
  n8nOwnerPassword?: string;
}

const ToolJobIdSchema = z.object({
  jobId: z.string().min(1)
});

const ToolFailSchema = z.object({
  jobId: z.string().min(1),
  error: z.string().min(1)
});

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
  const store = new EngineStore(options.dbPath ?? ":memory:");
  const coordinator = new JobCoordinator(store);
  const app = Fastify({ logger: false });

  app.addHook("onClose", async () => {
    store.close();
  });

  app.addHook("onRequest", async (request, reply) => {
    const urlPath = request.url.split("?")[0];
    if (urlPath === "/health" && request.method === "GET") {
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

  app.post("/files/detect", async (request, reply) => {
    const body = request.body as { filePath?: string; inputType?: string };
    if (!body?.filePath) {
      return reply.code(400).send({ ok: false, error: "filePath is required" });
    }
    try {
      const hint = InputTypeSchema.safeParse(body.inputType).data;
      const detected = detectFile(body.filePath, hint);
      return { ok: true, detected };
    } catch (err) {
      return reply.code(400).send({
        ok: false,
        error: err instanceof Error ? err.message : String(err)
      });
    }
  });

  app.get("/jobs/:id/export", async (request, reply) => {
    const { id } = request.params as { id: string };
    const q = request.query as { format?: string };
    const job = store.getJob(id);
    const result = store.getResult(id);
    if (!job || !result) {
      return reply.code(404).send({ ok: false, error: "result_not_found" });
    }
    if (q.format === "docx") {
      const buf = await exportResultToDocx(job, result);
      return reply
        .header(
          "content-type",
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        )
        .header("content-disposition", `attachment; filename="${job.fileName}.docx"`)
        .send(buf);
    }
    const md = exportResultToMarkdown(job, result);
    return reply.header("content-type", "text/markdown; charset=utf-8").send(md);
  });

  app.patch("/jobs/:id/tasks/:taskId", async (request, reply) => {
    const { id, taskId } = request.params as { id: string; taskId: string };
    const result = store.getResult(id);
    if (!result || !result.tasks) {
      return reply.code(404).send({ ok: false, error: "result_not_found" });
    }
    const patch = request.body as {
      what?: string;
      who?: string;
      due?: string;
      done?: boolean;
    };
    const task = result.tasks.find((t) => t.id === taskId);
    if (!task) {
      return reply.code(404).send({ ok: false, error: "task_not_found" });
    }
    if (typeof patch.what === "string" && patch.what.trim()) task.what = patch.what.trim();
    if (typeof patch.who === "string") task.who = patch.who.trim() || undefined;
    if (typeof patch.due === "string") task.due = patch.due.trim() || undefined;
    if (typeof patch.done === "boolean") task.done = patch.done;

    store.saveResult(result);
    return { ok: true, task };
  });

  app.post("/jobs", async (request, reply) => {
    const parsed = CreateJobRequestSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ ok: false, error: "invalid_payload", issues: parsed.error.issues });
    }

    let job;
    try {
      job = coordinator.createJob(parsed.data);
    } catch (err) {
      return reply.code(400).send({
        ok: false,
        error: err instanceof Error ? err.message : String(err)
      });
    }

    const useN8n = Boolean(options.n8nUrl && options.webhookSecret && !parsed.data.runDirect);
    if (useN8n) {
      const webhookUrl = `${options.n8nUrl!.replace(/\/$/, "")}/webhook/na/${job.inputType}`;
      void fetch(webhookUrl, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-na-secret": options.webhookSecret!
        },
        body: JSON.stringify({ jobId: job.id, mode: job.mode })
      }).catch((err: unknown) => {
        const msg = err instanceof Error ? err.message : String(err);
        coordinator.stepFail(job.id, `Gagal menghubungi workflow n8n: ${msg}`);
      });
    } else if (parsed.data.runDirect) {
      void coordinator.runDeterministicDirect(job.id).catch(() => {
        // Error already persisted and emitted by coordinator.
      });
    }

    return reply.code(201).send({ ok: true, job });
  });

  app.get("/jobs", async (request) => {
    const q = request.query as Record<string, string | undefined>;
    const inputType = InputTypeSchema.safeParse(q.inputType).data;
    const status = JobStatusSchema.safeParse(q.status).data;
    const modeKind = q.mode === "deterministic" || q.mode === "llm" ? q.mode : undefined;
    const jobs = store.listJobs({
      search: q.search,
      inputType,
      status,
      modeKind
    });
    return { ok: true, jobs };
  });

  app.get("/jobs/:id", async (request, reply) => {
    const { id } = request.params as { id: string };
    const job = store.getJob(id);
    if (!job) {
      return reply.code(404).send({ ok: false, error: "job_not_found" });
    }
    const result = store.getResult(id);
    return { ok: true, job, result };
  });

  app.delete("/jobs/:id", async (request, reply) => {
    const { id } = request.params as { id: string };
    const deleted = store.deleteJob(id);
    if (!deleted) {
      return reply.code(404).send({ ok: false, error: "job_not_found" });
    }
    return { ok: true };
  });

  app.delete("/jobs", async () => {
    const deletedCount = store.deleteAllJobs();
    return { ok: true, deletedCount };
  });

  app.post("/jobs/:id/cancel", async (request, reply) => {
    const { id } = request.params as { id: string };
    try {
      const job = coordinator.cancelJob(id);
      return { ok: true, job };
    } catch (err) {
      if (err instanceof JobNotFoundError) {
        return reply.code(404).send({ ok: false, error: "job_not_found" });
      }
      throw err;
    }
  });

  app.get("/jobs/:id/events", async (request, reply) => {
    const { id } = request.params as { id: string };
    const job = store.getJob(id);
    if (!job) {
      return reply.code(404).send({ ok: false, error: "job_not_found" });
    }

    reply.raw.writeHead(200, {
      "content-type": "text/event-stream",
      "cache-control": "no-cache",
      connection: "keep-alive"
    });

    const writeEvent = (payload: unknown) => {
      reply.raw.write(`data: ${JSON.stringify(payload)}\n\n`);
    };

    writeEvent({
      jobId: job.id,
      status: job.status,
      stage: job.stage,
      message: job.message ?? "",
      timestamp: new Date().toISOString()
    });

    if (job.status === "completed" || job.status === "failed" || job.status === "cancelled") {
      reply.raw.end();
      return reply;
    }

    const unsubscribe = coordinator.subscribe(id, (ev) => {
      writeEvent(ev);
      if (ev.status === "completed" || ev.status === "failed" || ev.status === "cancelled") {
        unsubscribe();
        reply.raw.end();
      }
    });

    request.raw.on("close", () => {
      unsubscribe();
    });

    return reply;
  });

  const handleToolError = (err: unknown, reply: import("fastify").FastifyReply) => {
    if (err instanceof JobCancelledError) {
      return reply.code(409).send({ ok: false, error: "job_cancelled" });
    }
    if (err instanceof JobNotFoundError) {
      return reply.code(404).send({ ok: false, error: "job_not_found" });
    }
    return reply.code(500).send({
      ok: false,
      error: err instanceof Error ? err.message : String(err)
    });
  };

  app.post("/tools/parse", async (request, reply) => {
    const parsed = ToolJobIdSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ ok: false, error: "invalid_payload" });
    }
    try {
      const data = await coordinator.stepParse(parsed.data.jobId);
      return { ok: true, ...data };
    } catch (err) {
      return handleToolError(err, reply);
    }
  });

  app.post("/tools/analyze", async (request, reply) => {
    const parsed = ToolJobIdSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ ok: false, error: "invalid_payload" });
    }
    try {
      return await coordinator.stepAnalyze(parsed.data.jobId);
    } catch (err) {
      return handleToolError(err, reply);
    }
  });

  app.post("/tools/finalize", async (request, reply) => {
    const parsed = ToolJobIdSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ ok: false, error: "invalid_payload" });
    }
    try {
      const result = await coordinator.stepFinalize(parsed.data.jobId);
      return { ok: true, result };
    } catch (err) {
      return handleToolError(err, reply);
    }
  });

  app.post("/tools/fail", async (request, reply) => {
    const parsed = ToolFailSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ ok: false, error: "invalid_payload" });
    }
    try {
      const job = coordinator.stepFail(parsed.data.jobId, parsed.data.error);
      return { ok: true, job };
    } catch (err) {
      return handleToolError(err, reply);
    }
  });

  app.post("/internal/keys", async (request, reply) => {
    const body = request.body as { ref?: string; apiKey?: string };
    if (!body?.ref || typeof body.apiKey !== "string") {
      return reply.code(400).send({ ok: false, error: "invalid_key_payload" });
    }
    coordinator.setApiKey(body.ref, body.apiKey);
    return { ok: true };
  });

  app.delete("/internal/keys/:ref", async (request) => {
    const { ref } = request.params as { ref: string };
    coordinator.deleteApiKey(ref);
    return { ok: true };
  });

  app.get("/llm/presets", async () => {
    return { ok: true, presets: PROVIDER_PRESETS };
  });

  app.get("/llm/local/detect", async () => {
    const detected = await detectLocalProviders();
    return { ok: true, ...detected };
  });

  app.post("/llm/models", async (request, reply) => {
    const body = request.body as {
      baseUrl?: string;
      apiKeyRef?: string;
      apiKey?: string;
      preset?: string;
      profileId?: string;
      cliAgent?: string;
    };
    const stored = body?.profileId
      ? store.listProviders().find((p) => p.id === body.profileId)
      : undefined;
    const cliAgent = CliAgentSchema.safeParse(body?.cliAgent ?? stored?.cliAgent).data;
    if (cliAgent && (body?.cliAgent || stored?.connection === "cli")) {
      try {
        const models = await listCliModels(cliAgent);
        if (stored) store.setSetting(modelCatalogKey(stored.id), models);
        return { ok: true, models };
      } catch (err) {
        return reply.code(502).send({
          ok: false,
          error: err instanceof Error ? err.message : String(err)
        });
      }
    }
    const baseUrl = body?.baseUrl ?? stored?.baseUrl;
    if (!baseUrl) {
      return reply.code(400).send({ ok: false, error: "baseUrl is required" });
    }
    try {
      const key = body.apiKey || coordinator.getApiKey(body.apiKeyRef ?? stored?.apiKeyRef);
      const preset = PresetIdSchema.safeParse(body.preset ?? stored?.preset).data;
      const models = await listProviderModels(baseUrl, key, preset);
      if (stored) store.setSetting(modelCatalogKey(stored.id), models);
      return { ok: true, models };
    } catch (err) {
      return reply.code(502).send({
        ok: false,
        error: err instanceof Error ? err.message : String(err)
      });
    }
  });

  app.get("/llm/cli/:agent/status", async (request, reply) => {
    const agent = CliAgentSchema.safeParse((request.params as { agent?: string }).agent);
    if (!agent.success) return reply.code(400).send({ ok: false, error: "invalid_agent" });
    return { ok: true, status: await cliAgentStatus(agent.data) };
  });

  app.post("/llm/test", async (request, reply) => {
    const body = request.body as { profile?: unknown; apiKey?: string };
    const parsed = ProviderProfileSchema.safeParse(body?.profile);
    if (!parsed.success) {
      return reply.code(400).send({ ok: false, error: "invalid_profile" });
    }
    try {
      const key = body.apiKey ?? coordinator.getApiKey(parsed.data.apiKeyRef);
      const res = await callChatCompletion({
        profile: parsed.data,
        apiKey: key,
        temperature: 0,
        maxTokens: 32,
        messages: [{ role: "user", content: 'Reply with OK in one word.' }]
      });
      return { ok: true, latencyMs: res.latencyMs, reply: res.content.slice(0, 120) };
    } catch (err) {
      return reply.code(502).send({
        ok: false,
        error: err instanceof Error ? err.message : String(err)
      });
    }
  });

  app.post("/llm/chat", async (request, reply) => {
    const parsed = ToolJobIdSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ ok: false, error: "invalid_payload" });
    }
    try {
      return await coordinator.stepLlm(parsed.data.jobId);
    } catch (err) {
      return handleToolError(err, reply);
    }
  });

  app.get("/providers", async () => {
    return { ok: true, providers: store.listProviders() };
  });

  app.post("/providers", async (request, reply) => {
    const parsed = ProviderProfileSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ ok: false, error: "invalid_payload", issues: parsed.error.issues });
    }
    const profile = store.upsertProvider(parsed.data);
    return { ok: true, provider: profile };
  });

  app.delete("/providers/:id", async (request, reply) => {
    const { id } = request.params as { id: string };
    const deleted = store.deleteProvider(id);
    if (!deleted) return reply.code(404).send({ ok: false, error: "provider_not_found" });
    return { ok: true };
  });

  app.get("/settings/:key", async (request) => {
    const { key } = request.params as { key: string };
    return { ok: true, key, value: store.getSetting(key) };
  });

  app.put("/settings/:key", async (request) => {
    const { key } = request.params as { key: string };
    const body = request.body as { value?: unknown };
    store.setSetting(key, body?.value ?? null);
    return { ok: true, key, value: body?.value ?? null };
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

  registerChatRoutes(app, { engineStore: store, getApiKey: (ref) => coordinator.getApiKey(ref) });

  const { collector } = registerRoutineRoutes(app, {
    engineStore: store,
    dataDir: options.dataDir ?? process.env.NA_DATA_DIR ?? process.cwd(),
    n8nUrl: options.n8nUrl,
    resolveSecret: (ref) => coordinator.getApiKey(ref),
    telegramApiBase: options.telegramApiBase,
    onDeployWorkflow: createN8nDeployer({
      n8nUrl: options.n8nUrl,
      ownerEmail: options.n8nOwnerEmail ?? process.env.NA_N8N_OWNER_EMAIL,
      ownerPassword: options.n8nOwnerPassword ?? process.env.NA_N8N_OWNER_PASSWORD
    })
  });

  if (options.dbPath && options.dbPath !== ":memory:") {
    collector.start(20_000);
  }

  app.addHook("onClose", async () => {
    collector.stop();
  });

  return app;
}
