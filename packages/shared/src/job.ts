import { z } from "zod";
import { InputTypeSchema, ResultModeSchema } from "./result.js";

export const JobStatusSchema = z.enum(["queued", "running", "completed", "failed", "cancelled"]);
export type JobStatus = z.infer<typeof JobStatusSchema>;

export const JobStageSchema = z.enum([
  "queued",
  "parsing",
  "analyzing",
  "chunking",
  "llm_map",
  "llm_reduce",
  "finalizing",
  "completed",
  "failed",
  "cancelled"
]);
export type JobStage = z.infer<typeof JobStageSchema>;

export const CreateJobRequestSchema = z.object({
  filePath: z.string().min(1),
  inputType: InputTypeSchema.optional(),
  mode: ResultModeSchema.default({ kind: "deterministic" }),
  template: z.string().optional(),
  runDirect: z.boolean().optional()
});
export type CreateJobRequest = z.infer<typeof CreateJobRequestSchema>;

export const JobRecordSchema = z.object({
  id: z.string().min(1),
  inputType: InputTypeSchema,
  fileName: z.string().min(1),
  filePath: z.string().min(1),
  fileHash: z.string().min(1),
  sizeBytes: z.number().int().nonnegative(),
  mode: ResultModeSchema,
  template: z.string().nullable(),
  status: JobStatusSchema,
  stage: JobStageSchema,
  message: z.string().nullable(),
  error: z.string().nullable(),
  createdAt: z.string(),
  finishedAt: z.string().nullable()
});
export type JobRecord = z.infer<typeof JobRecordSchema>;

export const JobEventSchema = z.object({
  jobId: z.string().min(1),
  status: JobStatusSchema,
  stage: JobStageSchema,
  message: z.string(),
  progress: z.number().min(0).max(100).optional(),
  timestamp: z.string()
});
export type JobEvent = z.infer<typeof JobEventSchema>;

export const PresetIdSchema = z.enum([
  "ollama",
  "lmstudio",
  "groq",
  "gemini",
  "openrouter",
  "openai",
  "anthropic",
  "deepseek",
  "mistral",
  "custom"
]);
export type PresetId = z.infer<typeof PresetIdSchema>;

export const ProviderProfileSchema = z.object({
  id: z.string().min(1),
  preset: PresetIdSchema,
  label: z.string().min(1),
  baseUrl: z.string().url(),
  apiKeyRef: z.string().optional(),
  defaultModel: z.string().min(1),
  contextWindow: z.number().int().positive().optional(),
  supportsJsonMode: z.boolean().optional(),
  supportsTranscription: z.boolean().optional()
});
export type ProviderProfile = z.infer<typeof ProviderProfileSchema>;
