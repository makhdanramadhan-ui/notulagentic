import { readFileSync } from "node:fs";
import pdfParse from "pdf-parse/lib/pdf-parse.js";
import type { OutlineItem } from "@notulagentic/shared";
import type { ParsedDocument, ParsedUnit } from "./types.js";

const SCANNED_PDF_MIN_CHARS_PER_PAGE = 50;

export async function parsePdfFile(filePath: string): Promise<ParsedDocument> {
  const buffer = new Uint8Array(readFileSync(filePath));
  const pageTexts: string[] = [];

  await pdfParse(buffer, {
    pagerender: async (pageData) => {
      const content = await pageData.getTextContent({
        normalizeWhitespace: true,
        disableCombineTextItems: false
      });
      const text = content.items
        .map((item) => (item.str ?? "") + (item.hasEOL ? "\n" : " "))
        .join("")
        .replace(/[ \t]+/g, " ")
        .replace(/\n{3,}/g, "\n\n")
        .trim();
      pageTexts.push(text);
      return text;
    }
  });

  const totalPages = Math.max(pageTexts.length, 1);
  const totalChars = pageTexts.reduce((acc, t) => acc + t.replace(/\s+/g, "").length, 0);
  const avgCharsPerPage = totalChars / totalPages;

  if (avgCharsPerPage < SCANNED_PDF_MIN_CHARS_PER_PAGE) {
    throw new Error("PDF ini berupa gambar; OCR belum didukung.");
  }

  const units: ParsedUnit[] = [];
  const outline: OutlineItem[] = [];

  pageTexts.forEach((text, index) => {
    const pageNum = index + 1;
    if (!text) return;
    units.push({
      id: `p${pageNum}`,
      text,
      ref: { kind: "page", page: pageNum, quote: text.slice(0, 220) }
    });

    const firstLine = text.split(/\r?\n/)[0]?.trim() ?? "";
    if (firstLine.length >= 4 && firstLine.length <= 90 && !/[.!?]$/.test(firstLine)) {
      outline.push({
        title: firstLine,
        ref: { kind: "page", page: pageNum, quote: firstLine }
      });
    }
  });

  return {
    kind: "document",
    format: "pdf",
    units,
    outline,
    fullText: units.map((u) => u.text).join("\n\n"),
    warnings: []
  };
}
