import { randomInt, randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import {
  BLOCK_CATALOG,
  type ConnectionRecord,
  type MissedRunItem,
  type RoutinePlan,
  type RoutineRunEvent
} from "@notulagentic/shared";
import type { EngineStore } from "../store/database.js";
import { RoutineStore } from "../store/routineStore.js";
import { runRoutineBuilder } from "./builder.js";
import { compileRoutinePlan } from "./compile.js";
import {
  discoverTelegramChats,
  EMAIL_PRESETS,
  sendSmtpEmail,
  testConnection,
  type EmailConnectionConfig,
  type TelegramConnectionConfig
} from "./connections.js";
import { RoutineExecutor } from "./executor.js";
import { buildPermissionCard } from "./permissions.js";
import { TelegramCollector } from "./telegramCollector.js";
import { computeMissedRuns, computeNextRunAt } from "./timeRange.js";
import { validateRoutinePlan } from "./validate.js";

export interface RoutineRoutesOptions {
  engineStore: EngineStore;
  dataDir: string;
  n8nUrl?: string;
  resolveSecret: (ref?: string) => string | undefined;
  telegramApiBase?: string;
  onDeployWorkflow?: (opts: {
    action: "activate" | "pause" | "delete";
    routineId: string;
    workflow?: ReturnType<typeof compileRoutinePlan>;
    workflowId?: string | null;
  }) => Promise<{ workflowId?: string } | void>;
}

const pendingEmailCodes = new Map<string, { code: string; connectionId: string; address: string; expiresAt: number }>();

export function registerRoutineRoutes(
  app: FastifyInstance,
  opts: RoutineRoutesOptions
): { routineStore: RoutineStore; executor: RoutineExecutor; collector: TelegramCollector } {
  const routineStore = new RoutineStore(opts.engineStore.getRawDb());
  const executor = new RoutineExecutor(
    opts.engineStore,
    routineStore,
    opts.dataDir,
    opts.resolveSecret,
    opts.telegramApiBase
  );
  const collector = new TelegramCollector(
    routineStore,
    opts.resolveSecret,
    opts.telegramApiBase
  );

  const getValidationCtx = () => ({
    connections: routineStore.listConnections(),
    verifiedRecipients: routineStore.listVerifiedRecipients(),
    allowedFolders: routineStore.listAllowedFolders(),
    providers: opts.engineStore.listProviders(),
    globalLlmEnabled: true
  });

  app.get("/routines/catalog", async () => {
    return {
      ok: true,
      blocks: BLOCK_CATALOG.map((b) => ({
        id: b.id,
        kind: b.kind,
        title: b.title,
        titleEn: b.titleEn,
        description: b.description,
        input: b.input,
        output: b.output,
        requiresLlm: b.requiresLlm
      })),
      emailPresets: EMAIL_PRESETS
    };
  });

  app.get("/routines", async () => {
    return { ok: true, routines: routineStore.listRoutines() };
  });

  app.post("/routines", async (req, reply) => {
    const body = (req.body ?? {}) as {
      plan?: unknown;
      builderProfileId?: string;
      allowInvalidDraft?: boolean;
    };
    const validation = validateRoutinePlan(body.plan, getValidationCtx());
    if (!validation.valid && !body.allowInvalidDraft) {
      return reply.code(400).send({ ok: false, issues: validation.issues });
    }
    const plan = (validation.plan ?? body.plan) as RoutinePlan;
    const id = `rt-${randomUUID().slice(0, 10)}`;
    const nextRunAt = computeNextRunAt(plan.trigger, plan.timezone);
    const created = routineStore.createRoutine({
      id,
      plan,
      status: "draft",
      builderProfileId: body.builderProfileId ?? null,
      nextRunAt
    });
    return { ok: true, routine: created, issues: validation.issues };
  });

  app.get("/routines/missed", async () => {
    const now = new Date();
    const missed: MissedRunItem[] = [];
    for (const rt of routineStore.listRoutines()) {
      if (rt.status !== "active") continue;
      const since = rt.lastScheduledAt
        ? new Date(rt.lastScheduledAt)
        : rt.lastRunAt
          ? new Date(rt.lastRunAt)
          : new Date(rt.updatedAt);
      const timestamps = computeMissedRuns(rt.plan.trigger, rt.plan.timezone, since, now, 5);
      for (const ts of timestamps) {
        missed.push({
          routineId: rt.id,
          routineName: rt.name,
          scheduledFor: ts,
          missedRunPolicy: rt.missedRunPolicy
        });
      }
    }
    return { ok: true, missed };
  });

  app.post("/routines/validate", async (req) => {
    const body = (req.body ?? {}) as { plan?: unknown };
    const result = validateRoutinePlan(body.plan, getValidationCtx());
    return { ok: true, ...result };
  });

  app.post("/routines/builder", async (req, reply) => {
    const body = (req.body ?? {}) as {
      routineId?: string;
      message?: string;
      profileId?: string;
      timezone?: string;
    };
    if (!body.message?.trim()) {
      return reply.code(400).send({ ok: false, error: "Pesan tidak boleh kosong." });
    }
    const providers = opts.engineStore.listProviders();
    const profile =
      providers.find((p) => p.id === body.profileId) ?? providers[0];
    if (!profile) {
      return reply.code(400).send({
        ok: false,
        error: "Belum ada profil LLM di Pengaturan. Tambahkan profil LLM atau gunakan tab Penyusun Manual."
      });
    }

    const existing = body.routineId ? routineStore.getRoutine(body.routineId) : null;
    const history = existing
      ? routineStore.listMessages(existing.id).map((m) => ({ role: m.role, content: m.content }))
      : [];

    if (existing) {
      routineStore.addMessage({
        id: `msg-${randomUUID().slice(0, 10)}`,
        routineId: existing.id,
        role: "user",
        content: body.message.trim(),
        responseType: "text",
        createdAt: new Date().toISOString()
      });
    }

    const apiKey = profile.apiKeyRef ? opts.resolveSecret(profile.apiKeyRef) : undefined;
    const result = await runRoutineBuilder({
      message: body.message.trim(),
      profile,
      apiKey,
      history,
      ctx: {
        ...getValidationCtx(),
        timezone: body.timezone || existing?.plan.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Jakarta",
        existingPlan: existing?.plan
      }
    });

    if (existing) {
      const assistantText =
        result.response.type === "plan"
          ? result.response.explanation
          : result.response.type === "question"
            ? result.response.question
            : result.response.reason;
      routineStore.addMessage({
        id: `msg-${randomUUID().slice(0, 10)}`,
        routineId: existing.id,
        role: "assistant",
        content: assistantText,
        responseType: result.response.type,
        createdAt: new Date().toISOString()
      });
    }

    return { ok: true, ...result };
  });

  app.get("/routines/:id", async (req, reply) => {
    const { id } = req.params as { id: string };
    const routine = routineStore.getRoutine(id);
    if (!routine) return reply.code(404).send({ ok: false, error: "Routine tidak ditemukan." });
    return {
      ok: true,
      routine,
      runs: routineStore.listRuns(id, 30),
      messages: routineStore.listMessages(id),
      permissions: buildPermissionCard(routine.plan, {
        connections: routineStore.listConnections(),
        providers: opts.engineStore.listProviders()
      })
    };
  });

  app.patch("/routines/:id", async (req, reply) => {
    const { id } = req.params as { id: string };
    const existing = routineStore.getRoutine(id);
    if (!existing) return reply.code(404).send({ ok: false, error: "Routine tidak ditemukan." });
    const body = (req.body ?? {}) as {
      plan?: RoutinePlan;
      builderProfileId?: string | null;
    };
    const plan = body.plan ?? existing.plan;
    const nextRunAt = computeNextRunAt(plan.trigger, plan.timezone);
    const updated = routineStore.updateRoutine(id, {
      plan,
      builderProfileId: body.builderProfileId,
      nextRunAt
    });
    return { ok: true, routine: updated };
  });

  app.delete("/routines/:id", async (req, reply) => {
    const { id } = req.params as { id: string };
    const existing = routineStore.getRoutine(id);
    if (!existing) return reply.code(404).send({ ok: false, error: "Routine tidak ditemukan." });
    if (existing.workflowId && opts.onDeployWorkflow) {
      await opts.onDeployWorkflow({ action: "delete", routineId: id, workflowId: existing.workflowId });
    }
    routineStore.deleteRoutine(id);
    return { ok: true };
  });

  app.get("/routines/:id/permissions", async (req, reply) => {
    const { id } = req.params as { id: string };
    const routine = routineStore.getRoutine(id);
    if (!routine) return reply.code(404).send({ ok: false, error: "Routine tidak ditemukan." });
    return {
      ok: true,
      permissions: buildPermissionCard(routine.plan, {
        connections: routineStore.listConnections(),
        providers: opts.engineStore.listProviders()
      })
    };
  });

  app.post("/routines/:id/dry-run", async (req, reply) => {
    const { id } = req.params as { id: string };
    const routine = routineStore.getRoutine(id);
    if (!routine) return reply.code(404).send({ ok: false, error: "Routine tidak ditemukan." });
    const run = await executor.executeRoutine(routine, { triggerKind: "dry_run" });
    return { ok: true, run };
  });

  app.post("/routines/:id/run-now", async (req, reply) => {
    const { id } = req.params as { id: string };
    const body = (req.body ?? {}) as { triggerKind?: "manual" | "catchup"; scheduledFor?: string };
    const routine = routineStore.getRoutine(id);
    if (!routine) return reply.code(404).send({ ok: false, error: "Routine tidak ditemukan." });
    const run = await executor.executeRoutine(routine, {
      triggerKind: body.triggerKind ?? "manual",
      scheduledFor: body.scheduledFor ? new Date(body.scheduledFor) : undefined
    });
    return { ok: true, run };
  });

  app.post("/routines/:id/activate", async (req, reply) => {
    const { id } = req.params as { id: string };
    const routine = routineStore.getRoutine(id);
    if (!routine) return reply.code(404).send({ ok: false, error: "Routine tidak ditemukan." });
    const validation = validateRoutinePlan(routine.plan, getValidationCtx());
    if (!validation.valid) {
      return reply.code(400).send({ ok: false, issues: validation.issues });
    }
    const compiled = compileRoutinePlan(routine.id, routine.plan);
    let workflowId = compiled.id;
    if (opts.onDeployWorkflow) {
      const deployed = await opts.onDeployWorkflow({
        action: "activate",
        routineId: routine.id,
        workflow: compiled,
        workflowId: routine.workflowId
      });
      if (deployed?.workflowId) workflowId = deployed.workflowId;
    }
    const nextRunAt = computeNextRunAt(routine.plan.trigger, routine.plan.timezone);
    const updated = routineStore.updateRoutine(routine.id, {
      status: "active",
      workflowId,
      workflowHash: compiled.hash,
      editedInN8n: false,
      nextRunAt
    });
    return { ok: true, routine: updated, workflowId };
  });

  app.post("/routines/:id/pause", async (req, reply) => {
    const { id } = req.params as { id: string };
    const routine = routineStore.getRoutine(id);
    if (!routine) return reply.code(404).send({ ok: false, error: "Routine tidak ditemukan." });
    if (routine.workflowId && opts.onDeployWorkflow) {
      await opts.onDeployWorkflow({
        action: "pause",
        routineId: routine.id,
        workflowId: routine.workflowId
      });
    }
    const updated = routineStore.updateRoutine(routine.id, { status: "paused" });
    return { ok: true, routine: updated };
  });

  app.post("/routines/pause-all", async () => {
    let count = 0;
    for (const rt of routineStore.listRoutines()) {
      if (rt.status !== "active") continue;
      if (rt.workflowId && opts.onDeployWorkflow) {
        await opts.onDeployWorkflow({
          action: "pause",
          routineId: rt.id,
          workflowId: rt.workflowId
        });
      }
      routineStore.updateRoutine(rt.id, { status: "paused" });
      count += 1;
    }
    return { ok: true, pausedCount: count };
  });

  app.get("/routines/:id/runs", async (req) => {
    const { id } = req.params as { id: string };
    return { ok: true, runs: routineStore.listRuns(id, 50) };
  });

  app.delete("/routines/:id/messages", async (req) => {
    const { id } = req.params as { id: string };
    routineStore.clearMessages(id);
    return { ok: true };
  });

  app.get("/routine-runs/:runId/events", async (req, reply) => {
    const { runId } = req.params as { runId: string };
    reply.raw.writeHead(200, {
      "content-type": "text/event-stream",
      "cache-control": "no-cache",
      connection: "keep-alive"
    });
    const unsub = executor.onRunEvent(runId, (ev: RoutineRunEvent) => {
      reply.raw.write(`data: ${JSON.stringify(ev)}\n\n`);
      if (ev.status === "finished" || ev.status === "error") {
        unsub();
        reply.raw.end();
      }
    });
    req.raw.on("close", () => {
      unsub();
    });
    return reply;
  });

  app.post("/routine-steps/:block", async (req, reply) => {
    const { block } = req.params as { block: string };
    const body = (req.body ?? {}) as {
      routineId?: string;
      runId?: string;
      blockId?: string;
      params?: Record<string, unknown>;
    };
    if (!body.routineId) {
      return reply.code(400).send({ ok: false, error: "routineId wajib diisi." });
    }
    const res = await executor.executeSingleStepHttp({
      routineId: body.routineId,
      runId: body.runId ?? "",
      block,
      blockId: body.blockId ?? block,
      params: body.params ?? {}
    });
    return res;
  });

  app.get("/connections", async () => {
    return {
      ok: true,
      connections: routineStore.listConnections(),
      allowedFolders: routineStore.listAllowedFolders(),
      verifiedRecipients: routineStore.listVerifiedRecipients()
    };
  });

  app.post("/connections", async (req, reply) => {
    const body = (req.body ?? {}) as {
      id?: string;
      kind?: ConnectionRecord["kind"];
      label?: string;
      config?: Record<string, unknown>;
    };
    if (!body.kind || !body.label?.trim()) {
      return reply.code(400).send({ ok: false, error: "kind dan label koneksi wajib diisi." });
    }
    const id = body.id || `conn-${body.kind}-${randomUUID().slice(0, 8)}`;
    const config = body.config ?? {};
    const saved = routineStore.saveConnection({
      id,
      kind: body.kind,
      label: body.label.trim(),
      config,
      status: body.kind === "folder" ? "ok" : "untested"
    });

    if (body.kind === "folder" && typeof config.path === "string" && config.path.trim()) {
      routineStore.addAllowedFolder(`af-${randomUUID().slice(0, 8)}`, config.path.trim());
    }
    if (body.kind === "email" && typeof config.email === "string" && config.email.includes("@")) {
      routineStore.addVerifiedRecipient({
        id: `vr-${randomUUID().slice(0, 8)}`,
        connectionId: saved.id,
        kind: "email",
        address: config.email.trim(),
        displayName: body.label.trim(),
        verifiedAt: new Date().toISOString()
      });
    }
    return { ok: true, connection: saved };
  });

  app.delete("/connections/:id", async (req) => {
    const { id } = req.params as { id: string };
    routineStore.deleteConnection(id);
    return { ok: true };
  });

  app.post("/connections/:id/test", async (req, reply) => {
    const { id } = req.params as { id: string };
    const conn = routineStore.getConnection(id);
    if (!conn) return reply.code(404).send({ ok: false, error: "Koneksi tidak ditemukan." });
    try {
      const result = await testConnection(conn, opts.resolveSecret, opts.telegramApiBase);
      routineStore.updateConnectionStatus(id, result.ok ? "ok" : "error");
      if (!result.ok) {
        for (const rt of routineStore.listRoutines()) {
          if (JSON.stringify(rt.plan).includes(id) && rt.status === "active") {
            routineStore.updateRoutine(rt.id, { status: "needs_attention" });
          }
        }
      }
      return { ok: result.ok, detail: result.detail, extra: result.extra };
    } catch (err) {
      routineStore.updateConnectionStatus(id, "error");
      return { ok: false, detail: err instanceof Error ? err.message : String(err) };
    }
  });

  app.post("/connections/:id/telegram/discover", async (req, reply) => {
    const { id } = req.params as { id: string };
    const conn = routineStore.getConnection(id);
    if (!conn || conn.kind !== "telegram") {
      return reply.code(404).send({ ok: false, error: "Koneksi Telegram tidak ditemukan." });
    }
    const cfg = conn.config as unknown as TelegramConnectionConfig;
    const token = opts.resolveSecret(cfg.secretRef ?? `conn-${conn.id}`);
    if (!token) return reply.code(400).send({ ok: false, error: "Token bot belum disimpan." });
    const chats = await discoverTelegramChats(token, opts.telegramApiBase);
    return { ok: true, chats };
  });

  app.post("/verified-recipients/request-email-code", async (req, reply) => {
    const body = (req.body ?? {}) as { connectionId?: string; address?: string };
    if (!body.connectionId || !body.address) {
      return reply.code(400).send({ ok: false, error: "connectionId dan address wajib diisi." });
    }
    const conn = routineStore.getConnection(body.connectionId);
    if (!conn || conn.kind !== "email") {
      return reply.code(404).send({ ok: false, error: "Koneksi email tidak ditemukan." });
    }
    const cfg = conn.config as unknown as EmailConnectionConfig;
    const password = opts.resolveSecret(cfg.secretRef ?? `conn-${conn.id}`);
    if (!password) return reply.code(400).send({ ok: false, error: "Password SMTP belum disimpan." });
    const code = String(randomInt(100000, 999999));
    pendingEmailCodes.set(`${conn.id}:${body.address.toLowerCase()}`, {
      code,
      connectionId: conn.id,
      address: body.address,
      expiresAt: Date.now() + 10 * 60_000
    });
    await sendSmtpEmail({
      config: cfg,
      password,
      to: [body.address],
      subject: "Kode Verifikasi Penerima NotulAgentic",
      text: `Kode verifikasi 6 digit Anda: ${code}\nBerlaku 10 menit.`
    });
    return { ok: true };
  });

  app.post("/verified-recipients/confirm-email-code", async (req, reply) => {
    const body = (req.body ?? {}) as {
      connectionId?: string;
      address?: string;
      code?: string;
      displayName?: string;
    };
    const key = `${body.connectionId ?? ""}:${(body.address ?? "").toLowerCase()}`;
    const entry = pendingEmailCodes.get(key);
    if (!entry || entry.code !== body.code || Date.now() > entry.expiresAt) {
      return reply.code(400).send({ ok: false, error: "Kode verifikasi salah atau kedaluwarsa." });
    }
    pendingEmailCodes.delete(key);
    const saved = routineStore.addVerifiedRecipient({
      id: `vr-${randomUUID().slice(0, 8)}`,
      connectionId: entry.connectionId,
      kind: "email",
      address: entry.address,
      displayName: body.displayName?.trim() || entry.address,
      verifiedAt: new Date().toISOString()
    });
    return { ok: true, recipient: saved };
  });

  app.post("/verified-recipients/telegram", async (req, reply) => {
    const body = (req.body ?? {}) as {
      connectionId?: string;
      chatId?: string;
      displayName?: string;
    };
    if (!body.connectionId || !body.chatId) {
      return reply.code(400).send({ ok: false, error: "connectionId dan chatId wajib diisi." });
    }
    const saved = routineStore.addVerifiedRecipient({
      id: `vr-${randomUUID().slice(0, 8)}`,
      connectionId: body.connectionId,
      kind: "telegram_chat",
      address: body.chatId,
      displayName: body.displayName?.trim() || body.chatId,
      verifiedAt: new Date().toISOString()
    });
    return { ok: true, recipient: saved };
  });

  return { routineStore, executor, collector };
}
