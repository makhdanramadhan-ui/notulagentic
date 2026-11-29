import type { FastifyInstance, FastifyReply } from "fastify";
import { z } from "zod";
import {
  CreateChatSessionSchema,
  ModelAssignmentsSchema,
  SkillInputSchema,
  UpdateChatSessionSchema,
  type ChatMessage,
  type ChatSession,
  type ChatSessionDetail,
  type ContextUsage,
  type ProviderModel,
  type ProviderProfile
} from "@notulagentic/shared";
import { exportResultToMarkdown } from "../export/markdown.js";
import {
  callChatCompletion,
  withModelChoice,
  type ChatMessage as LlmMessage
} from "../llm/client.js";
import { PROVIDER_PRESETS } from "../llm/presets.js";
import { ChatStore } from "../store/chatStore.js";
import type { EngineStore } from "../store/database.js";

export const AUTO_COMPACT_PERCENT = 85;
const REPLY_MAX_TOKENS = 4096;
const SendMessageSchema = z.object({ content: z.string().trim().min(1).max(100_000) });

const BASE_SYSTEM_PROMPT = [
  "You are the NotulAgentic assistant, running inside a desktop app that summarizes documents, spreadsheets, meetings, and chats.",
  "Answer in the language the user writes in. Be concise and concrete.",
  "When attached results are provided, ground every factual claim in them and say clearly when the answer is not in the attachments.",
  "Never invent numbers, names, or dates."
].join("\n");

const COMPACT_PROMPT = [
  "Summarize the conversation below so it can replace the full history.",
  "Keep: the user's goals, decisions made, facts and numbers stated, open questions, and any instructions the user gave about format or tone.",
  "Write in the same language as the conversation, as compact bullet points, at most 300 words."
].join("\n");

export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

export function modelCatalogKey(profileId: string): string {
  return `modelCatalog:${profileId}`;
}

export function activeHistory(messages: ChatMessage[]): ChatMessage[] {
  let lastCompact = -1;
  messages.forEach((m, i) => {
    if (m.kind === "compact") lastCompact = i;
  });
  return lastCompact === -1 ? messages : messages.slice(lastCompact);
}

interface ChatRouteOptions {
  engineStore: EngineStore;
  getApiKey: (ref?: string) => string | undefined;
}

export function registerChatRoutes(app: FastifyInstance, opts: ChatRouteOptions): ChatStore {
  const { engineStore, getApiKey } = opts;
  const chatStore = new ChatStore(engineStore.getRawDb());

  function findProfile(id: string): ProviderProfile | undefined {
    return engineStore.listProviders().find((p) => p.id === id);
  }

  function contextWindowFor(session: ChatSession, profile?: ProviderProfile): number | null {
    const catalog =
      engineStore.getSetting<ProviderModel[]>(modelCatalogKey(session.profileId)) ?? [];
    const known = catalog.find((m) => m.id === session.model)?.contextWindow;
    if (known) return known;
    if (profile?.contextWindow) return profile.contextWindow;
    const preset = PROVIDER_PRESETS.find((p) => p.id === profile?.preset);
    return preset?.defaultContextWindow ?? null;
  }

  function buildPrompt(session: ChatSession, messages: ChatMessage[]) {
    const skills = session.skillIds
      .map((id) => chatStore.getSkill(id))
      .filter((s): s is NonNullable<typeof s> => s !== null);
    const skillText = skills.length
      ? `Active skills (follow all of them):\n${skills.map((s) => `## ${s.name}\n${s.instructions}`).join("\n\n")}`
      : "";
    const attachments = session.attachedJobIds
      .map((jobId) => {
        const job = engineStore.getJob(jobId);
        const result = engineStore.getResult(jobId);
        return job && result ? exportResultToMarkdown(job, result) : null;
      })
      .filter((t): t is string => t !== null);
    const attachmentText = attachments.length
      ? `Attached results from NotulAgentic history:\n\n${attachments.join("\n\n---\n\n")}`
      : "";

    const history = activeHistory(messages);
    const llmMessages: LlmMessage[] = [
      {
        role: "system",
        content: [BASE_SYSTEM_PROMPT, skillText, attachmentText].filter(Boolean).join("\n\n")
      }
    ];
    for (const m of history) {
      llmMessages.push(
        m.kind === "compact"
          ? { role: "system", content: `Summary of the earlier conversation:\n${m.content}` }
          : { role: m.role, content: m.content }
      );
    }

    const breakdown = {
      system: estimateTokens(BASE_SYSTEM_PROMPT),
      skills: estimateTokens(skillText),
      attachments: estimateTokens(attachmentText),
      history: history.reduce((acc, m) => acc + estimateTokens(m.content), 0)
    };
    return { llmMessages, breakdown, history };
  }

  function contextFor(session: ChatSession, messages: ChatMessage[]): ContextUsage {
    const profile = findProfile(session.profileId);
    const { breakdown } = buildPrompt(session, messages);
    const usedTokens =
      breakdown.system + breakdown.skills + breakdown.attachments + breakdown.history;
    const contextWindow = contextWindowFor(session, profile);
    return {
      usedTokens,
      contextWindow,
      percent: contextWindow
        ? Math.min(100, Math.round((usedTokens / contextWindow) * 1000) / 10)
        : null,
      breakdown
    };
  }

  function detail(session: ChatSession): ChatSessionDetail {
    const messages = chatStore.listMessages(session.id);
    return { session, messages, context: contextFor(session, messages) };
  }

  function resolveLlm(session: ChatSession) {
    const stored = findProfile(session.profileId);
    if (!stored) {
      throw new ChatError(
        400,
        "provider_not_found",
        "Provider sesi ini sudah dihapus. Pilih provider lain."
      );
    }
    return {
      profile: withModelChoice(stored, session.model, session.effort ?? null),
      apiKey: getApiKey(stored.apiKeyRef)
    };
  }

  async function compact(session: ChatSession): Promise<void> {
    const history = activeHistory(chatStore.listMessages(session.id));
    if (history.filter((m) => m.kind === "message").length < 2) {
      throw new ChatError(400, "nothing_to_compact", "Belum ada cukup pesan untuk diringkas.");
    }
    const { profile, apiKey } = resolveLlm(session);
    const transcript = history
      .map((m) =>
        m.kind === "compact" ? `[earlier summary]\n${m.content}` : `${m.role}: ${m.content}`
      )
      .join("\n\n");
    const res = await callChatCompletion({
      profile,
      apiKey,
      maxTokens: 1024,
      messages: [
        { role: "system", content: COMPACT_PROMPT },
        {
          role: "user",
          content: `<conversation>\n${transcript}\n</conversation>\n\nWrite the summary of the conversation above now. Do not continue the conversation.`
        }
      ]
    });
    chatStore.addMessage({
      sessionId: session.id,
      role: "assistant",
      kind: "compact",
      content: res.content.trim(),
      promptTokens: res.usage?.promptTokens,
      completionTokens: res.usage?.completionTokens
    });
  }

  function requireSession(id: string): ChatSession {
    const session = chatStore.getSession(id);
    if (!session) throw new ChatError(404, "session_not_found", "Sesi tidak ditemukan.");
    return session;
  }

  app.get("/chat/sessions", async () => ({ ok: true, sessions: chatStore.listSessions() }));

  app.post("/chat/sessions", async (request, reply) => {
    const parsed = CreateChatSessionSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply
        .code(400)
        .send({ ok: false, error: "invalid_payload", issues: parsed.error.issues });
    }
    if (!findProfile(parsed.data.profileId)) {
      return reply.code(400).send({ ok: false, error: "provider_not_found" });
    }
    const session = chatStore.createSession({
      ...parsed.data,
      title: parsed.data.title ?? "Sesi baru"
    });
    return { ok: true, ...detail(session) };
  });

  app.get("/chat/sessions/:id", async (request, reply) =>
    handle(reply, () => ({
      ok: true,
      ...detail(requireSession((request.params as { id: string }).id))
    }))
  );

  app.patch("/chat/sessions/:id", async (request, reply) =>
    handle(reply, () => {
      const { id } = request.params as { id: string };
      requireSession(id);
      const parsed = UpdateChatSessionSchema.safeParse(request.body);
      if (!parsed.success)
        throw new ChatError(400, "invalid_payload", parsed.error.issues[0]?.message ?? "");
      if (parsed.data.profileId && !findProfile(parsed.data.profileId)) {
        throw new ChatError(400, "provider_not_found", "Provider tidak ditemukan.");
      }
      return { ok: true, ...detail(chatStore.updateSession(id, parsed.data)!) };
    })
  );

  app.delete("/chat/sessions/:id", async (request, reply) => {
    const deleted = chatStore.deleteSession((request.params as { id: string }).id);
    if (!deleted) return reply.code(404).send({ ok: false, error: "session_not_found" });
    return { ok: true };
  });

  app.post("/chat/sessions/:id/messages", async (request, reply) =>
    handle(reply, async () => {
      let session = requireSession((request.params as { id: string }).id);
      const body = SendMessageSchema.safeParse(request.body);
      if (!body.success) throw new ChatError(400, "empty_message", "Pesan kosong.");
      const content = body.data.content;

      const pending = contextFor(session, [
        ...chatStore.listMessages(session.id),
        {
          id: "pending",
          sessionId: session.id,
          role: "user",
          kind: "message",
          content,
          createdAt: new Date().toISOString()
        }
      ]);
      const compactable =
        activeHistory(chatStore.listMessages(session.id)).filter((m) => m.kind === "message")
          .length >= 2;
      if (pending.percent !== null && pending.percent >= AUTO_COMPACT_PERCENT && compactable) {
        await compact(session);
      }

      const isFirst = chatStore.listMessages(session.id).length === 0;
      const userMessage = chatStore.addMessage({
        sessionId: session.id,
        role: "user",
        kind: "message",
        content
      });
      try {
        const { profile, apiKey } = resolveLlm(session);
        const { llmMessages } = buildPrompt(session, chatStore.listMessages(session.id));
        const res = await callChatCompletion({
          profile,
          apiKey,
          maxTokens: REPLY_MAX_TOKENS,
          temperature: engineStore.getSetting<number>("llmTemperature") ?? 0.3,
          messages: llmMessages
        });
        chatStore.addMessage({
          sessionId: session.id,
          role: "assistant",
          kind: "message",
          content: res.content,
          promptTokens: res.usage?.promptTokens,
          completionTokens: res.usage?.completionTokens
        });
      } catch (err) {
        chatStore.deleteMessage(userMessage.id);
        throw err;
      }
      if (isFirst) {
        const title = content.replace(/\s+/g, " ").slice(0, 60);
        session = chatStore.updateSession(session.id, { title }) ?? session;
      }
      return { ok: true, ...detail(requireSession(session.id)) };
    })
  );

  app.post("/chat/sessions/:id/compact", async (request, reply) =>
    handle(reply, async () => {
      const session = requireSession((request.params as { id: string }).id);
      await compact(session);
      return { ok: true, ...detail(requireSession(session.id)) };
    })
  );

  app.get("/skills", async () => ({ ok: true, skills: chatStore.listSkills() }));

  app.post("/skills", async (request, reply) => {
    const parsed = SkillInputSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply
        .code(400)
        .send({ ok: false, error: "invalid_payload", issues: parsed.error.issues });
    }
    return { ok: true, skill: chatStore.createSkill(parsed.data) };
  });

  app.patch("/skills/:id", async (request, reply) => {
    const { id } = request.params as { id: string };
    const existing = chatStore.getSkill(id);
    if (!existing) return reply.code(404).send({ ok: false, error: "skill_not_found" });
    if (existing.builtin) return reply.code(403).send({ ok: false, error: "builtin_skill" });
    const parsed = SkillInputSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply
        .code(400)
        .send({ ok: false, error: "invalid_payload", issues: parsed.error.issues });
    }
    return { ok: true, skill: chatStore.updateSkill(id, parsed.data) };
  });

  app.delete("/skills/:id", async (request, reply) => {
    const { id } = request.params as { id: string };
    const existing = chatStore.getSkill(id);
    if (!existing) return reply.code(404).send({ ok: false, error: "skill_not_found" });
    if (existing.builtin) return reply.code(403).send({ ok: false, error: "builtin_skill" });
    chatStore.deleteSkill(id);
    for (const session of chatStore.listSessions()) {
      if (session.skillIds.includes(id)) {
        chatStore.updateSession(session.id, { skillIds: session.skillIds.filter((s) => s !== id) });
      }
    }
    return { ok: true };
  });

  app.get("/model-assignments", async () => ({
    ok: true,
    assignments: ModelAssignmentsSchema.parse(engineStore.getSetting("modelAssignments") ?? {})
  }));

  app.put("/model-assignments", async (request, reply) => {
    const parsed = ModelAssignmentsSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply
        .code(400)
        .send({ ok: false, error: "invalid_payload", issues: parsed.error.issues });
    }
    engineStore.setSetting("modelAssignments", parsed.data);
    return { ok: true, assignments: parsed.data };
  });

  return chatStore;
}

class ChatError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string
  ) {
    super(message);
  }
}

async function handle<T>(reply: FastifyReply, fn: () => T | Promise<T>) {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof ChatError) {
      return reply.code(err.status).send({ ok: false, error: err.code, message: err.message });
    }
    return reply.code(502).send({
      ok: false,
      error: "llm_failed",
      message: err instanceof Error ? err.message : String(err)
    });
  }
}
