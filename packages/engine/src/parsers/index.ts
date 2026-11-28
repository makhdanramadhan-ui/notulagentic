import type { InputType } from "@notulagentic/shared";
import { detectFile } from "./detect.js";
import { parseCsvFile } from "./csv.js";
import { parseDocxFile } from "./docx.js";
import { parsePdfFile } from "./pdf.js";
import { parsePptxFile } from "./pptx.js";
import { parseTextFile } from "./txt.js";
import type { DetectedFile, ParsedInput } from "./types.js";
import { parseWhatsAppFile } from "./whatsapp.js";
import { parseXlsxFile } from "./xlsx.js";

export * from "./types.js";
export * from "./detect.js";
export * from "./whatsapp.js";

export async function parseFile(
  filePath: string,
  inputTypeHint?: InputType
): Promise<{ detected: DetectedFile; parsed: ParsedInput }> {
  const detected = detectFile(filePath, inputTypeHint);

  switch (detected.format) {
    case "pdf":
      return { detected, parsed: await parsePdfFile(filePath) };
    case "docx":
      return { detected, parsed: await parseDocxFile(filePath) };
    case "pptx":
      return { detected, parsed: await parsePptxFile(filePath) };
    case "txt":
    case "md":
      return { detected, parsed: parseTextFile(filePath) };
    case "csv":
      return { detected, parsed: parseCsvFile(filePath) };
    case "xlsx":
      return { detected, parsed: await parseXlsxFile(filePath) };
    case "whatsapp-txt":
    case "whatsapp-zip":
      return { detected, parsed: await parseWhatsAppFile(filePath) };
    default:
      throw new Error(
        `Parser untuk format "${detected.format}" (${detected.inputType}) belum tersedia di M1.`
      );
  }
}
