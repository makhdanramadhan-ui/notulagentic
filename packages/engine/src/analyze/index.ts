import type { Result, ResultMode } from "@notulagentic/shared";
import type { ParsedInput } from "../parsers/types.js";
import { analyzeChat } from "./chatStats.js";
import { analyzeData } from "./dataStats.js";
import { extractEntities } from "./entities.js";
import { extractDeterministicCandidates } from "./tasks.js";
import { runTextRank } from "./textrank.js";

export * from "./textrank.js";
export * from "./entities.js";
export * from "./tasks.js";
export * from "./dataStats.js";
export * from "./chatStats.js";

export function buildDeterministicResult(params: {
  jobId: string;
  parsed: ParsedInput;
  mode: ResultMode;
  durationMs: number;
}): Result {
  const { jobId, parsed, mode, durationMs } = params;
  const createdAt = new Date().toISOString();

  if (parsed.kind === "document") {
    const tr = runTextRank(parsed.units);
    const entities = extractEntities(parsed.units);
    const { tasks, decisions } = extractDeterministicCandidates(parsed.units);
    return {
      jobId,
      inputType: "document",
      mode,
      createdAt,
      durationMs,
      language: tr.language,
      outline: parsed.outline,
      extractive: tr.extractive,
      keywords: tr.keywords,
      entities,
      tasks,
      decisions,
      warnings: [...parsed.warnings]
    };
  }

  if (parsed.kind === "data") {
    const data = analyzeData(parsed);
    return {
      jobId,
      inputType: "data",
      mode,
      createdAt,
      durationMs,
      data,
      warnings: [...parsed.warnings]
    };
  }

  if (parsed.kind === "meeting") {
    const units = parsed.segments.map((seg, idx) => ({
      id: `t-${idx + 1}`,
      text: seg.text,
      ref: {
        kind: "time" as const,
        startSec: seg.startSec,
        endSec: seg.endSec,
        quote: seg.text.slice(0, 220)
      }
    }));
    const tr = runTextRank(units);
    const entities = extractEntities(units);
    const { tasks, decisions } = extractDeterministicCandidates(units);
    return {
      jobId,
      inputType: "meeting",
      mode,
      createdAt,
      durationMs,
      language: tr.language,
      extractive: tr.extractive,
      keywords: tr.keywords,
      entities,
      tasks,
      decisions,
      transcript: parsed.segments,
      warnings: [...parsed.warnings]
    };
  }

  const chat = analyzeChat(parsed);
  return {
    jobId,
    inputType: "chat",
    mode,
    createdAt,
    durationMs,
    chatStats: chat.chatStats,
    tasks: chat.tasks,
    decisions: chat.decisions,
    warnings: [...parsed.warnings]
  };
}
