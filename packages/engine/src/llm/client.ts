import { z, type ZodType } from "zod";
import { cliChatCompletion } from "./cliAgents.js";
import {
  effortLevelsForModel,
  type PresetId,
  type ProviderModel,
  type ProviderProfile,
  type ReasoningEffort
} from "@notulagentic/shared";

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface ChatCompletionOptions {
  profile: ProviderProfile;
  apiKey?: string;
  messages: ChatMessage[];
  temperature?: number;
  maxTokens?: number;
  jsonMode?: boolean;
}

export interface ChatCompletionResult {
  content: string;
  usage?: { promptTokens: number; completionTokens: number };
  latencyMs: number;
}

export function extractFirstJsonObject(raw: string): string {
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced?.[1] ?? raw;
  const start = candidate.indexOf("{");
  if (start === -1) {
    throw new Error("Respons LLM tidak mengandung objek JSON.");
  }

  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < candidate.length; i++) {
    const ch = candidate[i];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (ch === "\\" && inString) {
      escaped = true;
      continue;
    }
    if (ch === '"') {
      inString = !inString;
      continue;
    }
    if (!inString) {
      if (ch === "{") depth++;
      else if (ch === "}") {
        depth--;
        if (depth === 0) {
          return candidate.slice(start, i + 1);
        }
      }
    }
  }
  throw new Error("Objek JSON dari LLM tidak lengkap.");
}

function buildHeaders(apiKey?: string, preset?: PresetId): Record<string, string> {
  const headers: Record<string, string> = {
    "content-type": "application/json"
  };
  if (apiKey) {
    headers.authorization = `Bearer ${apiKey}`;
    if (preset === "anthropic") {
      headers["x-api-key"] = apiKey;
      headers["anthropic-version"] = "2023-06-01";
    }
  }
  return headers;
}

export function withModelChoice(
  profile: ProviderProfile,
  model?: string,
  effort?: ProviderProfile["defaultEffort"] | null
): ProviderProfile {
  return {
    ...profile,
    defaultModel: model || profile.defaultModel,
    defaultEffort: effort === null ? undefined : (effort ?? profile.defaultEffort)
  };
}

const TRAILING_SSE_DONE = /\s*data: \[DONE\]\s*$/;

const REASONING_TOKEN_BUDGET: Record<ReasoningEffort, number> = {
  none: 0,
  minimal: 1024,
  low: 4096,
  medium: 8192,
  high: 16384,
  xhigh: 32768,
  max: 65536
};

export async function callChatCompletion(
  opts: ChatCompletionOptions
): Promise<ChatCompletionResult> {
  if (opts.profile.connection === "cli" && opts.profile.cliAgent) {
    const start = Date.now();
    const res = await cliChatCompletion(
      opts.profile.cliAgent,
      opts.profile.defaultModel,
      opts.messages,
      opts.profile.defaultEffort
    );
    return { content: res.content, usage: res.usage, latencyMs: Date.now() - start };
  }
  const baseUrl = opts.profile.baseUrl.replace(/\/$/, "");
  const body: Record<string, unknown> = {
    model: opts.profile.defaultModel,
    messages: opts.messages
  };
  const requested = opts.profile.defaultEffort;
  const effort =
    requested && effortLevelsForModel(opts.profile.defaultModel).includes(requested)
      ? requested
      : undefined;
  if (effort) {
    body.reasoning_effort = effort;
  } else {
    body.temperature = opts.temperature ?? 0.2;
  }
  if (opts.maxTokens) {
    body.max_tokens = opts.maxTokens + (effort ? REASONING_TOKEN_BUDGET[effort] : 0);
  }
  if (opts.jsonMode && opts.profile.supportsJsonMode) {
    body.response_format = { type: "json_object" };
  }

  const start = Date.now();
  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: buildHeaders(opts.apiKey, opts.profile.preset),
    body: JSON.stringify(body)
  });

  const text = await res.text();
  if (!res.ok) {
    if (res.status === 401 || res.status === 403) {
      throw new Error("API key ditolak oleh provider. Periksa kembali API key di Pengaturan.");
    }
    if (res.status === 429) {
      throw new Error(
        "Kuota provider habis atau terkena batas kecepatan. Coba lagi nanti, ganti model, atau lanjutkan tanpa LLM."
      );
    }
    throw new Error(`Provider mengembalikan error HTTP ${res.status}: ${text.slice(0, 260)}`);
  }

  const parsed = JSON.parse(text.replace(TRAILING_SSE_DONE, "")) as {
    choices?: Array<{ message?: { content?: string }; finish_reason?: string }>;
    usage?: { prompt_tokens?: number; completion_tokens?: number };
  };
  const choice = parsed.choices?.[0];
  const content = choice?.message?.content ?? "";
  if (!content && choice?.finish_reason === "length") {
    throw new Error(
      "Model kehabisan token sebelum selesai menjawab (terpakai untuk reasoning). Turunkan reasoning effort atau pilih model lain."
    );
  }
  if (!content) {
    throw new Error("Provider mengembalikan respons kosong.");
  }

  return {
    content,
    usage: parsed.usage
      ? {
          promptTokens: parsed.usage.prompt_tokens ?? 0,
          completionTokens: parsed.usage.completion_tokens ?? 0
        }
      : undefined,
    latencyMs: Date.now() - start
  };
}

export async function callStructuredJson<T>(
  opts: Omit<ChatCompletionOptions, "jsonMode">,
  schema: ZodType<T>
): Promise<{ data: T; latencyMs: number }> {
  let messages = [...opts.messages];
  let totalLatency = 0;

  for (let attempt = 0; attempt < 2; attempt++) {
    const res = await callChatCompletion({ ...opts, messages, jsonMode: true });
    totalLatency += res.latencyMs;

    try {
      const jsonStr = extractFirstJsonObject(res.content);
      const parsed = schema.parse(JSON.parse(jsonStr));
      return { data: parsed, latencyMs: totalLatency };
    } catch (err) {
      const reason =
        err instanceof z.ZodError
          ? err.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")
          : err instanceof Error
            ? err.message
            : String(err);

      if (attempt === 1) {
        throw new Error(`Keluaran LLM gagal validasi skema JSON setelah 1× perbaikan: ${reason}`);
      }

      messages = [
        ...messages,
        { role: "assistant", content: res.content },
        {
          role: "user",
          content: `Respons sebelumnya tidak sesuai skema JSON yang diminta (${reason}). Balas HANYA satu objek JSON valid tanpa teks tambahan.`
        }
      ];
    }
  }

  throw new Error("Unreachable");
}

const CONTEXT_FIELDS = [
  "context_length",
  "context_window",
  "max_context_length",
  "max_model_len",
  "max_input_tokens"
];

function readContextWindow(entry: Record<string, unknown>): number | undefined {
  for (const field of CONTEXT_FIELDS) {
    const value = entry[field];
    if (typeof value === "number" && Number.isInteger(value) && value > 0) return value;
  }
  const top = entry.top_provider as Record<string, unknown> | undefined;
  return top ? readContextWindow(top) : undefined;
}

export async function listProviderModels(
  baseUrl: string,
  apiKey?: string,
  preset?: PresetId
): Promise<ProviderModel[]> {
  const url = `${baseUrl.replace(/\/$/, "")}/models`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15_000);
  let res: Response;
  try {
    res = await fetch(url, { headers: buildHeaders(apiKey, preset), signal: ctrl.signal });
  } catch (err) {
    throw new Error(
      ctrl.signal.aborted
        ? "Provider tidak merespons dalam 15 detik."
        : `Provider tidak bisa dihubungi: ${err instanceof Error ? err.message : String(err)}`
    );
  } finally {
    clearTimeout(timer);
  }
  if (res.status === 401 || res.status === 403) {
    throw new Error("API key ditolak oleh provider. Periksa kembali API key.");
  }
  if (!res.ok) {
    throw new Error(`Gagal mengambil daftar model (HTTP ${res.status})`);
  }
  const json = (await res.json()) as { data?: unknown; models?: unknown };
  const raw = Array.isArray(json.data) ? json.data : Array.isArray(json.models) ? json.models : [];
  const seen = new Set<string>();
  const models: ProviderModel[] = [];
  for (const item of raw as Array<Record<string, unknown>>) {
    const rawId =
      typeof item.id === "string" ? item.id : typeof item.name === "string" ? item.name : "";
    const id = rawId.replace(/^models\//, "");
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const contextWindow = readContextWindow(item);
    models.push(contextWindow ? { id, contextWindow } : { id });
  }
  return models.sort((a, b) => a.id.localeCompare(b.id));
}

export async function detectLocalProviders(): Promise<{
  ollama: { available: boolean; models: string[] };
  lmstudio: { available: boolean; models: string[] };
}> {
  const probe = async (url: string, extract: (json: unknown) => string[]) => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 1500);
    try {
      const res = await fetch(url, { signal: ctrl.signal });
      if (!res.ok) return { available: false, models: [] };
      return { available: true, models: extract(await res.json()) };
    } catch {
      return { available: false, models: [] };
    } finally {
      clearTimeout(timer);
    }
  };

  const [ollama, lmstudio] = await Promise.all([
    probe("http://127.0.0.1:11434/api/tags", (j) => {
      const data = j as { models?: Array<{ name?: string }> };
      return (data.models ?? []).map((m) => m.name ?? "").filter(Boolean);
    }),
    probe("http://127.0.0.1:1234/v1/models", (j) => {
      const data = j as { data?: Array<{ id?: string }> };
      return (data.data ?? []).map((m) => m.id ?? "").filter(Boolean);
    })
  ]);

  return { ollama, lmstudio };
}
