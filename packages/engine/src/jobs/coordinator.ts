import { createHash, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { EventEmitter } from "node:events";
import type {
  CreateJobRequest,
  JobEvent,
  JobRecord,
  JobStage,
  JobStatus,
  Result
} from "@notulagentic/shared";
import { buildDeterministicResult } from "../analyze/index.js";
import { detectFile, parseFile, type ParsedInput } from "../parsers/index.js";
import type { EngineStore } from "../store/database.js";

export class JobCancelledError extends Error {
  constructor(jobId: string) {
    super(`Job ${jobId} telah dibatalkan.`);
    this.name = "JobCancelledError";
  }
}

export class JobNotFoundError extends Error {
  constructor(jobId: string) {
    super(`Job ${jobId} tidak ditemukan.`);
    this.name = "JobNotFoundError";
  }
}

interface JobRuntimeState {
  startedAt: number;
  parsed?: ParsedInput;
  draftResult?: Result;
}

export class JobCoordinator {
  private readonly store: EngineStore;
  private readonly events = new EventEmitter();
  private readonly runtime = new Map<string, JobRuntimeState>();

  constructor(store: EngineStore) {
    this.store = store;
    this.events.setMaxListeners(100);
  }

  private emit(jobId: string, status: JobStatus, stage: JobStage, message: string, progress?: number): void {
    const event: JobEvent = {
      jobId,
      status,
      stage,
      message,
      progress,
      timestamp: new Date().toISOString()
    };
    this.events.emit(jobId, event);
  }

  subscribe(jobId: string, listener: (event: JobEvent) => void): () => void {
    this.events.on(jobId, listener);
    return () => {
      this.events.off(jobId, listener);
    };
  }

  private assertNotCancelled(jobId: string): JobRecord {
    const job = this.store.getJob(jobId);
    if (!job) throw new JobNotFoundError(jobId);
    if (job.status === "cancelled") {
      this.runtime.delete(jobId);
      throw new JobCancelledError(jobId);
    }
    return job;
  }

  createJob(req: CreateJobRequest): JobRecord {
    const detected = detectFile(req.filePath, req.inputType);
    const fileHash = createHash("sha256").update(readFileSync(req.filePath)).digest("hex");
    const id = randomUUID();
    const now = new Date().toISOString();

    const job = this.store.createJob({
      id,
      inputType: detected.inputType,
      fileName: path.basename(req.filePath),
      filePath: req.filePath,
      fileHash,
      sizeBytes: detected.sizeBytes,
      mode: req.mode,
      template: req.template ?? null,
      status: "queued",
      stage: "queued",
      message: "Menunggu diproses",
      error: null,
      createdAt: now,
      finishedAt: null
    });

    this.runtime.set(id, { startedAt: Date.now() });
    this.emit(id, "queued", "queued", "Menunggu diproses", 0);
    return job;
  }

  cancelJob(jobId: string): JobRecord {
    const job = this.store.getJob(jobId);
    if (!job) throw new JobNotFoundError(jobId);
    if (job.status === "completed" || job.status === "failed" || job.status === "cancelled") {
      return job;
    }
    const updated = this.store.updateJobStage(jobId, {
      status: "cancelled",
      stage: "cancelled",
      message: "Dibatalkan oleh pengguna",
      finishedAt: new Date().toISOString()
    })!;
    this.runtime.delete(jobId);
    this.emit(jobId, "cancelled", "cancelled", "Dibatalkan oleh pengguna");
    return updated;
  }

  async stepParse(jobId: string): Promise<{ inputType: string; unitCount: number }> {
    const job = this.assertNotCancelled(jobId);
    this.store.updateJobStage(jobId, {
      status: "running",
      stage: "parsing",
      message: `Membaca ${job.fileName}...`
    });
    this.emit(jobId, "running", "parsing", `Membaca ${job.fileName}...`, 20);

    const { parsed } = await parseFile(job.filePath, job.inputType);
    this.assertNotCancelled(jobId);

    const state = this.runtime.get(jobId) ?? { startedAt: Date.now() };
    state.parsed = parsed;
    this.runtime.set(jobId, state);

    const unitCount =
      parsed.kind === "document"
        ? parsed.units.length
        : parsed.kind === "data"
          ? parsed.sheets.reduce((sum, s) => sum + s.rows.length, 0)
          : parsed.messages.length;

    return { inputType: parsed.kind, unitCount };
  }

  async stepAnalyze(jobId: string): Promise<{ ok: true }> {
    const job = this.assertNotCancelled(jobId);
    const state = this.runtime.get(jobId);
    if (!state?.parsed) {
      await this.stepParse(jobId);
    }
    const parsed = this.runtime.get(jobId)?.parsed;
    if (!parsed) throw new Error(`Parsed input tidak tersedia untuk job ${jobId}`);

    this.store.updateJobStage(jobId, {
      status: "running",
      stage: "analyzing",
      message: "Menganalisis isi secara deterministik..."
    });
    this.emit(jobId, "running", "analyzing", "Menganalisis isi secara deterministik...", 60);

    const startedAt = this.runtime.get(jobId)?.startedAt ?? Date.now();
    const draft = buildDeterministicResult({
      jobId,
      parsed,
      mode: job.mode,
      durationMs: Math.max(1, Date.now() - startedAt)
    });

    this.assertNotCancelled(jobId);
    this.runtime.get(jobId)!.draftResult = draft;
    return { ok: true };
  }

  async stepFinalize(jobId: string): Promise<Result> {
    this.assertNotCancelled(jobId);
    const state = this.runtime.get(jobId);
    if (!state?.draftResult) {
      throw new Error(`Hasil analisis belum tersedia untuk job ${jobId}`);
    }

    this.store.updateJobStage(jobId, {
      status: "running",
      stage: "finalizing",
      message: "Menyimpan hasil..."
    });
    this.emit(jobId, "running", "finalizing", "Menyimpan hasil...", 90);

    const finalResult: Result = {
      ...state.draftResult,
      durationMs: Math.max(1, Date.now() - state.startedAt)
    };
    this.store.saveResult(finalResult);
    this.store.updateJobStage(jobId, {
      status: "completed",
      stage: "completed",
      message: "Selesai",
      finishedAt: new Date().toISOString()
    });
    this.runtime.delete(jobId);
    this.emit(jobId, "completed", "completed", "Selesai", 100);
    return finalResult;
  }

  stepFail(jobId: string, errorMessage: string): JobRecord {
    const job = this.store.getJob(jobId);
    if (!job) throw new JobNotFoundError(jobId);
    if (job.status === "cancelled") return job;

    const updated = this.store.updateJobStage(jobId, {
      status: "failed",
      stage: "failed",
      message: "Gagal diproses",
      error: errorMessage,
      finishedAt: new Date().toISOString()
    })!;
    this.runtime.delete(jobId);
    this.emit(jobId, "failed", "failed", errorMessage);
    return updated;
  }

  async runDeterministicDirect(jobId: string): Promise<Result> {
    try {
      await this.stepParse(jobId);
      await this.stepAnalyze(jobId);
      return await this.stepFinalize(jobId);
    } catch (err) {
      if (err instanceof JobCancelledError) {
        throw err;
      }
      const message = err instanceof Error ? err.message : String(err);
      this.stepFail(jobId, message);
      throw err;
    }
  }
}
