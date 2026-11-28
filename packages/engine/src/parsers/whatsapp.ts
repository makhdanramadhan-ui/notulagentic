import { readFileSync } from "node:fs";
import path from "node:path";
import JSZip from "jszip";
import type { ParsedChat, ParsedChatMessage } from "./types.js";

const SYSTEM_MESSAGE_PATTERNS: RegExp[] = [
  /pesan dan panggilan terenkripsi/i,
  /messages and calls are end-to-end encrypted/i,
  /membuat grup/i,
  /created group/i,
  /menambahkan /i,
  /added /i,
  /keluar$/i,
  /left$/i,
  /mengubah subjek/i,
  /changed the subject/i,
  /mengubah deskripsi grup/i,
  /changed the group description/i,
  /kode keamanan .* berubah/i,
  /security code changed/i
];

const HEADER_REGEX =
  /^[\u200e\u200f]?\[?(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4}),?\s+(\d{1,2})[.:](\d{2})(?:[.:](\d{2}))?(?:\s?(AM|PM|am|pm))?\]?\s*(?:-\s*)?(.*)$/;

function normalizeYear(rawYear: string): number {
  const n = Number(rawYear);
  if (rawYear.length === 2) {
    return n >= 70 ? 1900 + n : 2000 + n;
  }
  return n;
}

function parseTimestamp(
  p1: number,
  p2: number,
  year: number,
  hourRaw: number,
  minute: number,
  second: number,
  meridiem?: string
): { iso: string | null; hour: number; dayKey: string | null } {
  let hour = hourRaw;
  if (meridiem) {
    const upper = meridiem.toUpperCase();
    if (upper === "PM" && hour < 12) hour += 12;
    if (upper === "AM" && hour === 12) hour = 0;
  }

  let day = p1;
  let month = p2;
  if (p2 > 12 && p1 <= 12) {
    month = p1;
    day = p2;
  }

  if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59) {
    return { iso: null, hour: Math.min(Math.max(hour, 0), 23), dayKey: null };
  }

  const mm = String(month).padStart(2, "0");
  const dd = String(day).padStart(2, "0");
  const hh = String(hour).padStart(2, "0");
  const mi = String(minute).padStart(2, "0");
  const ss = String(second).padStart(2, "0");
  const dayKey = `${year}-${mm}-${dd}`;
  return {
    iso: `${dayKey}T${hh}:${mi}:${ss}.000Z`,
    hour,
    dayKey
  };
}

function isSystemText(text: string): boolean {
  const cleaned = text.replace(/^[\u200e\u200f]+/, "").trim();
  return SYSTEM_MESSAGE_PATTERNS.some((re) => re.test(cleaned));
}

export function parseWhatsAppText(raw: string, format: "whatsapp-txt" | "whatsapp-zip"): ParsedChat {
  const lines = raw.replace(/^\uFEFF/, "").split(/\r?\n/);
  const messages: ParsedChatMessage[] = [];
  let systemMessagesIgnored = 0;

  for (let i = 0; i < lines.length; i++) {
    const lineNum = i + 1;
    const rawLine = lines[i] ?? "";
    const trimmed = rawLine.replace(/^[\u200e\u200f]+/, "");
    if (!trimmed.trim()) continue;

    const match = trimmed.match(HEADER_REGEX);
    if (match) {
      const p1 = Number(match[1]);
      const p2 = Number(match[2]);
      const year = normalizeYear(match[3] ?? "2026");
      const hourRaw = Number(match[4]);
      const minute = Number(match[5]);
      const second = match[6] ? Number(match[6]) : 0;
      const meridiem = match[7];
      const remainder = (match[8] ?? "").trim();

      const colonIdx = remainder.indexOf(":");
      if (colonIdx === -1) {
        systemMessagesIgnored++;
        continue;
      }

      const author = remainder.slice(0, colonIdx).replace(/^[\u200e\u200f]+/, "").trim();
      const text = remainder.slice(colonIdx + 1).replace(/^[\u200e\u200f]+/, "").trim();

      if (!author || isSystemText(remainder) || isSystemText(text)) {
        systemMessagesIgnored++;
        continue;
      }

      const ts = parseTimestamp(p1, p2, year, hourRaw, minute, second, meridiem);
      messages.push({
        line: lineNum,
        timestampRaw: `${match[1]}/${match[2]}/${match[3]} ${match[4]}:${match[5]}${meridiem ? " " + meridiem : ""}`,
        timestampIso: ts.iso,
        hour: ts.hour,
        dayKey: ts.dayKey,
        author,
        text
      });
    } else if (messages.length > 0) {
      const prev = messages[messages.length - 1];
      if (prev) {
        prev.text = `${prev.text}\n${trimmed}`;
      }
    }
  }

  const warnings: string[] = [];
  if (messages.length === 0) {
    warnings.push(
      "Format ekspor WhatsApp tidak dikenali atau tidak berisi pesan. Pastikan file berupa ekspor chat .txt/.zip resmi WhatsApp."
    );
  }

  return {
    kind: "chat",
    format,
    messages,
    systemMessagesIgnored,
    warnings
  };
}

export async function parseWhatsAppFile(filePath: string): Promise<ParsedChat> {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === ".zip") {
    const zip = await JSZip.loadAsync(readFileSync(filePath));
    const txtEntry = Object.values(zip.files).find(
      (f) => !f.dir && f.name.toLowerCase().endsWith(".txt")
    );
    if (!txtEntry) {
      throw new Error("Arsip ZIP tidak berisi file chat .txt.");
    }
    const content = await txtEntry.async("string");
    return parseWhatsAppText(content, "whatsapp-zip");
  }

  const content = readFileSync(filePath, "utf8");
  return parseWhatsAppText(content, "whatsapp-txt");
}
