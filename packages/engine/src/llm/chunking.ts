import type { SourceRef } from "@notulagentic/shared";
import type { ParsedUnit } from "../parsers/types.js";

export interface SourceChunk {
  chunkId: string;
  text: string;
  refMap: Record<string, SourceRef>;
  estimatedTokens: number;
}

export function formatCitationTag(ref: SourceRef, fallbackIdx: number): string {
  switch (ref.kind) {
    case "page":
      return `p${ref.page}`;
    case "slide":
      return ref.part === "notes" ? `s${ref.slide}n` : `s${ref.slide}`;
    case "time": {
      const hh = Math.floor(ref.startSec / 3600);
      const mm = Math.floor((ref.startSec % 3600) / 60);
      const ss = Math.floor(ref.startSec % 60);
      return `t${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}:${String(ss).padStart(2, "0")}`;
    }
    case "chat":
      return `c${ref.line}`;
    case "metric":
      return `m:${ref.metricId}`;
    default:
      return `u${fallbackIdx}`;
  }
}

export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

export function chunkUnits(
  units: ParsedUnit[],
  contextWindow = 8000
): SourceChunk[] {
  const maxTokens = Math.max(500, Math.floor(contextWindow * 0.6));
  const chunks: SourceChunk[] = [];
  let currentEntries: Array<{ tag: string; line: string; ref: SourceRef; tokens: number }> = [];
  let currentTokens = 0;

  const flush = () => {
    if (currentEntries.length === 0) return;
    const refMap: Record<string, SourceRef> = {};
    for (const e of currentEntries) {
      refMap[e.tag] = e.ref;
    }
    chunks.push({
      chunkId: `chunk-${chunks.length + 1}`,
      text: currentEntries.map((e) => e.line).join("\n\n"),
      refMap,
      estimatedTokens: currentTokens
    });
  };

  units.forEach((unit, idx) => {
    const tag = formatCitationTag(unit.ref, idx + 1);
    const line = `[${tag}] ${unit.text}`;
    const tokens = estimateTokens(line);

    if (currentEntries.length > 0 && currentTokens + tokens > maxTokens) {
      flush();
      const overlap = currentEntries[currentEntries.length - 1];
      currentEntries = overlap ? [overlap] : [];
      currentTokens = overlap ? overlap.tokens : 0;
    }

    currentEntries.push({ tag, line, ref: unit.ref, tokens });
    currentTokens += tokens;
  });

  flush();
  return chunks;
}
