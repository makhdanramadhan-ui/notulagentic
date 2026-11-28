import { z } from "zod";

export const EngineHealthSchema = z.object({
  ok: z.literal(true),
  service: z.literal("notulagentic-engine"),
  version: z.string(),
  pid: z.number().int().positive(),
  uptimeSec: z.number().nonnegative()
});
export type EngineHealth = z.infer<typeof EngineHealthSchema>;

export const ToolHelloRequestSchema = z.object({
  message: z.string().min(1).max(2000),
  source: z.string().default("n8n")
});
export type ToolHelloRequest = z.infer<typeof ToolHelloRequestSchema>;

export const ToolHelloResponseSchema = z.object({
  ok: z.literal(true),
  echoed: z.string(),
  source: z.string(),
  handledBy: z.literal("engine"),
  pid: z.number().int().positive(),
  timestamp: z.string()
});
export type ToolHelloResponse = z.infer<typeof ToolHelloResponseSchema>;

export const SpikeHelloRequestSchema = z.object({
  message: z.string().min(1).max(2000)
});
export type SpikeHelloRequest = z.infer<typeof SpikeHelloRequestSchema>;

export const SpikeHelloResponseSchema = z.object({
  ok: z.literal(true),
  enginePid: z.number().int().positive(),
  workflowId: z.string(),
  n8nReply: ToolHelloResponseSchema,
  roundTripMs: z.number().nonnegative()
});
export type SpikeHelloResponse = z.infer<typeof SpikeHelloResponseSchema>;

export const RuntimeComponentStatusSchema = z.enum(["pending", "starting", "ready", "error"]);
export type RuntimeComponentStatus = z.infer<typeof RuntimeComponentStatusSchema>;

export const RuntimeStatusSchema = z.object({
  engine: RuntimeComponentStatusSchema,
  n8n: RuntimeComponentStatusSchema,
  workflow: RuntimeComponentStatusSchema,
  engineUrl: z.string().optional(),
  n8nUrl: z.string().optional(),
  enginePid: z.number().int().positive().optional(),
  n8nPid: z.number().int().positive().optional(),
  error: z.string().optional()
});
export type RuntimeStatus = z.infer<typeof RuntimeStatusSchema>;
