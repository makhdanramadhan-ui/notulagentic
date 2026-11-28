import type { InputType, OutlineItem, SourceRef } from "@notulagentic/shared";

export interface ParsedUnit {
  id: string;
  text: string;
  ref: SourceRef;
}

export interface ParsedDocument {
  kind: "document";
  format: "pdf" | "docx" | "pptx" | "txt" | "md";
  units: ParsedUnit[];
  outline: OutlineItem[];
  fullText: string;
  warnings: string[];
}

export interface ParsedSheet {
  name: string;
  headers: string[];
  rows: Record<string, unknown>[];
}

export interface ParsedData {
  kind: "data";
  format: "csv" | "xlsx";
  sheets: ParsedSheet[];
  warnings: string[];
}

export interface ParsedChatMessage {
  line: number;
  timestampRaw: string;
  timestampIso: string | null;
  hour: number | null;
  dayKey: string | null;
  author: string;
  text: string;
}

export interface ParsedChat {
  kind: "chat";
  format: "whatsapp-txt" | "whatsapp-zip";
  messages: ParsedChatMessage[];
  systemMessagesIgnored: number;
  warnings: string[];
}

export type ParsedInput = ParsedDocument | ParsedData | ParsedChat;

export interface DetectedFile {
  inputType: InputType;
  format: string;
  sizeBytes: number;
}
