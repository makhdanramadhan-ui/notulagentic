import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type {
  CliAgent,
  CliAgentStatus,
  ProviderModel,
  ReasoningEffort
} from "@notulagentic/shared";
import { effortLevelsForModel } from "@notulagentic/shared";

export interface CliMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface CliCompletion {
  content: string;
  usage?: { promptTokens: number; completionTokens: number };
}

interface RunResult {
  code: number | null;
  stdout: string;
  stderr: string;
}

const BINARIES: Record<CliAgent, string> = {
  codex: "codex",
  claude: "claude",
  antigravity: "agy"
};

const CLAUDE_MODELS = ["fable", "opus", "sonnet", "haiku"];
const COMPLETION_TIMEOUT_MS = 10 * 60_000;
const PROBE_TIMEOUT_MS = 30_000;
const SAFE_ARG = /^[\w.:/@-]+$/;

const NOT_INSTALLED: Record<CliAgent, string> = {
  codex: "Codex CLI belum terpasang. Pasang dulu, lalu login dengan akun ChatGPT.",
  claude: "Claude Code belum terpasang. Pasang dulu, lalu login dengan akun Claude.",
  antigravity: "Antigravity CLI belum terpasang. Pasang dulu, lalu login dengan akun Google."
};

const NOT_LOGGED_IN: Record<CliAgent, string> = {
  codex: "Belum login ke ChatGPT lewat Codex CLI. Tekan Login di Konek Provider.",
  claude: "Belum login ke akun Claude lewat Claude Code. Tekan Login di Konek Provider.",
  antigravity: "Belum login ke Google lewat Antigravity CLI. Tekan Login di Konek Provider."
};

const AUTH_ERROR = /auth|login|sign.?in|credential|token|unauthori[sz]ed|401/i;

function workDir(): string {
  const dir = path.join(tmpdir(), "notulagentic-cli");
  mkdirSync(dir, { recursive: true });
  return dir;
}

function safeArg(value: string, label: string): string {
  if (!SAFE_ARG.test(value)) throw new Error(`${label} tidak valid: ${value}`);
  return value;
}

function run(
  agent: CliAgent,
  args: string[],
  options: { input?: string; timeoutMs: number }
): Promise<RunResult> {
  return new Promise((resolve, reject) => {
    const windows = process.platform === "win32";
    const proc = spawn(
      windows ? (process.env.ComSpec ?? "cmd.exe") : BINARIES[agent],
      windows ? ["/d", "/s", "/c", BINARIES[agent], ...args] : args,
      {
        cwd: workDir(),
        windowsHide: true,
        windowsVerbatimArguments: windows,
        stdio: ["pipe", "pipe", "pipe"]
      }
    );
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => {
      proc.kill();
      reject(new Error("CLI tidak merespons dalam batas waktu."));
    }, options.timeoutMs);
    proc.stdout.on("data", (chunk: Buffer) => (stdout += chunk.toString("utf8")));
    proc.stderr.on("data", (chunk: Buffer) => (stderr += chunk.toString("utf8")));
    proc.on("error", (err) => {
      clearTimeout(timer);
      reject(err);
    });
    proc.on("close", (code) => {
      clearTimeout(timer);
      resolve({ code, stdout, stderr });
    });
    proc.stdin.end(options.input ?? "");
  });
}

function isMissingBinary(result: RunResult): boolean {
  return (
    result.code === 127 ||
    /not recognized as an internal or external command|command not found|ENOENT/i.test(
      result.stderr
    )
  );
}

function parseJsonLines(text: string): Array<Record<string, unknown>> {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.startsWith("{"))
    .flatMap((line) => {
      try {
        return [JSON.parse(line) as Record<string, unknown>];
      } catch {
        return [];
      }
    });
}

function friendlyError(agent: CliAgent, message: string): Error {
  return new Error(AUTH_ERROR.test(message) ? NOT_LOGGED_IN[agent] : message.slice(0, 400));
}

export function renderTranscript(messages: CliMessage[]): string {
  const system = messages
    .filter((m) => m.role === "system")
    .map((m) => m.content)
    .join("\n\n");
  const turns = messages.filter((m) => m.role !== "system");
  const conversation =
    turns.length === 1
      ? turns[0]!.content
      : [
          "<conversation>",
          ...turns.map((m) => `${m.role === "user" ? "User" : "Assistant"}: ${m.content}`),
          "</conversation>",
          "Reply as the assistant to the last user message."
        ].join("\n\n");
  const rules =
    "Answer directly in text. Do not use tools, do not read or write files, and do not run commands.";
  return [
    system ? `<instructions>\n${system}\n${rules}\n</instructions>` : rules,
    conversation
  ].join("\n\n");
}

function supportedEffort(model: string, effort?: ReasoningEffort): ReasoningEffort | undefined {
  return effort && effortLevelsForModel(model).includes(effort) ? effort : undefined;
}

async function runClaude(model: string, prompt: string, effort?: ReasoningEffort) {
  const noTools = process.platform === "win32" ? '""' : "";
  const args = ["-p", "--output-format", "json", "--no-session-persistence", "--tools", noTools];
  if (model) args.push("--model", safeArg(model, "Model"));
  const level = supportedEffort(model, effort);
  if (level) args.push("--effort", level);
  const result = await run("claude", args, { input: prompt, timeoutMs: COMPLETION_TIMEOUT_MS });
  if (isMissingBinary(result)) throw new Error(NOT_INSTALLED.claude);
  const payload = parseJsonLines(result.stdout).find((e) => e.type === "result") as
    | {
        is_error?: boolean;
        result?: string;
        usage?: { input_tokens?: number; output_tokens?: number };
      }
    | undefined;
  if (!payload)
    throw friendlyError("claude", result.stderr || result.stdout || "Claude Code gagal.");
  if (payload.is_error) throw friendlyError("claude", payload.result ?? "Claude Code gagal.");
  return {
    content: payload.result ?? "",
    usage: {
      promptTokens: payload.usage?.input_tokens ?? 0,
      completionTokens: payload.usage?.output_tokens ?? 0
    }
  };
}

async function runCodex(model: string, prompt: string, effort?: ReasoningEffort) {
  const args = ["exec", "--json", "--ephemeral", "--skip-git-repo-check", "--sandbox", "read-only"];
  if (model) args.push("--model", safeArg(model, "Model"));
  const level = supportedEffort(model, effort);
  if (level) args.push("-c", `model_reasoning_effort=${level === "max" ? "xhigh" : level}`);
  args.push("-");
  const result = await run("codex", args, { input: prompt, timeoutMs: COMPLETION_TIMEOUT_MS });
  if (isMissingBinary(result)) throw new Error(NOT_INSTALLED.codex);
  const events = parseJsonLines(result.stdout);
  const messages = events
    .filter((e) => e.type === "item.completed")
    .map((e) => e.item as { type?: string; text?: string } | undefined)
    .filter((item) => item?.type === "agent_message" && item.text);
  const failure = events.find((e) => e.type === "turn.failed" || e.type === "error") as
    { message?: string; error?: { message?: string } } | undefined;
  if (messages.length === 0) {
    throw friendlyError(
      "codex",
      failure?.error?.message ?? failure?.message ?? (result.stderr.trim() || "Codex gagal.")
    );
  }
  const usage = events.find((e) => e.type === "turn.completed")?.usage as
    { input_tokens?: number; output_tokens?: number } | undefined;
  return {
    content: messages.at(-1)!.text!,
    usage: { promptTokens: usage?.input_tokens ?? 0, completionTokens: usage?.output_tokens ?? 0 }
  };
}

async function runAntigravity(model: string, prompt: string, effort?: ReasoningEffort) {
  const args = [
    "--input-format",
    "stream-json",
    "--output-format",
    "stream-json",
    "--disable-slash-commands"
  ];
  if (model) args.push("--model", safeArg(model, "Model"));
  const level = supportedEffort(model, effort);
  if (level) args.push("--effort", level);
  const input = `${JSON.stringify({ event: "user", message: { content: prompt } })}\n`;
  const result = await run("antigravity", args, { input, timeoutMs: COMPLETION_TIMEOUT_MS });
  if (isMissingBinary(result)) throw new Error(NOT_INSTALLED.antigravity);
  const payload = parseJsonLines(result.stdout).find((e) => e.event === "result")?.result as
    | {
        status?: string;
        response?: string;
        error?: string;
        usage?: { input_tokens?: number; output_tokens?: number };
      }
    | undefined;
  if (!payload) {
    throw friendlyError("antigravity", result.stderr.trim() || "Antigravity CLI gagal.");
  }
  if (payload.status !== "SUCCESS") {
    throw friendlyError("antigravity", payload.error ?? `Antigravity: ${payload.status}`);
  }
  return {
    content: payload.response ?? "",
    usage: {
      promptTokens: payload.usage?.input_tokens ?? 0,
      completionTokens: payload.usage?.output_tokens ?? 0
    }
  };
}

export async function cliChatCompletion(
  agent: CliAgent,
  model: string,
  messages: CliMessage[],
  effort?: ReasoningEffort
): Promise<CliCompletion> {
  const prompt = renderTranscript(messages);
  const runner = agent === "claude" ? runClaude : agent === "codex" ? runCodex : runAntigravity;
  const res = await runner(model.trim(), prompt, effort);
  if (!res.content.trim()) throw new Error("Provider mengembalikan respons kosong.");
  return res;
}

async function readVersion(agent: CliAgent): Promise<string | null> {
  try {
    const result = await run(agent, ["--version"], { timeoutMs: PROBE_TIMEOUT_MS });
    if (result.code !== 0 || isMissingBinary(result)) return null;
    return (result.stdout || result.stderr).trim().split(/\r?\n/)[0] ?? "";
  } catch {
    return null;
  }
}

async function readLogin(agent: CliAgent): Promise<{ loggedIn: boolean; detail?: string }> {
  if (agent === "claude") {
    const result = await run("claude", ["auth", "status"], { timeoutMs: PROBE_TIMEOUT_MS });
    const status = parseJsonLines(result.stdout.replace(/\s*\n\s*/g, " "))[0] as
      { loggedIn?: boolean; authMethod?: string; email?: string } | undefined;
    return {
      loggedIn: Boolean(status?.loggedIn),
      detail: status?.email ?? status?.authMethod
    };
  }
  if (agent === "codex") {
    const result = await run("codex", ["login", "status"], { timeoutMs: PROBE_TIMEOUT_MS });
    const text = `${result.stdout}\n${result.stderr}`.trim();
    return {
      loggedIn: result.code === 0 && /logged in/i.test(text),
      detail: text.split(/\r?\n/)[0]
    };
  }
  const models = await listCliModels("antigravity").catch(() => []);
  return { loggedIn: models.length > 0 };
}

export async function cliAgentStatus(agent: CliAgent): Promise<CliAgentStatus> {
  const version = await readVersion(agent);
  if (version === null) return { agent, installed: false, loggedIn: false };
  const login = await readLogin(agent);
  return { agent, installed: true, version, ...login };
}

export async function listCliModels(agent: CliAgent): Promise<ProviderModel[]> {
  if (agent === "claude") return CLAUDE_MODELS.map((id) => ({ id }));
  if (agent === "codex") {
    const result = await run("codex", ["debug", "models"], { timeoutMs: PROBE_TIMEOUT_MS });
    if (isMissingBinary(result)) throw new Error(NOT_INSTALLED.codex);
    const catalog = JSON.parse(result.stdout) as {
      models?: Array<{ slug?: string; context_window?: number; visibility?: string }>;
    };
    return (catalog.models ?? [])
      .filter((m) => m.slug && m.visibility !== "hide")
      .map((m) => ({
        id: m.slug!,
        ...(m.context_window ? { contextWindow: m.context_window } : {})
      }));
  }
  const result = await run("antigravity", ["models"], { timeoutMs: PROBE_TIMEOUT_MS });
  if (isMissingBinary(result)) throw new Error(NOT_INSTALLED.antigravity);
  if (result.code !== 0) throw friendlyError("antigravity", result.stderr || result.stdout);
  return result.stdout
    .split(/\r?\n/)
    .map((line) => line.split("\t")[0]?.trim() ?? "")
    .filter((id) => id && SAFE_ARG.test(id))
    .map((id) => ({ id }));
}
