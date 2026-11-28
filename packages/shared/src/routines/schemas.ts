import { z } from "zod";

export const TimeRangeSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("previous_day"),
    startTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
    endTime: z.string().regex(/^\d{2}:\d{2}$/).optional()
  }),
  z.object({
    kind: z.literal("since_last_run")
  }),
  z.object({
    kind: z.literal("last_n_hours"),
    hours: z.number().int().min(1).max(720)
  }),
  z.object({
    kind: z.literal("previous_week"),
    weekStartsOn: z.enum(["monday", "sunday"]).default("monday")
  }),
  z.object({
    kind: z.literal("previous_month")
  }),
  z.object({
    kind: z.literal("custom_relative"),
    startOffsetMinutes: z.number().int().min(-43200).max(0),
    endOffsetMinutes: z.number().int().min(-43200).max(0)
  })
]);
export type TimeRange = z.infer<typeof TimeRangeSchema>;

export const BlockKindSchema = z.enum([
  "trigger",
  "source",
  "filter",
  "process",
  "logic",
  "output"
]);
export type BlockKind = z.infer<typeof BlockKindSchema>;

export const PortTypeSchema = z.enum(["none", "items", "results", "digest", "value"]);
export type PortType = z.infer<typeof PortTypeSchema>;

export const BlockInstanceSchema = z.object({
  id: z.string().min(1),
  block: z.string().min(1),
  params: z.record(z.string(), z.unknown()).default({})
});
export type BlockInstance = z.infer<typeof BlockInstanceSchema>;

export const MissedRunPolicySchema = z.enum(["ask", "run", "skip"]);
export type MissedRunPolicy = z.infer<typeof MissedRunPolicySchema>;

export const RoutinePlanSchema = z.object({
  schemaVersion: z.literal(1),
  name: z.string().min(1).max(120),
  description: z.string().max(500).default(""),
  timezone: z.string().min(1),
  trigger: BlockInstanceSchema,
  steps: z.array(BlockInstanceSchema).min(1).max(20),
  missedRunPolicy: MissedRunPolicySchema.default("ask")
});
export type RoutinePlan = z.infer<typeof RoutinePlanSchema>;

export const BuilderResponseSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("plan"),
    plan: RoutinePlanSchema,
    explanation: z.string().min(1)
  }),
  z.object({
    type: z.literal("question"),
    question: z.string().min(1),
    options: z.array(z.string()).default([])
  }),
  z.object({
    type: z.literal("unsupported"),
    reason: z.string().min(1),
    alternative: z.string().optional()
  })
]);
export type BuilderResponse = z.infer<typeof BuilderResponseSchema>;

export const ValidationIssueSchema = z.object({
  path: z.string(),
  code: z.string(),
  message: z.string()
});
export type ValidationIssue = z.infer<typeof ValidationIssueSchema>;

export const PermissionCategorySchema = z.enum([
  "read",
  "send",
  "llm",
  "write",
  "never"
]);
export type PermissionCategory = z.infer<typeof PermissionCategorySchema>;

export const PermissionEntrySchema = z.object({
  key: z.string(),
  category: PermissionCategorySchema,
  label: z.string(),
  isNew: z.boolean().optional()
});
export type PermissionEntry = z.infer<typeof PermissionEntrySchema>;

export const RoutineStatusSchema = z.enum([
  "draft",
  "active",
  "paused",
  "error",
  "needs_attention"
]);
export type RoutineStatus = z.infer<typeof RoutineStatusSchema>;

export const RoutineRecordSchema = z.object({
  id: z.string(),
  name: z.string(),
  plan: RoutinePlanSchema,
  status: RoutineStatusSchema,
  workflowId: z.string().nullable().optional(),
  workflowHash: z.string().nullable().optional(),
  editedInN8n: z.boolean().default(false),
  builderProfileId: z.string().nullable().optional(),
  missedRunPolicy: MissedRunPolicySchema.default("ask"),
  lastScheduledAt: z.string().nullable().optional(),
  lastRunAt: z.string().nullable().optional(),
  nextRunAt: z.string().nullable().optional(),
  createdAt: z.string(),
  updatedAt: z.string()
});
export type RoutineRecord = z.infer<typeof RoutineRecordSchema>;

export const RoutineRunTriggerSchema = z.enum([
  "scheduled",
  "manual",
  "catchup",
  "dry_run"
]);
export type RoutineRunTrigger = z.infer<typeof RoutineRunTriggerSchema>;

export const RoutineRunStatusSchema = z.enum([
  "running",
  "success",
  "error",
  "skipped_empty",
  "skipped_overlap",
  "cancelled"
]);
export type RoutineRunStatus = z.infer<typeof RoutineRunStatusSchema>;

export const RoutineRunRecordSchema = z.object({
  id: z.string(),
  routineId: z.string(),
  triggerKind: RoutineRunTriggerSchema,
  scheduledFor: z.string().nullable().optional(),
  rangeStart: z.string().nullable().optional(),
  rangeEnd: z.string().nullable().optional(),
  status: RoutineRunStatusSchema,
  itemsCount: z.number().int().nonnegative().default(0),
  jobIds: z.array(z.string()).default([]),
  outputs: z.array(z.record(z.string(), z.unknown())).default([]),
  gaps: z.array(z.string()).default([]),
  error: z.string().nullable().optional(),
  startedAt: z.string(),
  finishedAt: z.string().nullable().optional()
});
export type RoutineRunRecord = z.infer<typeof RoutineRunRecordSchema>;

export const RoutineMessageSchema = z.object({
  id: z.string(),
  routineId: z.string(),
  role: z.enum(["user", "assistant"]),
  content: z.string(),
  responseType: z.enum(["plan", "question", "unsupported", "text"]).nullable().optional(),
  createdAt: z.string()
});
export type RoutineMessage = z.infer<typeof RoutineMessageSchema>;

export const ConnectionKindSchema = z.enum(["email", "telegram", "folder"]);
export type ConnectionKind = z.infer<typeof ConnectionKindSchema>;

export const ConnectionStatusSchema = z.enum(["ok", "error", "expired", "untested"]);
export type ConnectionStatus = z.infer<typeof ConnectionStatusSchema>;

export const ConnectionRecordSchema = z.object({
  id: z.string(),
  kind: ConnectionKindSchema,
  label: z.string(),
  config: z.record(z.string(), z.unknown()),
  status: ConnectionStatusSchema,
  lastTestedAt: z.string().nullable().optional(),
  createdAt: z.string(),
  updatedAt: z.string()
});
export type ConnectionRecord = z.infer<typeof ConnectionRecordSchema>;

export const VerifiedRecipientSchema = z.object({
  id: z.string(),
  connectionId: z.string(),
  kind: z.enum(["email", "telegram_chat"]),
  address: z.string(),
  displayName: z.string(),
  verifiedAt: z.string()
});
export type VerifiedRecipient = z.infer<typeof VerifiedRecipientSchema>;

export const AllowedFolderSchema = z.object({
  id: z.string(),
  path: z.string(),
  createdAt: z.string()
});
export type AllowedFolder = z.infer<typeof AllowedFolderSchema>;

export const MissedRunItemSchema = z.object({
  routineId: z.string(),
  routineName: z.string(),
  scheduledFor: z.string(),
  missedRunPolicy: MissedRunPolicySchema
});
export type MissedRunItem = z.infer<typeof MissedRunItemSchema>;

export const RoutineRunEventSchema = z.object({
  runId: z.string(),
  routineId: z.string(),
  blockId: z.string().optional(),
  block: z.string().optional(),
  status: z.enum(["started", "step_started", "step_done", "finished", "error"]),
  message: z.string(),
  timestamp: z.string()
});
export type RoutineRunEvent = z.infer<typeof RoutineRunEventSchema>;
