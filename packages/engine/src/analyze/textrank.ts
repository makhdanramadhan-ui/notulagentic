import { franc } from "franc";
import { Stemmer } from "sastrawijs";
import type { Point, SourceRef } from "@notulagentic/shared";
import type { ParsedUnit } from "../parsers/types.js";
import { STOPWORDS_EN, STOPWORDS_ID } from "./stopwords.js";

const NON_TERMINAL_ABBREVIATIONS = new Set([
  "no",
  "rp",
  "bpk",
  "ibu",
  "dr",
  "drs",
  "prof",
  "ir",
  "pt",
  "cv",
  "tbk",
  "mr",
  "mrs",
  "ms",
  "e.g",
  "i.e",
  "vs",
  "fig",
  "hlm",
  "hal"
]);

const LIST_END_ABBREVIATIONS = new Set(["dll", "dsb", "dst", "etc"]);

const stemmer = new Stemmer();

export function detectLanguage(text: string): "id" | "en" {
  const sample = text.slice(0, 4000).trim();
  if (sample.length < 20) return "id";
  const code = franc(sample, { only: ["ind", "eng", "zlm"] });
  return code === "eng" ? "en" : "id";
}

export function splitSentences(text: string): string[] {
  const normalized = text.replace(/\r?\n+/g, " ").replace(/\s+/g, " ").trim();
  if (!normalized) return [];

  const sentences: string[] = [];
  let start = 0;

  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized[i];
    if (ch !== "." && ch !== "!" && ch !== "?") continue;

    const next = normalized[i + 1];
    if (next && !/\s/.test(next)) continue;

    if (ch === ".") {
      const before = normalized.slice(start, i).trim();
      const lastWord = before.split(/\s+/).pop()?.toLowerCase().replace(/^[^a-z]+/, "") ?? "";
      if (NON_TERMINAL_ABBREVIATIONS.has(lastWord) || /^\d+$/.test(lastWord)) {
        continue;
      }
      if (LIST_END_ABBREVIATIONS.has(lastWord)) {
        const after = normalized.slice(i + 1).trimStart();
        if (after && !/^[A-Z]/.test(after)) {
          continue;
        }
      }
    }

    const candidate = normalized.slice(start, i + 1).trim();
    if (candidate.length >= 12) {
      sentences.push(candidate);
    }
    start = i + 1;
  }

  const tail = normalized.slice(start).trim();
  if (tail.length >= 12) {
    sentences.push(tail);
  }

  return sentences;
}

function tokenizeAndNormalize(sentence: string, lang: "id" | "en"): string[] {
  const rawTokens = sentence
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 3 && !/^\d+$/.test(t));

  const stopwords = lang === "id" ? STOPWORDS_ID : STOPWORDS_EN;
  const out: string[] = [];
  for (const token of rawTokens) {
    if (stopwords.has(token)) continue;
    const norm = lang === "id" ? stemmer.stem(token) : token;
    if (norm.length >= 3 && !stopwords.has(norm)) {
      out.push(norm);
    }
  }
  return out;
}

function buildTfIdfVectors(tokenized: string[][]): Map<string, number>[] {
  const n = tokenized.length;
  const df = new Map<string, number>();

  for (const tokens of tokenized) {
    const unique = new Set(tokens);
    for (const term of unique) {
      df.set(term, (df.get(term) ?? 0) + 1);
    }
  }

  return tokenized.map((tokens) => {
    const tf = new Map<string, number>();
    for (const term of tokens) {
      tf.set(term, (tf.get(term) ?? 0) + 1);
    }
    const vec = new Map<string, number>();
    const len = tokens.length || 1;
    for (const [term, count] of tf.entries()) {
      const idf = Math.log((n + 1) / ((df.get(term) ?? 0) + 1)) + 1;
      vec.set(term, (count / len) * idf);
    }
    return vec;
  });
}

function cosineSimilarity(a: Map<string, number>, b: Map<string, number>): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (const [k, v] of a.entries()) {
    normA += v * v;
    const bv = b.get(k);
    if (bv !== undefined) dot += v * bv;
  }
  for (const v of b.values()) {
    normB += v * v;
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

export interface TextRankResult {
  language: "id" | "en";
  extractive: Point[];
  keywords: string[];
}

export function runTextRank(
  units: ParsedUnit[],
  options: { topK?: number; maxK?: number } = {}
): TextRankResult {
  const fullText = units.map((u) => u.text).join(" ");
  const language = detectLanguage(fullText);

  const items: Array<{ text: string; ref: SourceRef; index: number }> = [];
  for (const unit of units) {
    const sentences = splitSentences(unit.text);
    for (const sentence of sentences) {
      const ref: SourceRef =
        unit.ref.kind === "page"
          ? { kind: "page", page: unit.ref.page, quote: sentence.slice(0, 220) }
          : unit.ref.kind === "slide"
            ? {
                kind: "slide",
                slide: unit.ref.slide,
                part: unit.ref.part,
                quote: sentence.slice(0, 220)
              }
            : unit.ref.kind === "time"
              ? {
                  kind: "time",
                  startSec: unit.ref.startSec,
                  endSec: unit.ref.endSec,
                  quote: sentence.slice(0, 220)
                }
              : unit.ref;
      items.push({ text: sentence, ref, index: items.length });
    }
  }

  if (items.length === 0) {
    return { language, extractive: [], keywords: [] };
  }

  const tokenized = items.map((item) => tokenizeAndNormalize(item.text, language));
  const vectors = buildTfIdfVectors(tokenized);
  const n = items.length;

  const weights: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(0));
  const rowSums = new Array<number>(n).fill(0);

  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const sim = cosineSimilarity(vectors[i]!, vectors[j]!);
      if (sim > 0) {
        weights[i]![j] = sim;
        weights[j]![i] = sim;
        rowSums[i] = (rowSums[i] ?? 0) + sim;
        rowSums[j] = (rowSums[j] ?? 0) + sim;
      }
    }
  }

  const d = 0.85;
  let scores = new Array<number>(n).fill(1 / n);

  for (let iter = 0; iter < 30; iter++) {
    const next = new Array<number>(n).fill((1 - d) / n);
    let maxDiff = 0;
    for (let i = 0; i < n; i++) {
      let sum = 0;
      for (let j = 0; j < n; j++) {
        const w = weights[j]![i] ?? 0;
        const denom = rowSums[j] ?? 0;
        if (w > 0 && denom > 0) {
          sum += (w / denom) * (scores[j] ?? 0);
        }
      }
      next[i] = (1 - d) / n + d * sum;
      maxDiff = Math.max(maxDiff, Math.abs((next[i] ?? 0) - (scores[i] ?? 0)));
    }
    scores = next;
    if (maxDiff < 1e-4) break;
  }

  const rankedIndices = Array.from({ length: n }, (_, i) => i).sort((a, b) => {
    const diff = (scores[b] ?? 0) - (scores[a] ?? 0);
    if (Math.abs(diff) > 1e-12) return diff;
    return a - b;
  });

  const targetK = Math.min(options.topK ?? 7, options.maxK ?? 15, n);
  const selectedIndices: number[] = [];

  for (const idx of rankedIndices) {
    if (selectedIndices.length >= targetK) break;
    const isDuplicate = selectedIndices.some(
      (chosen) => cosineSimilarity(vectors[idx]!, vectors[chosen]!) > 0.8
    );
    if (!isDuplicate) {
      selectedIndices.push(idx);
    }
  }

  selectedIndices.sort((a, b) => a - b);

  const extractive: Point[] = selectedIndices.map((idx, pos) => {
    const item = items[idx]!;
    return {
      id: `ext-${pos + 1}`,
      text: item.text,
      refs: [item.ref],
      status: "ok"
    };
  });

  const termScores = new Map<string, number>();
  for (const vec of vectors) {
    for (const [term, val] of vec.entries()) {
      termScores.set(term, (termScores.get(term) ?? 0) + val);
    }
  }
  const keywords = [...termScores.entries()]
    .sort((a, b) => (b[1] !== a[1] ? b[1] - a[1] : a[0].localeCompare(b[0])))
    .slice(0, 12)
    .map(([term]) => term);

  return { language, extractive, keywords };
}
