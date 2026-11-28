import { readFileSync } from "node:fs";
import path from "node:path";
import type { OutlineItem } from "@notulagentic/shared";
import type { ParsedDocument, ParsedUnit } from "./types.js";

export function parseTextFile(filePath: string): ParsedDocument {
  const raw = readFileSync(filePath, "utf8").replace(/^\uFEFF/, "");
  const isMd = path.extname(filePath).toLowerCase() === ".md";
  const lines = raw.split(/\r?\n/);

  const outline: OutlineItem[] = [];
  const units: ParsedUnit[] = [];
  let buffer: string[] = [];
  let pageIndex = 1;

  const flushParagraph = () => {
    const text = buffer.join(" ").replace(/\s+/g, " ").trim();
    buffer = [];
    if (!text) return;
    const id = `p${pageIndex}`;
    units.push({
      id,
      text,
      ref: { kind: "page", page: pageIndex, quote: text.slice(0, 220) }
    });
    pageIndex++;
  };

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) {
      flushParagraph();
      continue;
    }

    const mdHeading = isMd ? trimmed.match(/^(#{1,6})\s+(.+)$/) : null;
    if (mdHeading) {
      flushParagraph();
      const level = mdHeading[1]?.length ?? 1;
      const title = (mdHeading[2] ?? "").trim();
      if (title) {
        outline.push({
          title,
          level,
          ref: { kind: "page", page: pageIndex, quote: title }
        });
      }
      continue;
    }

    buffer.push(trimmed);
  }
  flushParagraph();

  return {
    kind: "document",
    format: isMd ? "md" : "txt",
    units,
    outline,
    fullText: units.map((u) => u.text).join("\n\n"),
    warnings: []
  };
}
