import {
  BLOCK_CATALOG,
  BuilderResponseSchema,
  type AllowedFolder,
  type BuilderResponse,
  type ConnectionRecord,
  type ProviderProfile,
  type RoutinePlan,
  type ValidationIssue,
  type VerifiedRecipient
} from "@notulagentic/shared";
import { callChatCompletion } from "../llm/client.js";
import { validateRoutinePlan } from "./validate.js";

export const WHATSAPP_UNSUPPORTED_MESSAGE =
  "WhatsApp tidak menyediakan cara resmi untuk membaca grup secara otomatis, dan cara tidak resmi bisa membuat nomormu diblokir. Dua pilihan yang aman: (1) ekspor chat grup ke folder ini, nanti routine merangkumnya otomatis, atau (2) pakai grup Telegram dengan bot NotulAgentic.";

export interface BuilderContext {
  connections: ConnectionRecord[];
  verifiedRecipients: VerifiedRecipient[];
  allowedFolders: AllowedFolder[];
  providers: ProviderProfile[];
  globalLlmEnabled: boolean;
  timezone: string;
  existingPlan?: RoutinePlan | null;
}

export interface PlanDiffSummary {
  added: string[];
  changed: string[];
  removed: string[];
}

export function diffRoutinePlans(
  oldPlan: RoutinePlan | null | undefined,
  newPlan: RoutinePlan
): PlanDiffSummary {
  if (!oldPlan) {
    return {
      added: [newPlan.trigger.id, ...newPlan.steps.map((s) => s.id)],
      changed: [],
      removed: []
    };
  }
  const oldMap = new Map([oldPlan.trigger, ...oldPlan.steps].map((b) => [b.id, b]));
  const newMap = new Map([newPlan.trigger, ...newPlan.steps].map((b) => [b.id, b]));
  const added: string[] = [];
  const changed: string[] = [];
  const removed: string[] = [];

  for (const [id, b] of newMap) {
    const prev = oldMap.get(id);
    if (!prev) {
      added.push(id);
    } else if (prev.block !== b.block || JSON.stringify(prev.params) !== JSON.stringify(b.params)) {
      changed.push(id);
    }
  }
  for (const id of oldMap.keys()) {
    if (!newMap.has(id)) removed.push(id);
  }
  return { added, changed, removed };
}

function buildCatalogSummary(): string {
  return BLOCK_CATALOG.map(
    (b) =>
      `- ${b.id} (${b.kind}, in=${b.input ?? "none"}, out=${b.output ?? "none"}, llm=${b.requiresLlm}): ${b.description}`
  ).join("\n");
}

function buildSystemPrompt(ctx: BuilderContext): string {
  const conns = ctx.connections.map((c) => ({
    id: c.id,
    kind: c.kind,
    label: c.label,
    status: c.status
  }));
  const recs = ctx.verifiedRecipients.map((r) => ({
    connectionId: r.connectionId,
    kind: r.kind,
    address: r.address,
    displayName: r.displayName
  }));
  const folders = ctx.allowedFolders.map((f) => ({ id: f.id, path: f.path }));
  const llmProfiles = ctx.providers.map((p) => ({
    id: p.id,
    label: p.label,
    model: p.defaultModel
  }));

  return [
    "Anda adalah penyusun Automation Routine untuk NotulAgentic.",
    "Keluaran WAJIB berupa satu objek JSON valid sesuai skema BuilderResponse:",
    '- {"type":"plan","plan":{...RoutinePlan...},"explanation":"maks 3 kalimat"}',
    '- {"type":"question","question":"...","options":["opsi 1","opsi 2"]}',
    '- {"type":"unsupported","reason":"...","alternative":"..."}',
    "Aturan ketat:",
    "1. Hanya gunakan ID balok yang ada di katalog dan connectionId/penerima/folder yang ada di konteks. Jangan mengarang ID.",
    "2. Selalu sertakan balok output.history di langkah akhir.",
    "3. Jika informasi kurang (koneksi mana bila > 1, penerima tujuan, rentang waktu, atau zona waktu ambigu), kembalikan type='question', jangan menebak.",
    "4. Jika diminta aksi destruktif (hapus/pindah email atau file, HTTP bebas, jalankan shell/kode, baca WhatsApp otomatis), kembalikan type='unsupported' beserta alternatif aman.",
    "",
    "Katalog balok:",
    buildCatalogSummary(),
    "",
    `Konteks pengguna (tanggal=${new Date().toISOString().slice(0, 10)}, timezone=${ctx.timezone}):`,
    JSON.stringify({ connections: conns, verifiedRecipients: recs, allowedFolders: folders, llmProfiles }),
    ctx.existingPlan ? `\nRencana yang sedang diubah:\n${JSON.stringify(ctx.existingPlan)}` : ""
  ].join("\n");
}

function extractJson(text: string): unknown {
  const trimmed = text.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  return JSON.parse(fenced ? fenced[1]!.trim() : trimmed);
}

export async function runRoutineBuilder(opts: {
  message: string;
  profile: ProviderProfile;
  apiKey?: string;
  ctx: BuilderContext;
  history?: Array<{ role: "user" | "assistant"; content: string }>;
}): Promise<{
  response: BuilderResponse;
  attempts: number;
  validationIssues?: ValidationIssue[];
  diff?: PlanDiffSummary;
  lastDraftPlan?: unknown;
}> {
  if (/whatsapp/i.test(opts.message) && /(otomatis|grup|group|baca|pantau|ambil)/i.test(opts.message) && !/ekspor|export|folder/i.test(opts.message)) {
    return {
      response: {
        type: "unsupported",
        reason: WHATSAPP_UNSUPPORTED_MESSAGE,
        alternative: "Gunakan balok source.whatsapp_export dari folder lokal atau pakai grup Telegram."
      },
      attempts: 1
    };
  }

  const systemPrompt = buildSystemPrompt(opts.ctx);
  const messages: Array<{ role: "system" | "user" | "assistant"; content: string }> = [
    { role: "system", content: systemPrompt },
    ...(opts.history ?? []).slice(-6),
    { role: "user", content: opts.message }
  ];

  let lastIssues: ValidationIssue[] = [];
  let lastDraftPlan: unknown;

  for (let attempt = 1; attempt <= 3; attempt++) {
    const completion = await callChatCompletion({
      profile: opts.profile,
      apiKey: opts.apiKey,
      messages,
      temperature: 0,
      jsonMode: opts.profile.supportsJsonMode
    });

    let parsedJson: unknown;
    try {
      parsedJson = extractJson(completion.content);
    } catch (err) {
      lastIssues = [
        {
          path: "root",
          code: "invalid_json",
          message: err instanceof Error ? err.message : "Respons bukan JSON valid."
        }
      ];
      messages.push({ role: "assistant", content: completion.content });
      messages.push({
        role: "user",
        content: `Respons bukan JSON valid (${lastIssues[0]!.message}). Kembalikan hanya satu objek JSON BuilderResponse yang valid.`
      });
      continue;
    }

    const parsedResp = BuilderResponseSchema.safeParse(parsedJson);
    if (!parsedResp.success) {
      lastIssues = parsedResp.error.issues.map((e) => ({
        path: e.path.join(".") || "response",
        code: "invalid_builder_response",
        message: e.message
      }));
      messages.push({ role: "assistant", content: completion.content });
      messages.push({
        role: "user",
        content: `JSON belum sesuai skema BuilderResponse. Perbaiki error berikut:\n${JSON.stringify(lastIssues)}`
      });
      continue;
    }

    if (parsedResp.data.type !== "plan") {
      return { response: parsedResp.data, attempts: attempt };
    }

    lastDraftPlan = parsedResp.data.plan;
    const validation = validateRoutinePlan(parsedResp.data.plan, opts.ctx);
    if (validation.valid && validation.plan) {
      return {
        response: {
          type: "plan",
          plan: validation.plan,
          explanation: parsedResp.data.explanation
        },
        attempts: attempt,
        diff: diffRoutinePlans(opts.ctx.existingPlan, validation.plan)
      };
    }

    lastIssues = validation.issues;
    messages.push({ role: "assistant", content: completion.content });
    messages.push({
      role: "user",
      content: `Rencana gagal validasi Engine. Perbaiki SEMUA error berikut dan kembalikan JSON BuilderResponse:\n${JSON.stringify(lastIssues)}`
    });
  }

  return {
    response: {
      type: "unsupported",
      reason: `Model penyusun gagal menghasilkan rencana valid setelah 3 percobaan (${lastIssues.map((i) => i.message).join("; ")}).`,
      alternative: "Gunakan tab Penyusun Manual untuk melengkapi parameter secara langsung."
    },
    attempts: 3,
    validationIssues: lastIssues,
    lastDraftPlan
  };
}
