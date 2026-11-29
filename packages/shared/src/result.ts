import { z } from "zod";

export const InputTypeSchema = z.enum(["document", "data", "meeting", "chat"]);
export type InputType = z.infer<typeof InputTypeSchema>;

export const SourceRefSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("page"),
    page: z.number().int().positive(),
    quote: z.string()
  }),
  z.object({
    kind: z.literal("slide"),
    slide: z.number().int().positive(),
    part: z.enum(["body", "notes"]),
    quote: z.string()
  }),
  z.object({
    kind: z.literal("time"),
    startSec: z.number().nonnegative(),
    endSec: z.number().nonnegative(),
    quote: z.string()
  }),
  z.object({
    kind: z.literal("chat"),
    line: z.number().int().positive(),
    author: z.string(),
    at: z.string(),
    quote: z.string()
  }),
  z.object({
    kind: z.literal("metric"),
    metricId: z.string().min(1),
    value: z.union([z.number(), z.string()])
  })
]);
export type SourceRef = z.infer<typeof SourceRefSchema>;

export const PointStatusSchema = z.enum(["ok", "unverified", "number_mismatch"]);
export type PointStatus = z.infer<typeof PointStatusSchema>;

export const PointSchema = z.object({
  id: z.string().min(1),
  text: z.string().min(1),
  refs: z.array(SourceRefSchema),
  status: PointStatusSchema
});
export type Point = z.infer<typeof PointSchema>;

export const TaskSchema = z.object({
  id: z.string().min(1),
  what: z.string().min(1),
  who: z.string().optional(),
  due: z.string().optional(),
  done: z.boolean().optional(),
  refs: z.array(SourceRefSchema),
  status: PointStatusSchema
});
export type Task = z.infer<typeof TaskSchema>;

export const EntityTypeSchema = z.enum([
  "date",
  "deadline",
  "money",
  "percent",
  "email",
  "phone"
]);
export type EntityType = z.infer<typeof EntityTypeSchema>;

export const EntitySchema = z.object({
  type: EntityTypeSchema,
  value: z.string().min(1),
  ref: SourceRefSchema
});
export type Entity = z.infer<typeof EntitySchema>;

export const OutlineItemSchema = z.object({
  title: z.string().min(1),
  level: z.number().int().positive().optional(),
  ref: SourceRefSchema
});
export type OutlineItem = z.infer<typeof OutlineItemSchema>;

export const ColumnTypeSchema = z.enum(["number", "date", "boolean", "text"]);
export type ColumnType = z.infer<typeof ColumnTypeSchema>;

export const OutlierItemSchema = z.object({
  rowIndex: z.number().int().positive(),
  value: z.number(),
  bound: z.enum(["low", "high"])
});
export type OutlierItem = z.infer<typeof OutlierItemSchema>;

export const CategoryCountSchema = z.object({
  value: z.string(),
  count: z.number().int().nonnegative()
});
export type CategoryCount = z.infer<typeof CategoryCountSchema>;

export const ColumnProfileSchema = z.object({
  name: z.string(),
  inferredType: ColumnTypeSchema,
  count: z.number().int().nonnegative(),
  missing: z.number().int().nonnegative(),
  unique: z.number().int().nonnegative(),
  numeric: z
    .object({
      sum: z.number(),
      mean: z.number(),
      median: z.number(),
      min: z.number(),
      max: z.number(),
      std: z.number(),
      q1: z.number(),
      q3: z.number(),
      outliers: z.array(OutlierItemSchema)
    })
    .optional(),
  categories: z.array(CategoryCountSchema).optional(),
  dateRange: z
    .object({
      min: z.string(),
      max: z.string()
    })
    .optional()
});
export type ColumnProfile = z.infer<typeof ColumnProfileSchema>;

export const TrendPointSchema = z.object({
  period: z.string(),
  value: z.number(),
  delta: z.number().nullable(),
  deltaPct: z.number().nullable(),
  metricId: z.string()
});
export type TrendPoint = z.infer<typeof TrendPointSchema>;

export const SheetTrendSchema = z.object({
  dateColumn: z.string(),
  valueColumn: z.string(),
  granularity: z.enum(["day", "month"]),
  points: z.array(TrendPointSchema)
});
export type SheetTrend = z.infer<typeof SheetTrendSchema>;

export const MetricEntrySchema = z.object({
  metricId: z.string(),
  label: z.string(),
  value: z.union([z.number(), z.string()])
});
export type MetricEntry = z.infer<typeof MetricEntrySchema>;

export const SheetProfileSchema = z.object({
  name: z.string(),
  rowCount: z.number().int().nonnegative(),
  columnCount: z.number().int().nonnegative(),
  duplicateRows: z.number().int().nonnegative(),
  columns: z.array(ColumnProfileSchema),
  trends: z.array(SheetTrendSchema),
  metrics: z.array(MetricEntrySchema)
});
export type SheetProfile = z.infer<typeof SheetProfileSchema>;

export const DataProfileSchema = z.object({
  sheets: z.array(SheetProfileSchema)
});
export type DataProfile = z.infer<typeof DataProfileSchema>;

export const UnansweredQuestionSchema = z.object({
  line: z.number().int().positive(),
  author: z.string(),
  at: z.string(),
  text: z.string()
});
export type UnansweredQuestion = z.infer<typeof UnansweredQuestionSchema>;

export const ChatStatsSchema = z.object({
  totalMessages: z.number().int().nonnegative(),
  systemMessagesIgnored: z.number().int().nonnegative(),
  dateRange: z
    .object({
      start: z.string(),
      end: z.string()
    })
    .nullable(),
  messagesByAuthor: z.array(z.object({ author: z.string(), count: z.number().int().nonnegative() })),
  busiestHour: z.number().int().min(0).max(23).nullable(),
  busiestDay: z.string().nullable(),
  sharedLinks: z.array(z.object({ url: z.string(), author: z.string(), line: z.number().int().positive() })),
  sharedFiles: z.array(z.object({ name: z.string(), author: z.string(), line: z.number().int().positive() })),
  mentions: z.array(z.object({ target: z.string(), count: z.number().int().nonnegative() })),
  unansweredQuestions: z.array(UnansweredQuestionSchema)
});
export type ChatStats = z.infer<typeof ChatStatsSchema>;

export const TranscriptSegmentSchema = z.object({
  startSec: z.number().nonnegative(),
  endSec: z.number().nonnegative(),
  text: z.string()
});
export type TranscriptSegment = z.infer<typeof TranscriptSegmentSchema>;

export const ReasoningEffortSchema = z.enum(["none", "minimal", "low", "medium", "high", "xhigh", "max"]);
export type ReasoningEffort = z.infer<typeof ReasoningEffortSchema>;

export const ResultModeSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("deterministic") }),
  z.object({
    kind: z.literal("llm"),
    provider: z.string().min(1),
    model: z.string().min(1),
    profileId: z.string().optional(),
    effort: ReasoningEffortSchema.optional()
  })
]);
export type ResultMode = z.infer<typeof ResultModeSchema>;

export const ResultSchema = z.object({
  jobId: z.string().min(1),
  inputType: InputTypeSchema,
  mode: ResultModeSchema,
  createdAt: z.string(),
  durationMs: z.number().nonnegative(),
  language: z.string().optional(),
  outline: z.array(OutlineItemSchema).optional(),
  extractive: z.array(PointSchema).optional(),
  keywords: z.array(z.string()).optional(),
  entities: z.array(EntitySchema).optional(),
  summary: z.array(PointSchema).optional(),
  decisions: z.array(PointSchema).optional(),
  tasks: z.array(TaskSchema).optional(),
  openQuestions: z.array(PointSchema).optional(),
  risks: z.array(PointSchema).optional(),
  data: DataProfileSchema.optional(),
  chatStats: ChatStatsSchema.optional(),
  transcript: z.array(TranscriptSegmentSchema).optional(),
  warnings: z.array(z.string())
});
export type Result = z.infer<typeof ResultSchema>;
