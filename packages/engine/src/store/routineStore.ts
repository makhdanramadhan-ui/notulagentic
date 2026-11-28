import type { DatabaseSync } from "node:sqlite";
import {
  AllowedFolderSchema,
  ConnectionRecordSchema,
  RoutineMessageSchema,
  RoutinePlanSchema,
  RoutineRecordSchema,
  RoutineRunRecordSchema,
  VerifiedRecipientSchema,
  type AllowedFolder,
  type ConnectionRecord,
  type ConnectionStatus,
  type RoutineMessage,
  type RoutinePlan,
  type RoutineRecord,
  type RoutineRunRecord,
  type RoutineStatus,
  type VerifiedRecipient
} from "@notulagentic/shared";

interface RawRoutineRow {
  id: string;
  name: string;
  plan_json: string;
  status: string;
  workflow_id: string | null;
  workflow_hash: string | null;
  edited_in_n8n: number;
  builder_profile_id: string | null;
  missed_run_policy: string;
  last_scheduled_at: string | null;
  last_run_at: string | null;
  next_run_at: string | null;
  created_at: string;
  updated_at: string;
}

interface RawRunRow {
  id: string;
  routine_id: string;
  trigger_kind: string;
  scheduled_for: string | null;
  range_start: string | null;
  range_end: string | null;
  status: string;
  items_count: number;
  job_ids_json: string;
  outputs_json: string;
  gaps_json: string;
  error: string | null;
  started_at: string;
  finished_at: string | null;
}

interface RawConnectionRow {
  id: string;
  kind: string;
  label: string;
  config_json: string;
  status: string;
  last_tested_at: string | null;
  created_at: string;
  updated_at: string;
}

function mapRoutine(row: RawRoutineRow): RoutineRecord {
  return RoutineRecordSchema.parse({
    id: row.id,
    name: row.name,
    plan: RoutinePlanSchema.parse(JSON.parse(row.plan_json)),
    status: row.status,
    workflowId: row.workflow_id,
    workflowHash: row.workflow_hash,
    editedInN8n: row.edited_in_n8n === 1,
    builderProfileId: row.builder_profile_id,
    missedRunPolicy: row.missed_run_policy,
    lastScheduledAt: row.last_scheduled_at,
    lastRunAt: row.last_run_at,
    nextRunAt: row.next_run_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  });
}

function mapRun(row: RawRunRow): RoutineRunRecord {
  return RoutineRunRecordSchema.parse({
    id: row.id,
    routineId: row.routine_id,
    triggerKind: row.trigger_kind,
    scheduledFor: row.scheduled_for,
    rangeStart: row.range_start,
    rangeEnd: row.range_end,
    status: row.status,
    itemsCount: row.items_count,
    jobIds: JSON.parse(row.job_ids_json) as string[],
    outputs: JSON.parse(row.outputs_json) as Array<Record<string, unknown>>,
    gaps: JSON.parse(row.gaps_json) as string[],
    error: row.error,
    startedAt: row.started_at,
    finishedAt: row.finished_at
  });
}

function mapConnection(row: RawConnectionRow): ConnectionRecord {
  return ConnectionRecordSchema.parse({
    id: row.id,
    kind: row.kind,
    label: row.label,
    config: JSON.parse(row.config_json) as Record<string, unknown>,
    status: row.status,
    lastTestedAt: row.last_tested_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  });
}

export class RoutineStore {
  constructor(private readonly db: DatabaseSync) {}

  listRoutines(): RoutineRecord[] {
    const rows = this.db
      .prepare("SELECT * FROM routines ORDER BY updated_at DESC")
      .all() as unknown as RawRoutineRow[];
    return rows.map(mapRoutine);
  }

  getRoutine(id: string): RoutineRecord | null {
    const row = this.db
      .prepare("SELECT * FROM routines WHERE id = ?")
      .get(id) as unknown as RawRoutineRow | undefined;
    return row ? mapRoutine(row) : null;
  }

  createRoutine(input: {
    id: string;
    plan: RoutinePlan;
    status?: RoutineStatus;
    builderProfileId?: string | null;
    nextRunAt?: string | null;
  }): RoutineRecord {
    const now = new Date().toISOString();
    const plan = RoutinePlanSchema.parse(input.plan);
    this.db
      .prepare(
        `INSERT INTO routines (
          id, name, plan_json, plan_schema_version, status, builder_profile_id,
          missed_run_policy, next_run_at, created_at, updated_at
        ) VALUES (?, ?, ?, 1, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        input.id,
        plan.name,
        JSON.stringify(plan),
        input.status ?? "draft",
        input.builderProfileId ?? null,
        plan.missedRunPolicy,
        input.nextRunAt ?? null,
        now,
        now
      );
    return this.getRoutine(input.id)!;
  }

  updateRoutine(
    id: string,
    patch: {
      plan?: RoutinePlan;
      status?: RoutineStatus;
      workflowId?: string | null;
      workflowHash?: string | null;
      editedInN8n?: boolean;
      builderProfileId?: string | null;
      lastScheduledAt?: string | null;
      lastRunAt?: string | null;
      nextRunAt?: string | null;
    }
  ): RoutineRecord | null {
    const existing = this.getRoutine(id);
    if (!existing) return null;
    const plan = patch.plan ? RoutinePlanSchema.parse(patch.plan) : existing.plan;
    const now = new Date().toISOString();
    this.db
      .prepare(
        `UPDATE routines SET
          name = ?, plan_json = ?, status = ?, workflow_id = ?, workflow_hash = ?,
          edited_in_n8n = ?, builder_profile_id = ?, missed_run_policy = ?,
          last_scheduled_at = ?, last_run_at = ?, next_run_at = ?, updated_at = ?
        WHERE id = ?`
      )
      .run(
        plan.name,
        JSON.stringify(plan),
        patch.status ?? existing.status,
        patch.workflowId !== undefined ? patch.workflowId : (existing.workflowId ?? null),
        patch.workflowHash !== undefined ? patch.workflowHash : (existing.workflowHash ?? null),
        (patch.editedInN8n !== undefined ? patch.editedInN8n : existing.editedInN8n) ? 1 : 0,
        patch.builderProfileId !== undefined
          ? patch.builderProfileId
          : (existing.builderProfileId ?? null),
        plan.missedRunPolicy,
        patch.lastScheduledAt !== undefined
          ? patch.lastScheduledAt
          : (existing.lastScheduledAt ?? null),
        patch.lastRunAt !== undefined ? patch.lastRunAt : (existing.lastRunAt ?? null),
        patch.nextRunAt !== undefined ? patch.nextRunAt : (existing.nextRunAt ?? null),
        now,
        id
      );
    return this.getRoutine(id);
  }

  deleteRoutine(id: string): boolean {
    this.db.prepare("DELETE FROM routine_messages WHERE routine_id = ?").run(id);
    this.db.prepare("DELETE FROM routine_processed_items WHERE routine_id = ?").run(id);
    this.db.prepare("DELETE FROM routine_runs WHERE routine_id = ?").run(id);
    const res = this.db.prepare("DELETE FROM routines WHERE id = ?").run(id);
    return Number(res.changes) > 0;
  }

  createRun(run: RoutineRunRecord): RoutineRunRecord {
    const parsed = RoutineRunRecordSchema.parse(run);
    this.db
      .prepare(
        `INSERT INTO routine_runs (
          id, routine_id, trigger_kind, scheduled_for, range_start, range_end,
          status, items_count, job_ids_json, outputs_json, gaps_json, error, started_at, finished_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        parsed.id,
        parsed.routineId,
        parsed.triggerKind,
        parsed.scheduledFor ?? null,
        parsed.rangeStart ?? null,
        parsed.rangeEnd ?? null,
        parsed.status,
        parsed.itemsCount,
        JSON.stringify(parsed.jobIds),
        JSON.stringify(parsed.outputs),
        JSON.stringify(parsed.gaps),
        parsed.error ?? null,
        parsed.startedAt,
        parsed.finishedAt ?? null
      );
    return parsed;
  }

  updateRun(
    runId: string,
    patch: Partial<
      Pick<
        RoutineRunRecord,
        "status" | "itemsCount" | "jobIds" | "outputs" | "gaps" | "error" | "finishedAt"
      >
    >
  ): RoutineRunRecord | null {
    const row = this.db
      .prepare("SELECT * FROM routine_runs WHERE id = ?")
      .get(runId) as unknown as RawRunRow | undefined;
    if (!row) return null;
    const cur = mapRun(row);
    const next: RoutineRunRecord = {
      ...cur,
      ...patch
    };
    this.db
      .prepare(
        `UPDATE routine_runs SET
          status = ?, items_count = ?, job_ids_json = ?, outputs_json = ?,
          gaps_json = ?, error = ?, finished_at = ?
        WHERE id = ?`
      )
      .run(
        next.status,
        next.itemsCount,
        JSON.stringify(next.jobIds),
        JSON.stringify(next.outputs),
        JSON.stringify(next.gaps),
        next.error ?? null,
        next.finishedAt ?? null,
        runId
      );
    return next;
  }

  listRuns(routineId: string, limit = 50): RoutineRunRecord[] {
    const rows = this.db
      .prepare("SELECT * FROM routine_runs WHERE routine_id = ? ORDER BY started_at DESC LIMIT ?")
      .all(routineId, limit) as unknown as RawRunRow[];
    return rows.map(mapRun);
  }

  hasRunningRun(routineId: string): boolean {
    const row = this.db
      .prepare("SELECT id FROM routine_runs WHERE routine_id = ? AND status = 'running' LIMIT 1")
      .get(routineId);
    return Boolean(row);
  }

  isItemProcessed(routineId: string, itemKey: string): boolean {
    const row = this.db
      .prepare(
        "SELECT item_key FROM routine_processed_items WHERE routine_id = ? AND item_key = ?"
      )
      .get(routineId, itemKey);
    return Boolean(row);
  }

  markItemProcessed(routineId: string, itemKey: string): void {
    this.db
      .prepare(
        `INSERT OR IGNORE INTO routine_processed_items (routine_id, item_key, processed_at)
         VALUES (?, ?, ?)`
      )
      .run(routineId, itemKey, new Date().toISOString());
  }

  listMessages(routineId: string): RoutineMessage[] {
    const rows = this.db
      .prepare(
        "SELECT id, routine_id, role, content, response_type, created_at FROM routine_messages WHERE routine_id = ? ORDER BY created_at ASC"
      )
      .all(routineId) as Array<{
      id: string;
      routine_id: string;
      role: string;
      content: string;
      response_type: string | null;
      created_at: string;
    }>;
    return rows.map((r) =>
      RoutineMessageSchema.parse({
        id: r.id,
        routineId: r.routine_id,
        role: r.role,
        content: r.content,
        responseType: r.response_type,
        createdAt: r.created_at
      })
    );
  }

  addMessage(msg: RoutineMessage): RoutineMessage {
    const parsed = RoutineMessageSchema.parse(msg);
    this.db
      .prepare(
        `INSERT INTO routine_messages (id, routine_id, role, content, response_type, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(
        parsed.id,
        parsed.routineId,
        parsed.role,
        parsed.content,
        parsed.responseType ?? null,
        parsed.createdAt
      );
    return parsed;
  }

  clearMessages(routineId: string): void {
    this.db.prepare("DELETE FROM routine_messages WHERE routine_id = ?").run(routineId);
  }

  listConnections(): ConnectionRecord[] {
    const rows = this.db
      .prepare("SELECT * FROM connections ORDER BY updated_at DESC")
      .all() as unknown as RawConnectionRow[];
    return rows.map(mapConnection);
  }

  getConnection(id: string): ConnectionRecord | null {
    const row = this.db
      .prepare("SELECT * FROM connections WHERE id = ?")
      .get(id) as unknown as RawConnectionRow | undefined;
    return row ? mapConnection(row) : null;
  }

  saveConnection(input: {
    id: string;
    kind: ConnectionRecord["kind"];
    label: string;
    config: Record<string, unknown>;
    status?: ConnectionStatus;
    lastTestedAt?: string | null;
  }): ConnectionRecord {
    const now = new Date().toISOString();
    const existing = this.getConnection(input.id);
    if (existing) {
      this.db
        .prepare(
          `UPDATE connections SET kind = ?, label = ?, config_json = ?, status = ?, last_tested_at = ?, updated_at = ?
           WHERE id = ?`
        )
        .run(
          input.kind,
          input.label,
          JSON.stringify(input.config),
          input.status ?? existing.status,
          input.lastTestedAt !== undefined ? input.lastTestedAt : (existing.lastTestedAt ?? null),
          now,
          input.id
        );
    } else {
      this.db
        .prepare(
          `INSERT INTO connections (id, kind, label, config_json, status, last_tested_at, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          input.id,
          input.kind,
          input.label,
          JSON.stringify(input.config),
          input.status ?? "untested",
          input.lastTestedAt ?? null,
          now,
          now
        );
    }
    return this.getConnection(input.id)!;
  }

  updateConnectionStatus(id: string, status: ConnectionStatus): ConnectionRecord | null {
    const now = new Date().toISOString();
    this.db
      .prepare("UPDATE connections SET status = ?, last_tested_at = ?, updated_at = ? WHERE id = ?")
      .run(status, now, now, id);
    return this.getConnection(id);
  }

  deleteConnection(id: string): boolean {
    this.db.prepare("DELETE FROM verified_recipients WHERE connection_id = ?").run(id);
    const res = this.db.prepare("DELETE FROM connections WHERE id = ?").run(id);
    return Number(res.changes) > 0;
  }

  listVerifiedRecipients(connectionId?: string): VerifiedRecipient[] {
    const rows = connectionId
      ? (this.db
          .prepare("SELECT * FROM verified_recipients WHERE connection_id = ? ORDER BY verified_at DESC")
          .all(connectionId) as Array<Record<string, string>>)
      : (this.db
          .prepare("SELECT * FROM verified_recipients ORDER BY verified_at DESC")
          .all() as Array<Record<string, string>>);
    return rows.map((r) =>
      VerifiedRecipientSchema.parse({
        id: r.id,
        connectionId: r.connection_id,
        kind: r.kind,
        address: r.address,
        displayName: r.display_name,
        verifiedAt: r.verified_at
      })
    );
  }

  addVerifiedRecipient(rec: VerifiedRecipient): VerifiedRecipient {
    const parsed = VerifiedRecipientSchema.parse(rec);
    this.db
      .prepare(
        `INSERT OR REPLACE INTO verified_recipients (id, connection_id, kind, address, display_name, verified_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(
        parsed.id,
        parsed.connectionId,
        parsed.kind,
        parsed.address,
        parsed.displayName,
        parsed.verifiedAt
      );
    return parsed;
  }

  listAllowedFolders(): AllowedFolder[] {
    const rows = this.db
      .prepare("SELECT id, path, created_at FROM allowed_folders ORDER BY created_at DESC")
      .all() as Array<{ id: string; path: string; created_at: string }>;
    return rows.map((r) =>
      AllowedFolderSchema.parse({ id: r.id, path: r.path, createdAt: r.created_at })
    );
  }

  addAllowedFolder(id: string, folderPath: string): AllowedFolder {
    const now = new Date().toISOString();
    this.db
      .prepare("INSERT OR IGNORE INTO allowed_folders (id, path, created_at) VALUES (?, ?, ?)")
      .run(id, folderPath, now);
    const row = this.db
      .prepare("SELECT id, path, created_at FROM allowed_folders WHERE path = ?")
      .get(folderPath) as { id: string; path: string; created_at: string };
    return AllowedFolderSchema.parse({ id: row.id, path: row.path, createdAt: row.created_at });
  }

  deleteAllowedFolder(id: string): boolean {
    const res = this.db.prepare("DELETE FROM allowed_folders WHERE id = ?").run(id);
    return Number(res.changes) > 0;
  }

  storeTelegramMessage(msg: {
    connectionId: string;
    chatId: string;
    messageId: string;
    sender: string;
    text: string;
    sentAt: string;
  }): void {
    this.db
      .prepare(
        `INSERT OR IGNORE INTO telegram_messages (
          connection_id, chat_id, message_id, sender, text, sent_at, stored_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        msg.connectionId,
        msg.chatId,
        msg.messageId,
        msg.sender,
        msg.text,
        msg.sentAt,
        new Date().toISOString()
      );
  }

  queryTelegramMessages(
    connectionId: string,
    chatId: string,
    startIso: string,
    endIso: string
  ): Array<{ messageId: string; sender: string; text: string; sentAt: string }> {
    const rows = this.db
      .prepare(
        `SELECT message_id, sender, text, sent_at FROM telegram_messages
         WHERE connection_id = ? AND chat_id = ? AND sent_at >= ? AND sent_at <= ?
         ORDER BY sent_at ASC`
      )
      .all(connectionId, chatId, startIso, endIso) as Array<{
      message_id: string;
      sender: string;
      text: string;
      sent_at: string;
    }>;
    return rows.map((r) => ({
      messageId: r.message_id,
      sender: r.sender,
      text: r.text,
      sentAt: r.sent_at
    }));
  }

  pruneOldData(telegramRetentionDays = 30, runRetentionDays = 90): void {
    const tgCutoff = new Date(Date.now() - telegramRetentionDays * 86_400_000).toISOString();
    const runCutoff = new Date(Date.now() - runRetentionDays * 86_400_000).toISOString();
    this.db.prepare("DELETE FROM telegram_messages WHERE stored_at < ?").run(tgCutoff);
    this.db.prepare("DELETE FROM routine_runs WHERE started_at < ?").run(runCutoff);
  }
}
