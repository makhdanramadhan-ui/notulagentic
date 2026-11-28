import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const engineDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const repoPromptsDir =
  process.env.NA_PROMPTS_DIR ?? path.resolve(engineDir, "..", "..", "resources", "prompts");

export interface LoadedPrompt {
  task: string;
  version: string;
  outputSchema: string;
  body: string;
}

export function loadPrompt(task: string, lang: "id" | "en" = "id"): LoadedPrompt {
  const candidates = [
    path.join(repoPromptsDir, `${task}.${lang}.md`),
    path.join(repoPromptsDir, `${task}.id.md`)
  ];
  const filePath = candidates.find((p) => existsSync(p));
  if (!filePath) {
    return {
      task,
      version: "1",
      outputSchema: "LlmSummaryOutput",
      body: "Respond ONLY with valid JSON containing summary, decisions, tasks, openQuestions, and risks arrays with refIds."
    };
  }

  const raw = readFileSync(filePath, "utf8");
  const fmMatch = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
  if (!fmMatch) {
    return { task, version: "1", outputSchema: "LlmSummaryOutput", body: raw.trim() };
  }

  const meta: Record<string, string> = {};
  for (const line of (fmMatch[1] ?? "").split(/\r?\n/)) {
    const idx = line.indexOf(":");
    if (idx > 0) {
      meta[line.slice(0, idx).trim()] = line.slice(idx + 1).trim();
    }
  }

  return {
    task: meta.task ?? task,
    version: meta.version ?? "1",
    outputSchema: meta.outputSchema ?? "LlmSummaryOutput",
    body: (fmMatch[2] ?? "").trim()
  };
}
