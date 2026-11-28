import mammoth from "mammoth";
import type { OutlineItem } from "@notulagentic/shared";
import type { ParsedDocument, ParsedUnit } from "./types.js";

function stripHtml(html: string): string {
  return html
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

export async function parseDocxFile(filePath: string): Promise<ParsedDocument> {
  const { value: html, messages } = await mammoth.convertToHtml({ path: filePath });
  const warnings = messages
    .filter((m) => m.type === "warning")
    .map((m) => m.message)
    .slice(0, 5);

  const outline: OutlineItem[] = [];
  const units: ParsedUnit[] = [];
  const blockRegex = /<(h[1-6]|p|li)\b[^>]*>([\s\S]*?)<\/\1>/gi;

  let sectionIndex = 1;
  let match: RegExpExecArray | null;
  while ((match = blockRegex.exec(html)) !== null) {
    const tag = (match[1] ?? "").toLowerCase();
    const text = stripHtml(match[2] ?? "");
    if (!text) continue;

    if (tag.startsWith("h")) {
      const level = Number(tag.slice(1)) || 1;
      outline.push({
        title: text,
        level,
        ref: { kind: "page", page: sectionIndex, quote: text }
      });
      continue;
    }

    units.push({
      id: `p${sectionIndex}`,
      text,
      ref: { kind: "page", page: sectionIndex, quote: text.slice(0, 220) }
    });
    sectionIndex++;
  }

  return {
    kind: "document",
    format: "docx",
    units,
    outline,
    fullText: units.map((u) => u.text).join("\n\n"),
    warnings
  };
}
