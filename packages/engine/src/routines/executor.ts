import { EventEmitter } from "node:events";
import { createHash, randomUUID } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync
} from "node:fs";
import path from "node:path";
import type {
  BlockInstance,
  JobRecord,
  ReasoningEffort,
  Result,
  RoutineRecord,
  RoutineRunEvent,
  RoutineRunRecord,
  RoutineRunTrigger,
  TimeRange
} from "@notulagentic/shared";
import { buildDeterministicResult } from "../analyze/index.js";
import { exportResultToDocx } from "../export/docx.js";
import { exportResultToMarkdown } from "../export/markdown.js";
import { withModelChoice } from "../llm/client.js";
import { enrichResultWithLlm } from "../llm/pipeline.js";
import { parseFile } from "../parsers/index.js";
import type { EngineStore } from "../store/database.js";
import type { RoutineStore } from "../store/routineStore.js";
import {
  fetchImapEmails,
  sendSmtpEmail,
  sendTelegramMessage,
  type EmailConnectionConfig,
  type FolderConnectionConfig,
  type TelegramConnectionConfig
} from "./connections.js";
import { computeNextRunAt, resolveTimeRange } from "./timeRange.js";

export interface RoutineItem {
  key: string;
  source: string;
  fileName?: string;
  filePath?: string;
  subject?: string;
  from?: string;
  text: string;
  sizeBytes: number;
  timestamp: string;
}

export interface RunExecutionState {
  runId: string;
  routineId: string;
  dryRun: boolean;
  items: RoutineItem[];
  results: Array<{ itemKey: string; fileName: string; sizeBytes: number; jobId?: string; result: Result }>;
  digest?: { fileName: string; result: Result };
  value?: number;
  outputs: Array<Record<string, unknown>>;
  gaps: string[];
  tempDir: string;
  stoppedEmpty: boolean;
  rangeStart: Date;
  rangeEnd: Date;
}

function renderTemplate(template: string, vars: Record<string, string>): string {
  return template.replace(/\{(routineName|date|rangeStart|rangeEnd|itemCount)\}/g, (_m, k: string) => {
    return vars[k] ?? "";
  });
}

function sanitizeFileName(name: string): string {
  return name.replace(/[<>:"/\\|?*]+/g, "-").trim() || "notulagentic-output";
}

function uniqueFilePath(dir: string, baseName: string, ext: string): string {
  const clean = sanitizeFileName(baseName);
  let candidate = path.join(dir, `${clean}.${ext}`);
  let n = 2;
  while (existsSync(candidate)) {
    candidate = path.join(dir, `${clean}-${n}.${ext}`);
    n += 1;
  }
  return candidate;
}

function parseAmountValue(raw: string): number {
  const lower = raw.toLowerCase().replace(/rp\.?|idr|usd|\$/g, "").trim();
  const mult = lower.includes("miliar")
    ? 1_000_000_000
    : lower.includes("juta") || lower.includes("jt")
      ? 1_000_000
      : lower.includes("ribu") || lower.includes("rb")
        ? 1_000
        : 1;
  const numStr = lower.replace(/[^0-9.,]/g, "").replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", ".");
  const val = Number.parseFloat(numStr);
  return Number.isFinite(val) ? val * mult : 0;
}

function collectFolderFiles(
  folderPath: string,
  recursive: boolean,
  fileTypes: string[],
  start: Date,
  end: Date,
  maxItems: number
): RoutineItem[] {
  const out: RoutineItem[] = [];
  const exts = new Set(fileTypes.map((t) => `.${t.toLowerCase()}`));

  const walk = (dir: string) => {
    if (out.length >= maxItems || !existsSync(dir)) return;
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (out.length >= maxItems) break;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (recursive) walk(full);
        continue;
      }
      const ext = path.extname(entry.name).toLowerCase();
      if (exts.size > 0 && !exts.has(ext)) continue;
      const st = statSync(full);
      if (st.mtimeMs < start.getTime() || st.mtimeMs > end.getTime()) continue;
      const hash = createHash("sha256").update(readFileSync(full)).digest("hex").slice(0, 16);
      out.push({
        key: `file:${hash}`,
        source: "folder",
        fileName: entry.name,
        filePath: full,
        text: "",
        sizeBytes: st.size,
        timestamp: st.mtime.toISOString()
      });
    }
  };

  walk(folderPath);
  return out;
}

export class RoutineExecutor {
  private readonly events = new EventEmitter();

  constructor(
    private readonly engineStore: EngineStore,
    private readonly routineStore: RoutineStore,
    private readonly dataDir: string,
    private readonly resolveSecret: (ref?: string) => string | undefined,
    private readonly telegramApiBase = "https://api.telegram.org"
  ) {}

  onRunEvent(runId: string, listener: (ev: RoutineRunEvent) => void): () => void {
    const channel = `run:${runId}`;
    this.events.on(channel, listener);
    return () => this.events.off(channel, listener);
  }

  private emit(ev: Omit<RoutineRunEvent, "timestamp">): void {
    this.events.emit(`run:${ev.runId}`, {
      ...ev,
      timestamp: new Date().toISOString()
    });
  }

  async executeRoutine(
    routine: RoutineRecord,
    opts: { triggerKind: RoutineRunTrigger; scheduledFor?: Date }
  ): Promise<RoutineRunRecord> {
    const dryRun = opts.triggerKind === "dry_run";

    if (!dryRun && this.routineStore.hasRunningRun(routine.id)) {
      const skipped = this.routineStore.createRun({
        id: `run-${randomUUID().slice(0, 12)}`,
        routineId: routine.id,
        triggerKind: opts.triggerKind,
        scheduledFor: (opts.scheduledFor ?? new Date()).toISOString(),
        status: "skipped_overlap",
        itemsCount: 0,
        jobIds: [],
        outputs: [],
        gaps: [],
        startedAt: new Date().toISOString(),
        finishedAt: new Date().toISOString()
      });
      return skipped;
    }

    const runId = `run-${randomUUID().slice(0, 12)}`;
    const anchor = opts.scheduledFor ?? new Date();
    const tempDir = path.join(this.dataDir, "tmp", "runs", runId);
    mkdirSync(tempDir, { recursive: true });

    this.routineStore.createRun({
      id: runId,
      routineId: routine.id,
      triggerKind: opts.triggerKind,
      scheduledFor: anchor.toISOString(),
      status: "running",
      itemsCount: 0,
      jobIds: [],
      outputs: [],
      gaps: [],
      startedAt: new Date().toISOString()
    });

    const state: RunExecutionState = {
      runId,
      routineId: routine.id,
      dryRun,
      items: [],
      results: [],
      outputs: [],
      gaps: [],
      tempDir,
      stoppedEmpty: false,
      rangeStart: anchor,
      rangeEnd: anchor
    };

    this.emit({
      runId,
      routineId: routine.id,
      status: "started",
      message: dryRun ? "Memulai uji coba routine..." : "Menjalankan routine..."
    });

    try {
      for (const step of routine.plan.steps) {
        if (state.stoppedEmpty) break;
        await this.executeStep(routine, state, step, anchor);
      }

      if (!dryRun && !state.stoppedEmpty) {
        for (const item of state.items) {
          this.routineStore.markItemProcessed(routine.id, item.key);
        }
      }

      const finalStatus = state.stoppedEmpty ? "skipped_empty" : "success";
      const jobIds = state.results.map((r) => r.jobId).filter((id): id is string => Boolean(id));
      const updated = this.routineStore.updateRun(runId, {
        status: finalStatus,
        itemsCount: state.items.length,
        jobIds,
        outputs: state.outputs,
        gaps: state.gaps,
        finishedAt: new Date().toISOString()
      })!;

      if (!dryRun) {
        const nextRunAt = computeNextRunAt(routine.plan.trigger, routine.plan.timezone, new Date());
        this.routineStore.updateRoutine(routine.id, {
          lastRunAt: new Date().toISOString(),
          lastScheduledAt: anchor.toISOString(),
          nextRunAt
        });
      }

      this.emit({
        runId,
        routineId: routine.id,
        status: "finished",
        message: state.stoppedEmpty
          ? "Selesai (tidak ada item baru)."
          : `Selesai (${state.items.length} item diproses).`
      });
      return updated;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      const updated = this.routineStore.updateRun(runId, {
        status: "error",
        itemsCount: state.items.length,
        outputs: state.outputs,
        gaps: state.gaps,
        error: message,
        finishedAt: new Date().toISOString()
      })!;
      this.emit({
        runId,
        routineId: routine.id,
        status: "error",
        message
      });
      return updated;
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  }

  private async executeStep(
    routine: RoutineRecord,
    state: RunExecutionState,
    step: BlockInstance,
    anchor: Date
  ): Promise<void> {
    this.emit({
      runId: state.runId,
      routineId: routine.id,
      blockId: step.id,
      block: step.block,
      status: "step_started",
      message: `Menjalankan ${step.block}...`
    });

    const p = step.params;
    const tz = routine.plan.timezone;
    const lastRun = routine.lastRunAt ? new Date(routine.lastRunAt) : null;

    if (step.block === "source.folder" || step.block === "source.whatsapp_export") {
      const conn = this.routineStore.getConnection(String(p.connectionId ?? ""));
      if (!conn) throw new Error("Koneksi folder tidak ditemukan.");
      const cfg = conn.config as unknown as FolderConnectionConfig;
      const range = (p.range as TimeRange | undefined) ?? { kind: "previous_day" };
      const { start, end } = resolveTimeRange(range, anchor, tz, lastRun);
      state.rangeStart = start;
      state.rangeEnd = end;
      const types =
        step.block === "source.whatsapp_export"
          ? ["txt", "zip"]
          : Array.isArray(p.fileTypes)
            ? (p.fileTypes as string[])
            : [];
      const found = collectFolderFiles(
        cfg.path,
        Boolean(p.recursive),
        types,
        start,
        end,
        Number(p.maxItems ?? 50)
      );
      state.items.push(...found);
    } else if (step.block === "source.email") {
      const conn = this.routineStore.getConnection(String(p.connectionId ?? ""));
      if (!conn) throw new Error("Koneksi email tidak ditemukan.");
      const cfg = conn.config as unknown as EmailConnectionConfig;
      const password = this.resolveSecret(cfg.secretRef ?? `conn-${conn.id}`);
      if (!password) throw new Error(`Password aplikasi untuk ${conn.label} belum tersedia.`);
      const range = (p.range as TimeRange | undefined) ?? { kind: "previous_day" };
      const { start, end } = resolveTimeRange(range, anchor, tz, lastRun);
      state.rangeStart = start;
      state.rangeEnd = end;
      const emails = await fetchImapEmails({
        config: cfg,
        password,
        mailbox: String(p.mailbox ?? "INBOX"),
        since: start,
        before: end,
        maxItems: Number(p.maxItems ?? 50)
      });
      const attachTypes = new Set(
        (Array.isArray(p.attachmentTypes) ? (p.attachmentTypes as string[]) : []).map((t) =>
          `.${t.toLowerCase()}`
        )
      );
      for (const email of emails) {
        if (attachTypes.size > 0) {
          for (const att of email.attachments) {
            const ext = path.extname(att.fileName).toLowerCase();
            if (!attachTypes.has(ext)) continue;
            const tempPath = path.join(state.tempDir, `${randomUUID().slice(0, 8)}-${sanitizeFileName(att.fileName)}`);
            writeFileSync(tempPath, att.content);
            state.items.push({
              key: `email:${email.messageId}:${att.fileName}`,
              source: "email",
              fileName: att.fileName,
              filePath: tempPath,
              subject: email.subject,
              from: email.from,
              text: "",
              sizeBytes: att.size,
              timestamp: email.date
            });
          }
        }
        if (p.includeBody !== false && email.text.trim()) {
          const tempPath = path.join(state.tempDir, `${randomUUID().slice(0, 8)}-email.txt`);
          writeFileSync(tempPath, `Subjek: ${email.subject}\nDari: ${email.from}\n\n${email.text}`, "utf8");
          state.items.push({
            key: `email:${email.messageId}:body`,
            source: "email",
            fileName: `${sanitizeFileName(email.subject)}.txt`,
            filePath: tempPath,
            subject: email.subject,
            from: email.from,
            text: email.text,
            sizeBytes: Buffer.byteLength(email.text),
            timestamp: email.date
          });
        }
      }
    } else if (step.block === "source.telegram") {
      const connId = String(p.connectionId ?? "");
      const chatIds = Array.isArray(p.chatIds) ? (p.chatIds as string[]) : [];
      const range = (p.range as TimeRange | undefined) ?? { kind: "previous_day" };
      const { start, end } = resolveTimeRange(range, anchor, tz, lastRun);
      state.rangeStart = start;
      state.rangeEnd = end;
      for (const chatId of chatIds) {
        const msgs = this.routineStore.queryTelegramMessages(
          connId,
          chatId,
          start.toISOString(),
          end.toISOString()
        );
        if (msgs.length === 0) continue;
        const transcript = msgs
          .map((m) => `[${m.sentAt}] ${m.sender}: ${m.text}`)
          .join("\n");
        const tempPath = path.join(state.tempDir, `tg-${sanitizeFileName(chatId)}.txt`);
        writeFileSync(tempPath, transcript, "utf8");
        state.items.push({
          key: `tg:${connId}:${chatId}:${start.toISOString()}:${end.toISOString()}`,
          source: "telegram",
          fileName: `telegram-${chatId}.txt`,
          filePath: tempPath,
          text: transcript,
          sizeBytes: Buffer.byteLength(transcript),
          timestamp: end.toISOString()
        });
      }
    } else if (step.block === "source.history") {
      const range = (p.range as TimeRange | undefined) ?? { kind: "previous_week", weekStartsOn: "monday" };
      const { start, end } = resolveTimeRange(range, anchor, tz, lastRun);
      state.rangeStart = start;
      state.rangeEnd = end;
      const inputTypes = new Set(Array.isArray(p.inputTypes) ? (p.inputTypes as string[]) : []);
      const jobs = this.engineStore.listJobs({ status: "completed", limit: 100 });
      for (const job of jobs) {
        const t = new Date(job.createdAt).getTime();
        if (t < start.getTime() || t > end.getTime()) continue;
        if (inputTypes.size > 0 && !inputTypes.has(job.inputType)) continue;
        const result = this.engineStore.getResult(job.id);
        if (!result) continue;
        const md = exportResultToMarkdown(job, result);
        const tempPath = path.join(state.tempDir, `hist-${job.id}.md`);
        writeFileSync(tempPath, md, "utf8");
        state.items.push({
          key: `history:${job.id}`,
          source: "history",
          fileName: job.fileName,
          filePath: tempPath,
          text: md,
          sizeBytes: Buffer.byteLength(md),
          timestamp: job.createdAt
        });
      }
    } else if (step.block === "filter.match") {
      const field = String(p.field ?? "fileName");
      const op = String(p.operator ?? "contains");
      const caseSensitive = Boolean(p.caseSensitive);
      const needle = caseSensitive ? String(p.value ?? "") : String(p.value ?? "").toLowerCase();
      state.items = state.items.filter((item) => {
        const raw =
          field === "subject"
            ? item.subject ?? ""
            : field === "from"
              ? item.from ?? ""
              : field === "text"
                ? item.text
                : item.fileName ?? "";
        const hay = caseSensitive ? raw : raw.toLowerCase();
        if (op === "contains") return hay.includes(needle);
        if (op === "not_contains") return !hay.includes(needle);
        if (op === "equals") return hay === needle;
        if (op === "starts_with") return hay.startsWith(needle);
        return true;
      });
    } else if (step.block === "filter.file_type") {
      const allowed = new Set(
        (Array.isArray(p.types) ? (p.types as string[]) : []).map((t) => `.${t.toLowerCase()}`)
      );
      state.items = state.items.filter((item) =>
        allowed.has(path.extname(item.fileName ?? "").toLowerCase())
      );
    } else if (step.block === "filter.size") {
      const minBytes = typeof p.minKb === "number" ? p.minKb * 1024 : 0;
      const maxBytes = typeof p.maxKb === "number" ? p.maxKb * 1024 : Number.POSITIVE_INFINITY;
      state.items = state.items.filter((i) => i.sizeBytes >= minBytes && i.sizeBytes <= maxBytes);
    } else if (step.block === "filter.dedupe") {
      state.items = state.items.filter((i) => !this.routineStore.isItemProcessed(routine.id, i.key));
    } else if (step.block === "filter.limit") {
      const max = Math.max(1, Number(p.max ?? 20));
      const order = String(p.order ?? "newest");
      state.items.sort((a, b) =>
        order === "newest"
          ? b.timestamp.localeCompare(a.timestamp)
          : a.timestamp.localeCompare(b.timestamp)
      );
      state.items = state.items.slice(0, max);
    } else if (step.block === "logic.skip_if_empty") {
      if (state.items.length === 0) {
        state.stoppedEmpty = true;
      }
    } else if (
      step.block === "process.summarize" ||
      step.block === "process.extract_tasks" ||
      step.block === "process.extract_amounts" ||
      step.block === "process.data_stats" ||
      step.block === "process.classify" ||
      step.block === "process.translate"
    ) {
      if (state.results.length === 0) {
        const llm = this.resolveLlmMode(p.mode);
        for (const item of state.items) {
          if (!item.filePath || !existsSync(item.filePath)) continue;
          const t0 = Date.now();
          const { parsed } = await parseFile(item.filePath);
          const draft = buildDeterministicResult({
            jobId: `rtjob-${randomUUID().slice(0, 10)}`,
            parsed,
            mode: llm
              ? {
                  kind: "llm",
                  provider: llm.profile.label,
                  model: llm.profile.defaultModel,
                  profileId: llm.profile.id,
                  effort: llm.profile.defaultEffort
                }
              : { kind: "deterministic" },
            durationMs: Date.now() - t0
          });
          const analyzed = llm
            ? await enrichResultWithLlm({
                parsed,
                draftResult: draft,
                profile: llm.profile,
                apiKey: llm.apiKey,
                temperature: this.engineStore.getSetting<number>("llmTemperature") ?? 0.2,
                maxTokens: this.engineStore.getSetting<number>("llmMaxTokens") ?? 2048
              })
            : draft;
          state.results.push({
            itemKey: item.key,
            fileName: item.fileName ?? path.basename(item.filePath),
            sizeBytes: item.sizeBytes,
            result: analyzed
          });
        }
      }
    } else if (step.block === "process.merge") {
      const title = String(p.title ?? routine.name);
      const mergedExtractive = state.results.flatMap((r) => (r.result.extractive ?? []).slice(0, 3));
      const mergedTasks = state.results.flatMap((r) => r.result.tasks ?? []);
      const mergedDecisions = state.results.flatMap((r) => r.result.decisions ?? []);
      const mergedEntities = state.results.flatMap((r) => r.result.entities ?? []);
      state.digest = {
        fileName: `${title}.md`,
        result: {
          jobId: `rtjob-${randomUUID().slice(0, 10)}`,
          inputType: "document",
          mode: { kind: "deterministic" },
          createdAt: new Date().toISOString(),
          durationMs: 1,
          language: "id",
          outline: [],
          extractive: mergedExtractive,
          keywords: [],
          entities: mergedEntities,
          tasks: mergedTasks,
          decisions: mergedDecisions,
          warnings: state.gaps
        }
      };
    } else if (step.block === "logic.compute") {
      const metric = String(p.metric ?? "count_items");
      if (metric === "count_items") {
        state.value = state.items.length;
      } else if (metric === "count_tasks") {
        state.value = state.results.reduce((acc, r) => acc + (r.result.tasks ?? []).length, 0);
      } else {
        const amounts = state.results.flatMap((r) =>
          (r.result.entities ?? [])
            .filter((e) => e.type === "money")
            .map((e) => parseAmountValue(e.value))
        );
        state.value =
          metric === "max_amount"
            ? amounts.reduce((m, v) => Math.max(m, v), 0)
            : amounts.reduce((s, v) => s + v, 0);
      }
    } else if (step.block === "logic.if") {
      const val = state.value ?? 0;
      const threshold = Number(p.threshold ?? 0);
      const op = String(p.operator ?? ">");
      const matched =
        op === ">"
          ? val > threshold
          : op === ">="
            ? val >= threshold
            : op === "<"
              ? val < threshold
              : op === "<="
                ? val <= threshold
                : op === "=="
                  ? val === threshold
                  : val !== threshold;
      const branch = matched
        ? (Array.isArray(p.then) ? (p.then as BlockInstance[]) : [])
        : (Array.isArray(p.else) ? (p.else as BlockInstance[]) : []);
      for (const b of branch) {
        await this.executeStep(routine, state, b, anchor);
      }
    } else if (step.block.startsWith("output.")) {
      await this.executeOutput(routine, state, step);
    }

    this.emit({
      runId: state.runId,
      routineId: routine.id,
      blockId: step.id,
      block: step.block,
      status: "step_done",
      message: `Selesai ${step.block}`
    });
  }

  private resolveLlmMode(mode: unknown) {
    let choice: { profileId: string; model?: string; effort?: ReasoningEffort } | null = null;
    if (typeof mode === "string" && mode !== "deterministic") {
      choice = { profileId: mode };
    } else if (mode && typeof mode === "object") {
      const m = mode as {
        kind?: string;
        profileId?: string;
        model?: string;
        effort?: ReasoningEffort;
      };
      if (m.kind === "llm" && m.profileId)
        choice = { profileId: m.profileId, model: m.model, effort: m.effort };
    }
    if (!choice) return null;
    const stored = this.engineStore.listProviders().find((pr) => pr.id === choice.profileId);
    if (!stored) throw new Error(`Profil LLM '${choice.profileId}' tidak ditemukan.`);
    return {
      profile: withModelChoice(stored, choice.model, choice.effort),
      apiKey: this.resolveSecret(stored.apiKeyRef)
    };
  }

  private async executeOutput(
    routine: RoutineRecord,
    state: RunExecutionState,
    step: BlockInstance
  ): Promise<void> {
    const p = step.params;
    const primaryEntry = state.digest
      ? { fileName: state.digest.fileName, sizeBytes: 0, result: state.digest.result }
      : state.results[0];
    const vars = {
      routineName: routine.name,
      date: new Date().toISOString().slice(0, 10),
      rangeStart: state.rangeStart.toISOString().slice(0, 10),
      rangeEnd: state.rangeEnd.toISOString().slice(0, 10),
      itemCount: String(state.items.length)
    };
    const makeTempJob = (entry: { fileName: string; sizeBytes: number; result: Result }): JobRecord => ({
      id: entry.result.jobId,
      inputType: entry.result.inputType,
      fileName: entry.fileName,
      filePath: `routine://${routine.id}/${state.runId}`,
      fileHash: createHash("sha256").update(`${state.runId}:${entry.fileName}`).digest("hex"),
      sizeBytes: entry.sizeBytes,
      mode: entry.result.mode,
      template: null,
      status: "completed",
      stage: "completed",
      message: `Dari routine: ${routine.name}`,
      error: null,
      createdAt: new Date().toISOString(),
      finishedAt: new Date().toISOString()
    });
    const primaryJob = primaryEntry ? makeTempJob(primaryEntry) : null;
    const markdownBody =
      primaryEntry && primaryJob
        ? exportResultToMarkdown(primaryJob, primaryEntry.result)
        : `# ${routine.name}\n\nItem diproses: ${state.items.length}\nNilai metrik: ${state.value ?? "-"}`;

    if (step.block === "output.history") {
      if (state.dryRun) {
        state.outputs.push({
          block: "output.history",
          preview: `Akan menyimpan ${state.digest ? 1 : state.results.length} hasil ke Riwayat lokal.`
        });
        return;
      }
      const toSave = state.digest
        ? [{ itemKey: "digest", fileName: state.digest.fileName, sizeBytes: 0, result: state.digest.result }]
        : state.results;
      for (const entry of toSave) {
        const job = makeTempJob(entry);
        this.engineStore.createJob(job);
        this.engineStore.saveResult(entry.result);
        const match = state.results.find((r) => r.itemKey === entry.itemKey);
        if (match) match.jobId = job.id;
      }
      state.outputs.push({ block: "output.history", saved: toSave.length });
      return;
    }

    if (step.block === "output.notify") {
      state.outputs.push({
        block: "output.notify",
        preview: `Notifikasi: ${routine.name} selesai (${state.items.length} item).`
      });
      return;
    }

    if (step.block === "output.email") {
      const to = Array.isArray(p.to) ? (p.to as string[]) : [];
      const subject = renderTemplate(String(p.subjectTemplate ?? "{routineName} - {date}"), vars);
      if (state.dryRun) {
        state.outputs.push({
          block: "output.email",
          preview: `Akan mengirim email ke ${to.join(", ")} dengan subjek "${subject}":\n${markdownBody.slice(0, 400)}`
        });
        return;
      }
      const conn = this.routineStore.getConnection(String(p.connectionId ?? ""));
      if (!conn) throw new Error("Koneksi SMTP tidak ditemukan.");
      const cfg = conn.config as unknown as EmailConnectionConfig;
      const password = this.resolveSecret(cfg.secretRef ?? `conn-${conn.id}`);
      if (!password) throw new Error("Password SMTP tidak ditemukan.");
      const attachments: Array<{ filename: string; content: Buffer }> = [];
      if (p.attach === "md") {
        attachments.push({ filename: `${sanitizeFileName(routine.name)}.md`, content: Buffer.from(markdownBody, "utf8") });
      } else if (p.attach === "docx" && primaryEntry && primaryJob) {
        attachments.push({
          filename: `${sanitizeFileName(routine.name)}.docx`,
          content: await exportResultToDocx(primaryJob, primaryEntry.result)
        });
      }
      const sent = await sendSmtpEmail({
        config: cfg,
        password,
        to,
        subject,
        text: markdownBody,
        attachments
      });
      state.outputs.push({ block: "output.email", to, messageId: sent.messageId });
      return;
    }

    if (step.block === "output.telegram") {
      const chatId = String(p.chatId ?? "");
      const text =
        p.format === "short" ? markdownBody.slice(0, 1200) : markdownBody;
      if (state.dryRun) {
        state.outputs.push({
          block: "output.telegram",
          preview: `Akan mengirim pesan Telegram ke ${chatId}:\n${text.slice(0, 400)}`
        });
        return;
      }
      const conn = this.routineStore.getConnection(String(p.connectionId ?? ""));
      if (!conn) throw new Error("Koneksi Telegram tidak ditemukan.");
      const cfg = conn.config as unknown as TelegramConnectionConfig;
      const token = this.resolveSecret(cfg.secretRef ?? `conn-${conn.id}`);
      if (!token) throw new Error("Token bot Telegram tidak ditemukan.");
      const sent = await sendTelegramMessage({
        token,
        chatId,
        text,
        telegramApiBase: this.telegramApiBase
      });
      state.outputs.push({ block: "output.telegram", chatId, messageIds: sent.messageIds });
      return;
    }

    if (step.block === "output.file") {
      const format = p.format === "docx" ? "docx" : "md";
      const fileName = renderTemplate(String(p.fileNameTemplate ?? "{routineName}-{date}"), vars);
      const conn = this.routineStore.getConnection(String(p.connectionId ?? ""));
      if (!conn) throw new Error("Koneksi folder keluaran tidak ditemukan.");
      const cfg = conn.config as unknown as FolderConnectionConfig;
      const outPath = uniqueFilePath(cfg.path, fileName, format);
      if (state.dryRun) {
        state.outputs.push({
          block: "output.file",
          preview: `Akan menulis file ke ${outPath}`
        });
        return;
      }
      if (format === "docx" && primaryEntry && primaryJob) {
        writeFileSync(outPath, await exportResultToDocx(primaryJob, primaryEntry.result));
      } else {
        writeFileSync(outPath, markdownBody, "utf8");
      }
      state.outputs.push({ block: "output.file", savedPath: outPath });
    }
  }
}
