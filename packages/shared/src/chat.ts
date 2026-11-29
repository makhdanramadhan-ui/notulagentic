import { z } from "zod";
import { ReasoningEffortSchema } from "./result.js";

export const ChatSessionSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  profileId: z.string().min(1),
  model: z.string().min(1),
  effort: ReasoningEffortSchema.optional(),
  skillIds: z.array(z.string()),
  attachedJobIds: z.array(z.string()),
  createdAt: z.string(),
  updatedAt: z.string()
});
export type ChatSession = z.infer<typeof ChatSessionSchema>;

export const ChatMessageSchema = z.object({
  id: z.string().min(1),
  sessionId: z.string().min(1),
  role: z.enum(["user", "assistant"]),
  kind: z.enum(["message", "compact"]),
  content: z.string(),
  promptTokens: z.number().int().nonnegative().optional(),
  completionTokens: z.number().int().nonnegative().optional(),
  createdAt: z.string()
});
export type ChatMessage = z.infer<typeof ChatMessageSchema>;

export const SkillSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string(),
  instructions: z.string().min(1),
  builtin: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string()
});
export type Skill = z.infer<typeof SkillSchema>;

export const ContextUsageSchema = z.object({
  usedTokens: z.number().int().nonnegative(),
  contextWindow: z.number().int().positive().nullable(),
  percent: z.number().nullable(),
  breakdown: z.object({
    system: z.number().int().nonnegative(),
    skills: z.number().int().nonnegative(),
    attachments: z.number().int().nonnegative(),
    history: z.number().int().nonnegative()
  })
});
export type ContextUsage = z.infer<typeof ContextUsageSchema>;

export interface ChatSessionDetail {
  session: ChatSession;
  messages: ChatMessage[];
  context: ContextUsage;
}

export const CreateChatSessionSchema = z.object({
  title: z.string().min(1).max(120).optional(),
  profileId: z.string().min(1),
  model: z.string().min(1),
  effort: ReasoningEffortSchema.optional(),
  skillIds: z.array(z.string()).default([]),
  attachedJobIds: z.array(z.string()).default([])
});
export type CreateChatSession = z.input<typeof CreateChatSessionSchema>;

export const UpdateChatSessionSchema = z.object({
  title: z.string().min(1).max(120).optional(),
  profileId: z.string().min(1).optional(),
  model: z.string().min(1).optional(),
  effort: ReasoningEffortSchema.nullable().optional(),
  skillIds: z.array(z.string()).optional(),
  attachedJobIds: z.array(z.string()).optional()
});
export type UpdateChatSession = z.infer<typeof UpdateChatSessionSchema>;

export const SkillInputSchema = z.object({
  name: z.string().trim().min(1).max(80),
  description: z.string().trim().max(240).default(""),
  instructions: z.string().trim().min(1).max(8000)
});
export type SkillInput = z.input<typeof SkillInputSchema>;
