import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import {
  ChatMessageSchema,
  ChatSessionSchema,
  SkillSchema,
  type ChatMessage,
  type ChatSession,
  type ReasoningEffort,
  type Skill,
  type SkillInput,
  type UpdateChatSession
} from "@notulagentic/shared";

interface SessionRow {
  id: string;
  title: string;
  profile_id: string;
  model: string;
  effort: string | null;
  skill_ids_json: string;
  attached_job_ids_json: string;
  created_at: string;
  updated_at: string;
}

interface MessageRow {
  id: string;
  session_id: string;
  role: string;
  kind: string;
  content: string;
  prompt_tokens: number | null;
  completion_tokens: number | null;
  created_at: string;
}

interface SkillRow {
  id: string;
  name: string;
  description: string;
  instructions: string;
  builtin: number;
  created_at: string;
  updated_at: string;
}

export const BUILTIN_SKILLS: Array<Pick<Skill, "id" | "name" | "description" | "instructions">> = [
  {
    id: "skill-builtin-minutes",
    name: "Formal minutes",
    description: "Formal meeting minutes with agenda, decisions, and action items.",
    instructions:
      "Write formal meeting minutes: title, date if known, attendees if known, agenda, discussion per agenda item, decisions, and action items (owner, deadline). Use only facts from the conversation or attached results; write 'not stated' when a field is unknown."
  },
  {
    id: "skill-builtin-email",
    name: "Short email",
    description: "Ready-to-send email of at most 150 words.",
    instructions:
      "Turn the requested content into a polite, ready-to-send email of at most 150 words with a subject line, greeting, 2-4 short paragraphs or bullets, and a closing. Do not invent names, numbers, or dates."
  },
  {
    id: "skill-builtin-tasks",
    name: "Task list",
    description: "Checklist of tasks with owner and deadline.",
    instructions:
      "Extract every actionable task as a markdown checklist: '- [ ] task (owner, deadline)'. Write '-' for an unknown owner or deadline. Group by owner when there are more than five tasks. Do not add tasks that are not supported by the source."
  },
  {
    id: "skill-builtin-plain",
    name: "Explain simply",
    description: "Explain for a non-technical reader.",
    instructions:
      "Explain for a reader with no technical background: short sentences, no jargon (or explain it in one clause), one everyday example when it helps, and a one-sentence takeaway at the end."
  }
];

function mapSession(row: SessionRow): ChatSession {
  return ChatSessionSchema.parse({
    id: row.id,
    title: row.title,
    profileId: row.profile_id,
    model: row.model,
    effort: row.effort ?? undefined,
    skillIds: JSON.parse(row.skill_ids_json) as string[],
    attachedJobIds: JSON.parse(row.attached_job_ids_json) as string[],
    createdAt: row.created_at,
    updatedAt: row.updated_at
  });
}

function mapMessage(row: MessageRow): ChatMessage {
  return ChatMessageSchema.parse({
    id: row.id,
    sessionId: row.session_id,
    role: row.role,
    kind: row.kind,
    content: row.content,
    promptTokens: row.prompt_tokens ?? undefined,
    completionTokens: row.completion_tokens ?? undefined,
    createdAt: row.created_at
  });
}

function mapSkill(row: SkillRow): Skill {
  return SkillSchema.parse({
    id: row.id,
    name: row.name,
    description: row.description,
    instructions: row.instructions,
    builtin: row.builtin === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  });
}

export class ChatStore {
  constructor(private readonly db: DatabaseSync) {
    const now = new Date().toISOString();
    const seed = db.prepare(
      `INSERT INTO skills (id, name, description, instructions, builtin, created_at, updated_at)
       VALUES (?, ?, ?, ?, 1, ?, ?)
       ON CONFLICT(id) DO UPDATE SET name = excluded.name, description = excluded.description,
         instructions = excluded.instructions`
    );
    for (const skill of BUILTIN_SKILLS) {
      seed.run(skill.id, skill.name, skill.description, skill.instructions, now, now);
    }
  }

  listSessions(): ChatSession[] {
    const rows = this.db
      .prepare("SELECT * FROM chat_sessions ORDER BY updated_at DESC")
      .all() as unknown as SessionRow[];
    return rows.map(mapSession);
  }

  getSession(id: string): ChatSession | null {
    const row = this.db.prepare("SELECT * FROM chat_sessions WHERE id = ?").get(id) as
      SessionRow | undefined;
    return row ? mapSession(row) : null;
  }

  createSession(input: {
    title: string;
    profileId: string;
    model: string;
    effort?: ReasoningEffort;
    skillIds: string[];
    attachedJobIds: string[];
  }): ChatSession {
    const id = `chat-${randomUUID().slice(0, 12)}`;
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO chat_sessions (id, title, profile_id, model, effort, skill_ids_json,
           attached_job_ids_json, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        input.title,
        input.profileId,
        input.model,
        input.effort ?? null,
        JSON.stringify(input.skillIds),
        JSON.stringify(input.attachedJobIds),
        now,
        now
      );
    return this.getSession(id)!;
  }

  updateSession(id: string, patch: UpdateChatSession): ChatSession | null {
    const current = this.getSession(id);
    if (!current) return null;
    const effort = patch.effort === null ? null : (patch.effort ?? current.effort ?? null);
    this.db
      .prepare(
        `UPDATE chat_sessions SET title = ?, profile_id = ?, model = ?, effort = ?,
           skill_ids_json = ?, attached_job_ids_json = ?, updated_at = ? WHERE id = ?`
      )
      .run(
        patch.title ?? current.title,
        patch.profileId ?? current.profileId,
        patch.model ?? current.model,
        effort,
        JSON.stringify(patch.skillIds ?? current.skillIds),
        JSON.stringify(patch.attachedJobIds ?? current.attachedJobIds),
        new Date().toISOString(),
        id
      );
    return this.getSession(id);
  }

  deleteSession(id: string): boolean {
    const res = this.db.prepare("DELETE FROM chat_sessions WHERE id = ?").run(id);
    return Number(res.changes) > 0;
  }

  listMessages(sessionId: string): ChatMessage[] {
    const rows = this.db
      .prepare(
        "SELECT * FROM chat_messages WHERE session_id = ? ORDER BY created_at ASC, rowid ASC"
      )
      .all(sessionId) as unknown as MessageRow[];
    return rows.map(mapMessage);
  }

  addMessage(input: Omit<ChatMessage, "id" | "createdAt">): ChatMessage {
    const id = `msg-${randomUUID().slice(0, 12)}`;
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO chat_messages (id, session_id, role, kind, content, prompt_tokens,
           completion_tokens, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        input.sessionId,
        input.role,
        input.kind,
        input.content,
        input.promptTokens ?? null,
        input.completionTokens ?? null,
        now
      );
    this.db
      .prepare("UPDATE chat_sessions SET updated_at = ? WHERE id = ?")
      .run(now, input.sessionId);
    return mapMessage(
      this.db.prepare("SELECT * FROM chat_messages WHERE id = ?").get(id) as unknown as MessageRow
    );
  }

  deleteMessage(id: string): void {
    this.db.prepare("DELETE FROM chat_messages WHERE id = ?").run(id);
  }

  listSkills(): Skill[] {
    const rows = this.db
      .prepare("SELECT * FROM skills ORDER BY builtin DESC, name COLLATE NOCASE ASC")
      .all() as unknown as SkillRow[];
    return rows.map(mapSkill);
  }

  getSkill(id: string): Skill | null {
    const row = this.db.prepare("SELECT * FROM skills WHERE id = ?").get(id) as
      SkillRow | undefined;
    return row ? mapSkill(row) : null;
  }

  createSkill(input: Required<SkillInput>): Skill {
    const id = `skill-${randomUUID().slice(0, 12)}`;
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO skills (id, name, description, instructions, builtin, created_at, updated_at)
         VALUES (?, ?, ?, ?, 0, ?, ?)`
      )
      .run(id, input.name, input.description, input.instructions, now, now);
    return this.getSkill(id)!;
  }

  updateSkill(id: string, input: Required<SkillInput>): Skill | null {
    this.db
      .prepare(
        `UPDATE skills SET name = ?, description = ?, instructions = ?, updated_at = ?
         WHERE id = ? AND builtin = 0`
      )
      .run(input.name, input.description, input.instructions, new Date().toISOString(), id);
    return this.getSkill(id);
  }

  deleteSkill(id: string): boolean {
    const res = this.db.prepare("DELETE FROM skills WHERE id = ? AND builtin = 0").run(id);
    return Number(res.changes) > 0;
  }
}
