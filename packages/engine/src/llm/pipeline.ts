import { z } from "zod";
import type { ProviderProfile, Result, SourceRef } from "@notulagentic/shared";
import type { ParsedInput, ParsedUnit } from "../parsers/types.js";
import { chunkUnits } from "./chunking.js";
import { callStructuredJson } from "./client.js";
import { loadPrompt } from "./prompts.js";
import { validateLlmPoints, validateLlmTasks } from "./validation.js";

const RawPointSchema = z.object({
  text: z.string().min(1),
  refIds: z.array(z.string()).default([])
});

const RawTaskSchema = z.object({
  what: z.string().min(1),
  who: z.string().optional(),
  due: z.string().optional(),
  refIds: z.array(z.string()).default([])
});

const LlmSummaryOutputSchema = z.object({
  summary: z.array(RawPointSchema).default([]),
  decisions: z.array(RawPointSchema).default([]),
  tasks: z.array(RawTaskSchema).default([]),
  openQuestions: z.array(RawPointSchema).default([]),
  risks: z.array(RawPointSchema).default([])
});

const LlmDataNarrateOutputSchema = z.object({
  summary: z.array(RawPointSchema).default([])
});

export interface LlmEnrichOptions {
  parsed: ParsedInput;
  draftResult: Result;
  profile: ProviderProfile;
  apiKey?: string;
  temperature?: number;
  maxTokens?: number;
}

export async function enrichResultWithLlm(opts: LlmEnrichOptions): Promise<Result> {
  const { parsed, draftResult, profile, apiKey, temperature = 0.2, maxTokens = 2048 } = opts;

  if (parsed.kind === "data" && draftResult.data) {
    const metricRefMap: Record<string, SourceRef> = {};
    const metricLines: string[] = [];

    for (const sheet of draftResult.data.sheets) {
      metricLines.push(`Sheet: ${sheet.name} (baris=${sheet.rowCount}, duplikat=${sheet.duplicateRows})`);
      for (const m of sheet.metrics) {
        const tag = `m:${m.metricId}`;
        metricRefMap[tag] = { kind: "metric", metricId: m.metricId, value: m.value };
        metricRefMap[m.metricId] = { kind: "metric", metricId: m.metricId, value: m.value };
        metricLines.push(`[${tag}] ${m.label}: ${m.value}`);
      }
    }

    const prompt = loadPrompt("data.narrate", "id");
    const { data } = await callStructuredJson(
      {
        profile,
        apiKey,
        temperature,
        maxTokens,
        messages: [
          { role: "system", content: prompt.body },
          { role: "user", content: metricLines.join("\n") }
        ]
      },
      LlmDataNarrateOutputSchema
    );

    const validatedSummary = validateLlmPoints(data.summary, metricRefMap, "llm-data", true);
    const hasMismatch = validatedSummary.some((p) => p.status === "number_mismatch");
    const warnings = [...draftResult.warnings];
    if (hasMismatch) {
      warnings.push("Beberapa angka di narasi LLM tidak cocok dengan metrik sumber dan ditandai kuning.");
    }

    return {
      ...draftResult,
      summary: validatedSummary,
      warnings
    };
  }

  let units: ParsedUnit[] = [];
  let mapTask = "doc.map";
  if (parsed.kind === "document") {
    units = parsed.units;
    mapTask = "doc.map";
  } else if (parsed.kind === "meeting") {
    units = parsed.segments.map((seg, idx) => ({
      id: `t-${idx + 1}`,
      text: seg.text,
      ref: {
        kind: "time",
        startSec: seg.startSec,
        endSec: seg.endSec,
        quote: seg.text.slice(0, 220)
      }
    }));
    mapTask = "meeting.reduce";
  } else if (parsed.kind === "chat") {
    units = parsed.messages.map((m) => ({
      id: `c${m.line}`,
      text: `${m.author} (${m.timestampRaw}): ${m.text}`,
      ref: {
        kind: "chat",
        line: m.line,
        author: m.author,
        at: m.timestampIso ?? m.timestampRaw,
        quote: m.text.slice(0, 220)
      }
    }));
    mapTask = "chat.map";
  }

  const chunks = chunkUnits(units, profile.contextWindow ?? 8000);
  const allRefMap: Record<string, SourceRef> = {};
  for (const c of chunks) {
    Object.assign(allRefMap, c.refMap);
  }

  const mapPrompt = loadPrompt(mapTask, "id");
  const mappedResults: Array<z.infer<typeof LlmSummaryOutputSchema>> = [];

  for (const chunk of chunks) {
    const { data } = await callStructuredJson(
      {
        profile,
        apiKey,
        temperature,
        maxTokens,
        messages: [
          { role: "system", content: mapPrompt.body },
          { role: "user", content: chunk.text }
        ]
      },
      LlmSummaryOutputSchema
    );
    mappedResults.push(data);
  }

  let combined: z.infer<typeof LlmSummaryOutputSchema>;
  if (mappedResults.length === 1) {
    combined = mappedResults[0]!;
  } else {
    const reducePrompt = loadPrompt("doc.reduce", "id");
    const { data } = await callStructuredJson(
      {
        profile,
        apiKey,
        temperature,
        maxTokens,
        messages: [
          { role: "system", content: reducePrompt.body },
          { role: "user", content: JSON.stringify(mappedResults) }
        ]
      },
      LlmSummaryOutputSchema
    );
    combined = data;
  }

  return {
    ...draftResult,
    summary: validateLlmPoints(combined.summary, allRefMap, "llm-sum", false),
    decisions: validateLlmPoints(combined.decisions, allRefMap, "llm-dec", false),
    tasks: validateLlmTasks(combined.tasks, allRefMap),
    openQuestions: validateLlmPoints(combined.openQuestions, allRefMap, "llm-q", false),
    risks: validateLlmPoints(combined.risks, allRefMap, "llm-risk", false)
  };
}
