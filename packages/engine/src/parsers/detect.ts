import { openSync, readSync, closeSync, statSync } from "node:fs";
import path from "node:path";
import type { InputType } from "@notulagentic/shared";
import type { DetectedFile } from "./types.js";

export const SIZE_LIMITS_BYTES: Record<InputType, number> = {
  document: 100 * 1024 * 1024,
  data: 50 * 1024 * 1024,
  chat: 50 * 1024 * 1024,
  meeting: 1024 * 1024 * 1024
};

const WHATSAPP_LINE_SAMPLE =
  /^[\u200e\u200f]?\[?\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4},?\s+\d{1,2}[.:]\d{2}(?:[.:]\d{2})?(?:\s?(?:AM|PM|am|pm))?\]?\s*(?:-\s*)?/;

function readHeader(filePath: string, length: number): Buffer {
  const fd = openSync(filePath, "r");
  try {
    const buf = Buffer.alloc(length);
    const bytesRead = readSync(fd, buf, 0, length, 0);
    return buf.subarray(0, bytesRead);
  } finally {
    closeSync(fd);
  }
}

function looksLikeWhatsAppText(sample: string): boolean {
  const lines = sample
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 12);
  if (lines.length === 0) return false;
  let matches = 0;
  for (const line of lines) {
    if (WHATSAPP_LINE_SAMPLE.test(line)) matches++;
  }
  return matches >= Math.min(2, lines.length);
}

export function detectFile(filePath: string, inputTypeHint?: InputType): DetectedFile {
  const stat = statSync(filePath);
  const sizeBytes = stat.size;
  const ext = path.extname(filePath).toLowerCase();
  const header = readHeader(filePath, 2048);

  const isPdfMagic = header.subarray(0, 4).toString("ascii") === "%PDF";
  const isZipMagic =
    header.length >= 4 &&
    header[0] === 0x50 &&
    header[1] === 0x4b &&
    (header[2] === 0x03 || header[2] === 0x05 || header[2] === 0x07);

  let inputType: InputType;
  let format: string;

  if (ext === ".pdf" || isPdfMagic) {
    inputType = "document";
    format = "pdf";
  } else if (ext === ".docx") {
    if (!isZipMagic) throw new Error("File DOCX tidak valid (signature ZIP tidak ditemukan).");
    inputType = "document";
    format = "docx";
  } else if (ext === ".pptx") {
    if (!isZipMagic) throw new Error("File PPTX tidak valid (signature ZIP tidak ditemukan).");
    inputType = "document";
    format = "pptx";
  } else if (ext === ".xlsx") {
    if (!isZipMagic) throw new Error("File XLSX tidak valid (signature ZIP tidak ditemukan).");
    inputType = "data";
    format = "xlsx";
  } else if (ext === ".csv") {
    inputType = "data";
    format = "csv";
  } else if (ext === ".zip") {
    if (!isZipMagic) throw new Error("File ZIP tidak valid.");
    inputType = "chat";
    format = "whatsapp-zip";
  } else if (ext === ".md") {
    inputType = "document";
    format = "md";
  } else if (ext === ".txt") {
    const sample = header.toString("utf8");
    if (inputTypeHint === "chat" || looksLikeWhatsAppText(sample)) {
      inputType = "chat";
      format = "whatsapp-txt";
    } else {
      inputType = "document";
      format = "txt";
    }
  } else if ([".mp3", ".m4a", ".wav", ".mp4", ".webm"].includes(ext)) {
    inputType = "meeting";
    format = ext.slice(1);
  } else {
    throw new Error(`Jenis file tidak didukung: ${ext || "(tanpa ekstensi)"}`);
  }

  const resolvedType = inputTypeHint ?? inputType;
  const maxBytes = SIZE_LIMITS_BYTES[resolvedType];
  if (sizeBytes > maxBytes) {
    const maxMb = Math.round(maxBytes / (1024 * 1024));
    throw new Error(
      `Ukuran file (${(sizeBytes / (1024 * 1024)).toFixed(1)} MB) melebihi batas ${maxMb} MB untuk jenis ${resolvedType}.`
    );
  }

  return { inputType: resolvedType, format, sizeBytes };
}
