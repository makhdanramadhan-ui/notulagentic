import { mkdirSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import {
  JobRecordSchema,
  ProviderProfileSchema,
  ResultSchema,
  type InputType,
  type JobRecord,
  type JobStage,
  type JobStatus,
  type ProviderProfile,
  type Result,
  type ResultMode
} from "@notulagentic/shared";
import { MIGRATIONS } from "./migrations/001_init.js";
import { MIGRATION_002_ROUTINES } from "./migrations/002_routines.js";
import { MIGRATION_003_CHAT } from "./migrations/003_chat.js";

export interface JobFilter {
  search?: string;
  inputType?: InputType;
  modeKind?: ResultMode["kind"];
  status?: JobStatus;
  limit?: number;
}

interface RawJobRow {
  id: string;
  input_type: string;
  file_name: string;
  file_path: string;
  file_hash: string;
  size_bytes: number;
  mode_json: string;
  template: string | null;
  status: string;
  stage: string;
  message: string | null;
  error: string | null;
  created_at: string;
  finished_at: string | null;
}

function mapJobRow(row: RawJobRow): JobRecord {
  return JobRecordSchema.parse({
    id: row.id,
    inputType: row.input_type,
    fileName: row.file_name,
    filePath: row.file_path,
    fileHash: row.file_hash,
    sizeBytes: row.size_bytes,
    mode: JSON.parse(row.mode_json) as ResultMode,
    template: row.template,
    status: row.status,
    stage: row.stage,
    message: row.message,
    error: row.error,
    createdAt: row.created_at,
    finishedAt: row.finished_at
  });
}

export class EngineStore {
  private readonly db: DatabaseSync;

  constructor(dbPath: string) {
    if (dbPath !== ":memory:") {
      mkdirSync(path.dirname(dbPath), { recursive: true });
    }
    this.db = new DatabaseSync(dbPath);
    this.db.exec("PRAGMA foreign_keys = ON;");
    if (dbPath !== ":memory:") {
      this.db.exec("PRAGMA journal_mode = WAL;");
    }
    this.runMigrations();
  }

  private runMigrations(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS _migrations (
        version INTEGER PRIMARY KEY,
        name TEXT NOT NULL,
        applied_at TEXT NOT NULL
      );
    `);

    const appliedRows = this.db.prepare("SELECT version FROM _migrations").all() as {
      version: number;
    }[];
    const applied = new Set(appliedRows.map((r) => r.version));

    const insertMigration = this.db.prepare(
      "INSERT INTO _migrations (version, name, applied_at) VALUES (?, ?, ?)"
    );

    const allMigrations = [
      ...MIGRATIONS,
      { version: 2, name: "002_routines", sql: MIGRATION_002_ROUTINES },
      { version: 3, name: "003_chat", sql: MIGRATION_003_CHAT }
    ];

    for (const migration of allMigrations) {
      if (applied.has(migration.version)) continue;
      this.db.exec(migration.sql);
      insertMigration.run(migration.version, migration.name, new Date().toISOString());
    }
  }

  getRawDb(): DatabaseSync {
    return this.db;
  }

  close(): void {
    this.db.close();
  }

  createJob(job: JobRecord): JobRecord {
    const parsed = JobRecordSchema.parse(job);
    this.db
      .prepare(
        `INSERT INTO jobs (
          id, input_type, file_name, file_path, file_hash, size_bytes,
          mode_json, template, status, stage, message, error, created_at, finished_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        parsed.id,
        parsed.inputType,
        parsed.fileName,
        parsed.filePath,
        parsed.fileHash,
        parsed.sizeBytes,
        JSON.stringify(parsed.mode),
        parsed.template,
        parsed.status,
        parsed.stage,
        parsed.message,
        parsed.error,
        parsed.createdAt,
        parsed.finishedAt
      );
    return parsed;
  }

  getJob(id: string): JobRecord | null {
    const row = this.db.prepare("SELECT * FROM jobs WHERE id = ?").get(id) as
      | RawJobRow
      | undefined;
    return row ? mapJobRow(row) : null;
  }

  updateJobStage(
    id: string,
    patch: {
      status?: JobStatus;
      stage?: JobStage;
      message?: string | null;
      error?: string | null;
      finishedAt?: string | null;
    }
  ): JobRecord | null {
    const existing = this.getJob(id);
    if (!existing) return null;

    const nextStatus = patch.status ?? existing.status;
    const nextStage = patch.stage ?? existing.stage;
    const nextMessage = patch.message !== undefined ? patch.message : existing.message;
    const nextError = patch.error !== undefined ? patch.error : existing.error;
    const nextFinishedAt = patch.finishedAt !== undefined ? patch.finishedAt : existing.finishedAt;

    this.db
      .prepare(
        `UPDATE jobs
         SET status = ?, stage = ?, message = ?, error = ?, finished_at = ?
         WHERE id = ?`
      )
      .run(nextStatus, nextStage, nextMessage, nextError, nextFinishedAt, id);

    return this.getJob(id);
  }

  listJobs(filter: JobFilter = {}): JobRecord[] {
    const clauses: string[] = [];
    const params: (string | number)[] = [];

    if (filter.inputType) {
      clauses.push("input_type = ?");
      params.push(filter.inputType);
    }
    if (filter.status) {
      clauses.push("status = ?");
      params.push(filter.status);
    }
    if (filter.search) {
      clauses.push("LOWER(file_name) LIKE ?");
      params.push(`%${filter.search.toLowerCase()}%`);
    }

    const where = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";
    const limit = filter.limit ?? 200;
    const rows = this.db
      .prepare(`SELECT * FROM jobs ${where} ORDER BY created_at DESC LIMIT ?`)
      .all(...params, limit) as unknown as RawJobRow[];

    const mapped = rows.map(mapJobRow);
    if (filter.modeKind) {
      return mapped.filter((j) => j.mode.kind === filter.modeKind);
    }
    return mapped;
  }

  deleteJob(id: string): boolean {
    const res = this.db.prepare("DELETE FROM jobs WHERE id = ?").run(id);
    return Number(res.changes) > 0;
  }

  deleteAllJobs(): number {
    const res = this.db.prepare("DELETE FROM jobs").run();
    return Number(res.changes);
  }

  saveResult(result: Result, schemaVersion = 1): Result {
    const parsed = ResultSchema.parse(result);
    this.db
      .prepare(
        `INSERT INTO results (job_id, result_json, schema_version)
         VALUES (?, ?, ?)
         ON CONFLICT(job_id) DO UPDATE SET
           result_json = excluded.result_json,
           schema_version = excluded.schema_version`
      )
      .run(parsed.jobId, JSON.stringify(parsed), schemaVersion);
    return parsed;
  }

  getResult(jobId: string): Result | null {
    const row = this.db
      .prepare("SELECT result_json FROM results WHERE job_id = ?")
      .get(jobId) as { result_json: string } | undefined;
    if (!row) return null;
    return ResultSchema.parse(JSON.parse(row.result_json));
  }

  upsertProvider(profile: ProviderProfile): ProviderProfile {
    const parsed = ProviderProfileSchema.parse(profile);
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO providers (id, profile_json, created_at, updated_at)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           profile_json = excluded.profile_json,
           updated_at = excluded.updated_at`
      )
      .run(parsed.id, JSON.stringify(parsed), now, now);
    return parsed;
  }

  listProviders(): ProviderProfile[] {
    const rows = this.db
      .prepare("SELECT profile_json FROM providers ORDER BY created_at ASC")
      .all() as { profile_json: string }[];
    return rows.map((r) => ProviderProfileSchema.parse(JSON.parse(r.profile_json)));
  }

  deleteProvider(id: string): boolean {
    const res = this.db.prepare("DELETE FROM providers WHERE id = ?").run(id);
    return Number(res.changes) > 0;
  }

  setSetting<T>(key: string, value: T): void {
    this.db
      .prepare(
        `INSERT INTO settings (key, value_json)
         VALUES (?, ?)
         ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json`
      )
      .run(key, JSON.stringify(value));
  }

  getSetting<T>(key: string): T | null {
    const row = this.db.prepare("SELECT value_json FROM settings WHERE key = ?").get(key) as
      | { value_json: string }
      | undefined;
    return row ? (JSON.parse(row.value_json) as T) : null;
  }
}
