import type { Entity, EntityType } from "@notulagentic/shared";
import type { ParsedUnit } from "../parsers/types.js";

const PATTERNS: Array<{ type: EntityType; regex: RegExp }> = [
  {
    type: "email",
    regex: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g
  },
  {
    type: "phone",
    regex: /(?:\+62|62|0)8\d{1,2}[-.\s]?\d{3,4}[-.\s]?\d{3,5}\b/g
  },
  {
    type: "money",
    regex:
      /\b(?:Rp\.?\s?\d{1,3}(?:[.,]\d{3})*(?:[.,]\d+)?(?:\s?(?:ribu|rb|juta|jt|miliar|milyar|triliun))?|(?:USD|IDR|\$)\s?\d{1,3}(?:[.,]\d{3})*(?:[.,]\d+)?(?:\s?(?:k|m|b|million|billion))?)\b/gi
  },
  {
    type: "percent",
    regex: /\b\d+(?:[.,]\d+)?\s?%/g
  },
  {
    type: "deadline",
    regex:
      /\b(?:deadline|tenggat|paling lambat|maksimal|due(?:\s+date)?|by)\s+[^.!?\n,;]{3,45}/gi
  },
  {
    type: "date",
    regex:
      /\b(?:\d{1,2}\s+(?:Januari|Februari|Maret|April|Mei|Juni|Juli|Agustus|September|Oktober|November|Desember|January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{4}|\d{4}-\d{2}-\d{2}|\d{1,2}[/-]\d{1,2}[/-]\d{2,4})\b/gi
  }
];

export function extractEntities(units: ParsedUnit[]): Entity[] {
  const seen = new Set<string>();
  const entities: Entity[] = [];

  for (const unit of units) {
    for (const { type, regex } of PATTERNS) {
      regex.lastIndex = 0;
      let match: RegExpExecArray | null;
      while ((match = regex.exec(unit.text)) !== null) {
        const value = match[0].trim();
        if (!value) continue;
        const dedupeKey = `${type}:${value.toLowerCase()}`;
        if (seen.has(dedupeKey)) continue;
        seen.add(dedupeKey);

        const start = Math.max(0, match.index - 35);
        const end = Math.min(unit.text.length, match.index + value.length + 35);
        const quote = unit.text.slice(start, end).trim();

        const ref =
          unit.ref.kind === "page"
            ? { kind: "page" as const, page: unit.ref.page, quote }
            : unit.ref.kind === "slide"
              ? { kind: "slide" as const, slide: unit.ref.slide, part: unit.ref.part, quote }
              : unit.ref.kind === "time"
                ? {
                    kind: "time" as const,
                    startSec: unit.ref.startSec,
                    endSec: unit.ref.endSec,
                    quote
                  }
                : unit.ref;

        entities.push({ type, value, ref });
      }
    }
  }

  return entities;
}
