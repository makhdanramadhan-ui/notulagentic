import type { Point, SourceRef, Task } from "@notulagentic/shared";
import type { ParsedUnit } from "../parsers/types.js";
import { splitSentences } from "./textrank.js";

const TASK_TRIGGER =
  /\b(tolong|mohon|nanti|deadline|tenggat|paling lambat|minggu depan|besok|pic|follow[\s-]?up|action item|please|due|by tomorrow|need to|harus kirim|siapkan|kerjakan|buatkan|revisi)\b/i;

const DECISION_TRIGGER =
  /\b(diputuskan|disepakati|sepakat|keputusan|final|disetujui|approved|decided|agreed|we will go with|resmi dipakai)\b/i;

const DUE_EXTRACT =
  /\b(paling lambat\s+[^.,;!?]{3,35}|deadline\s+[^.,;!?]{3,35}|tenggat\s+[^.,;!?]{3,35}|besok|lusa|minggu depan|senin|selasa|rabu|kamis|jumat|sabtu|minggu|tomorrow|next week|\d{1,2}\s+(?:januari|februari|maret|april|mei|juni|juli|agustus|september|oktober|november|desember)|\d{4}-\d{2}-\d{2})\b/i;

const PIC_EXTRACT =
  /\b(?:PIC\s*[:=-]?\s*([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)|@([A-Za-z0-9_.-]+)|(?:Mas|Mbak|Pak|Bu|Bpk\.?|Ibu)\s+([A-Z][a-z]+))\b/;

export interface CandidateExtraction {
  tasks: Task[];
  decisions: Point[];
}

export function extractDeterministicCandidates(units: ParsedUnit[]): CandidateExtraction {
  const tasks: Task[] = [];
  const decisions: Point[] = [];

  for (const unit of units) {
    const sentences = splitSentences(unit.text);
    const list = sentences.length > 0 ? sentences : [unit.text];

    for (const sentence of list) {
      const trimmed = sentence.trim();
      if (trimmed.length < 8) continue;

      const ref: SourceRef =
        unit.ref.kind === "page"
          ? { kind: "page", page: unit.ref.page, quote: trimmed.slice(0, 220) }
          : unit.ref.kind === "slide"
            ? {
                kind: "slide",
                slide: unit.ref.slide,
                part: unit.ref.part,
                quote: trimmed.slice(0, 220)
              }
            : unit.ref.kind === "chat"
              ? {
                  kind: "chat",
                  line: unit.ref.line,
                  author: unit.ref.author,
                  at: unit.ref.at,
                  quote: trimmed.slice(0, 220)
                }
              : unit.ref;

      if (TASK_TRIGGER.test(trimmed)) {
        const picMatch = trimmed.match(PIC_EXTRACT);
        const who = picMatch?.[1] ?? picMatch?.[2] ?? picMatch?.[3];
        const dueMatch = trimmed.match(DUE_EXTRACT);
        const due = dueMatch?.[0]?.trim();

        tasks.push({
          id: `task-${tasks.length + 1}`,
          what: trimmed,
          who,
          due,
          refs: [ref],
          status: "ok"
        });
      }

      if (DECISION_TRIGGER.test(trimmed)) {
        decisions.push({
          id: `dec-${decisions.length + 1}`,
          text: trimmed,
          refs: [ref],
          status: "ok"
        });
      }
    }
  }

  return { tasks, decisions };
}
