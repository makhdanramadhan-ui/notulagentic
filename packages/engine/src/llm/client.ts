import { z, type ZodType } from "zod";
import type { ProviderProfile } from "@notulagentic/shared";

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

function buildHeaders(apiKey?: string): Record<string, string> {
  const headers: Record<string, string> = {
    "content-type": "application/json"
  };
  if (apiKey) {
    headers.authorization = `Bearer ${apiKey}`;
  }
  return headers;
}

export async function callChatCompletion(
  opts: ChatCompletionOptions
): Promise<ChatCompletionResult> {
  const baseUrl = opts.profile.baseUrl.replace(/\/$/, "");
  const body: Record<string, unknown> = {
    model: opts.profile.defaultModel,
    messages: opts.messages,
    temperature: opts.temperature ?? 0.2
  };
  if (opts.maxTokens) body.max_tokens = opts.maxTokens;
  if (opts.jsonMode && opts.profile.supportsJsonMode) {
    body.response_format = { type: "json_object" };
  }

  const start = Date.now();
  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: buildHeaders(opts.apiKey),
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

  const parsed = JSON.parse(text) as {
    choices?: Array<{ message?: { content?: string } }>;
    usage?: { prompt_tokens?: number; completion_tokens?: number };
  };
  const content = parsed.choices?.[0]?.message?.content ?? "";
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

export async function listProviderModels(
  baseUrl: string,
  apiKey?: string
): Promise<string[]> {
  const url = `${baseUrl.replace(/\/$/, "")}/models`;
  const res = await fetch(url, { headers: buildHeaders(apiKey) });
  if (!res.ok) {
    throw new Error(`Gagal mengambil daftar model (HTTP ${res.status})`);
  }
  const json = (await res.json()) as { data?: Array<{ id?: string }> };
  return (json.data ?? [])
    .map((m) => m.id)
    .filter((id): id is string => typeof id === "string" && id.length > 0)
    .sort();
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
