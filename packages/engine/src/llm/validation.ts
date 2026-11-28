import type { Point, PointStatus, SourceRef, Task } from "@notulagentic/shared";

const MULTIPLIERS: Record<string, number> = {
  ribu: 1_000,
  rb: 1_000,
  k: 1_000,
  juta: 1_000_000,
  jt: 1_000_000,
  million: 1_000_000,
  miliar: 1_000_000_000,
  milyar: 1_000_000_000,
  billion: 1_000_000_000,
  triliun: 1_000_000_000_000
};

const NUMBER_PATTERN =
  /(?:Rp\.?\s?)?(-?\d+(?:[.,]\d+)*)(?:\s?(%|persen|ribu|rb|juta|jt|miliar|milyar|triliun|million|billion|k))?/gi;

export function extractNumericValues(text: string): number[] {
  const values: number[] = [];
  NUMBER_PATTERN.lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = NUMBER_PATTERN.exec(text)) !== null) {
    const rawNum = match[1] ?? "";
    const unit = (match[2] ?? "").toLowerCase();
    if (!rawNum) continue;

    let normalized = rawNum;
    if (/^-?\d{1,3}(?:\.\d{3})+(?:,\d+)?$/.test(rawNum)) {
      normalized = rawNum.replace(/\./g, "").replace(",", ".");
    } else if (/^-?\d+,\d+$/.test(rawNum)) {
      normalized = rawNum.replace(",", ".");
    } else if (/^-?\d{1,3}(?:,\d{3})+(?:\.\d+)?$/.test(rawNum)) {
      normalized = rawNum.replace(/,/g, "");
    }

    const base = Number(normalized);
    if (!Number.isFinite(base)) continue;

    const mult = MULTIPLIERS[unit] ?? 1;
    values.push(base * mult);
  }
  return values;
}

function numbersMatch(a: number, b: number): boolean {
  if (a === b) return true;
  const maxAbs = Math.max(Math.abs(a), Math.abs(b), 1);
  return Math.abs(a - b) / maxAbs <= 0.005;
}

export function validateSentenceNumbers(
  sentence: string,
  allowedNumbers: number[]
): boolean {
  const found = extractNumericValues(sentence);
  if (found.length === 0) return true;
  if (allowedNumbers.length === 0) return false;

  for (const num of found) {
    if (num >= 1900 && num <= 2100 && Number.isInteger(num)) {
      continue;
    }
    const ok = allowedNumbers.some((src) => numbersMatch(num, src));
    if (!ok) return false;
  }
  return true;
}

export interface RawLlmPoint {
  text: string;
  refIds: string[];
}

export interface RawLlmTask {
  what: string;
  who?: string;
  due?: string;
  refIds: string[];
}

function resolveRefs(
  refIds: string[],
  refMap: Record<string, SourceRef>
): SourceRef[] {
  const resolved: SourceRef[] = [];
  for (const rawId of refIds) {
    const cleaned = rawId.replace(/^\[|\]$/g, "").trim();
    const ref = refMap[cleaned];
    if (ref) resolved.push(ref);
  }
  return resolved;
}

function collectAllowedNumbers(refs: SourceRef[]): number[] {
  const nums: number[] = [];
  for (const ref of refs) {
    if (ref.kind === "metric") {
      if (typeof ref.value === "number") nums.push(ref.value);
      else nums.push(...extractNumericValues(ref.value));
    } else {
      nums.push(...extractNumericValues(ref.quote));
    }
  }
  return nums;
}

export function validateLlmPoints(
  rawPoints: RawLlmPoint[],
  refMap: Record<string, SourceRef>,
  prefix: string,
  strictNumbers = false
): Point[] {
  return rawPoints.map((raw, idx) => {
    const refs = resolveRefs(raw.refIds, refMap);
    let status: PointStatus = "ok";
    if (refs.length === 0) {
      status = "unverified";
    } else if (strictNumbers) {
      const allowed = collectAllowedNumbers(refs);
      if (!validateSentenceNumbers(raw.text, allowed)) {
        status = "number_mismatch";
      }
    }
    return {
      id: `${prefix}-${idx + 1}`,
      text: raw.text.trim(),
      refs,
      status
    };
  });
}

export function validateLlmTasks(
  rawTasks: RawLlmTask[],
  refMap: Record<string, SourceRef>
): Task[] {
  return rawTasks.map((raw, idx) => {
    const refs = resolveRefs(raw.refIds, refMap);
    return {
      id: `llm-task-${idx + 1}`,
      what: raw.what.trim(),
      who: raw.who?.trim() || undefined,
      due: raw.due?.trim() || undefined,
      refs,
      status: refs.length === 0 ? "unverified" : "ok"
    };
  });
}
