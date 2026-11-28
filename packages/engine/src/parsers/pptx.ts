import { readFileSync } from "node:fs";
import JSZip from "jszip";
import type { OutlineItem } from "@notulagentic/shared";
import type { ParsedDocument, ParsedUnit } from "./types.js";

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

function extractXmlTextRuns(xml: string): string[] {
  const paragraphs: string[] = [];
  const pRegex = /<a:p\b[^>]*>([\s\S]*?)<\/a:p>/g;
  let pMatch: RegExpExecArray | null;
  while ((pMatch = pRegex.exec(xml)) !== null) {
    const tRegex = /<a:t\b[^>]*>([\s\S]*?)<\/a:t>/g;
    const runs: string[] = [];
    let tMatch: RegExpExecArray | null;
    while ((tMatch = tRegex.exec(pMatch[1] ?? "")) !== null) {
      const val = decodeXmlEntities(tMatch[1] ?? "");
      if (val) runs.push(val);
    }
    const line = runs.join("").replace(/\s+/g, " ").trim();
    if (line) paragraphs.push(line);
  }
  return paragraphs;
}

export async function parsePptxFile(filePath: string): Promise<ParsedDocument> {
  const zip = await JSZip.loadAsync(readFileSync(filePath));
  const slideEntries = Object.keys(zip.files)
    .map((name) => {
      const m = name.match(/^ppt\/slides\/slide(\d+)\.xml$/);
      return m ? { name, slideNum: Number(m[1]) } : null;
    })
    .filter((entry): entry is { name: string; slideNum: number } => entry !== null)
    .sort((a, b) => a.slideNum - b.slideNum);

  const units: ParsedUnit[] = [];
  const outline: OutlineItem[] = [];

  for (const { name, slideNum } of slideEntries) {
    const slideFile = zip.file(name);
    if (!slideFile) continue;
    const xml = await slideFile.async("string");
    const lines = extractXmlTextRuns(xml);
    const bodyText = lines.join("\n").trim();

    if (lines[0]) {
      outline.push({
        title: lines[0],
        ref: { kind: "slide", slide: slideNum, part: "body", quote: lines[0] }
      });
    }

    if (bodyText) {
      units.push({
        id: `s${slideNum}`,
        text: bodyText,
        ref: { kind: "slide", slide: slideNum, part: "body", quote: bodyText.slice(0, 220) }
      });
    }

    const notesPath = `ppt/notesSlides/notesSlide${slideNum}.xml`;
    const notesFile = zip.file(notesPath);
    if (notesFile) {
      const notesXml = await notesFile.async("string");
      const noteLines = extractXmlTextRuns(notesXml).filter((l) => l !== String(slideNum));
      const notesText = noteLines.join("\n").trim();
      if (notesText) {
        units.push({
          id: `s${slideNum}-notes`,
          text: notesText,
          ref: { kind: "slide", slide: slideNum, part: "notes", quote: notesText.slice(0, 220) }
        });
      }
    }
  }

  return {
    kind: "document",
    format: "pptx",
    units,
    outline,
    fullText: units.map((u) => u.text).join("\n\n"),
    warnings: []
  };
}
