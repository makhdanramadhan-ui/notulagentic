import type { ChatStats, Point, Task, UnansweredQuestion } from "@notulagentic/shared";
import type { ParsedChat, ParsedUnit } from "../parsers/types.js";
import { extractDeterministicCandidates } from "./tasks.js";

const URL_REGEX = /https?:\/\/[^\s<>()]+/gi;
const MENTION_REGEX = /@([A-Za-z0-9_.-]{2,32})/g;
const FILE_REGEX = /\b([\w.-]+\.(?:pdf|docx?|pptx?|xlsx?|csv|zip|png|jpe?g|mp4|mp3|m4a))\b/gi;

export interface ChatAnalysisResult {
  chatStats: ChatStats;
  tasks: Task[];
  decisions: Point[];
}

export function analyzeChat(
  parsed: ParsedChat,
  options: { unansweredWindowMinutes?: number } = {}
): ChatAnalysisResult {
  const windowMs = (options.unansweredWindowMinutes ?? 120) * 60 * 1000;
  const authorCounts = new Map<string, number>();
  const hourCounts = new Map<number, number>();
  const dayCounts = new Map<string, number>();
  const mentionCounts = new Map<string, number>();
  const sharedLinks: ChatStats["sharedLinks"] = [];
  const sharedFiles: ChatStats["sharedFiles"] = [];
  const unansweredQuestions: UnansweredQuestion[] = [];

  const timestamps: string[] = [];

  for (let i = 0; i < parsed.messages.length; i++) {
    const msg = parsed.messages[i]!;
    authorCounts.set(msg.author, (authorCounts.get(msg.author) ?? 0) + 1);

    if (msg.hour !== null) {
      hourCounts.set(msg.hour, (hourCounts.get(msg.hour) ?? 0) + 1);
    }
    if (msg.dayKey) {
      dayCounts.set(msg.dayKey, (dayCounts.get(msg.dayKey) ?? 0) + 1);
    }
    if (msg.timestampIso) {
      timestamps.push(msg.timestampIso);
    }

    URL_REGEX.lastIndex = 0;
    let urlMatch: RegExpExecArray | null;
    while ((urlMatch = URL_REGEX.exec(msg.text)) !== null) {
      sharedLinks.push({ url: urlMatch[0], author: msg.author, line: msg.line });
    }

    FILE_REGEX.lastIndex = 0;
    let fileMatch: RegExpExecArray | null;
    while ((fileMatch = FILE_REGEX.exec(msg.text)) !== null) {
      sharedFiles.push({ name: fileMatch[1]!, author: msg.author, line: msg.line });
    }

    MENTION_REGEX.lastIndex = 0;
    let mentionMatch: RegExpExecArray | null;
    while ((mentionMatch = MENTION_REGEX.exec(msg.text)) !== null) {
      const target = `@${mentionMatch[1]}`;
      mentionCounts.set(target, (mentionCounts.get(target) ?? 0) + 1);
    }

    if (msg.text.trim().endsWith("?")) {
      const msgTime = msg.timestampIso ? Date.parse(msg.timestampIso) : null;
      let replied = false;
      for (let j = i + 1; j < parsed.messages.length; j++) {
        const next = parsed.messages[j]!;
        if (next.author === msg.author) continue;
        if (msgTime !== null && next.timestampIso) {
          const diff = Date.parse(next.timestampIso) - msgTime;
          if (diff > windowMs) break;
          if (diff >= 0) {
            replied = true;
            break;
          }
        } else {
          replied = true;
          break;
        }
      }
      if (!replied) {
        unansweredQuestions.push({
          line: msg.line,
          author: msg.author,
          at: msg.timestampIso ?? msg.timestampRaw,
          text: msg.text.slice(0, 240)
        });
      }
    }
  }

  timestamps.sort();
  const dateRange =
    timestamps.length > 0
      ? { start: timestamps[0]!, end: timestamps[timestamps.length - 1]! }
      : null;

  const messagesByAuthor = [...authorCounts.entries()]
    .sort((a, b) => (b[1] !== a[1] ? b[1] - a[1] : a[0].localeCompare(b[0])))
    .map(([author, count]) => ({ author, count }));

  let busiestHour: number | null = null;
  let maxHourCount = -1;
  for (const [hour, count] of hourCounts.entries()) {
    if (count > maxHourCount || (count === maxHourCount && (busiestHour === null || hour < busiestHour))) {
      maxHourCount = count;
      busiestHour = hour;
    }
  }

  let busiestDay: string | null = null;
  let maxDayCount = -1;
  for (const [day, count] of dayCounts.entries()) {
    if (count > maxDayCount || (count === maxDayCount && (busiestDay === null || day < busiestDay))) {
      maxDayCount = count;
      busiestDay = day;
    }
  }

  const mentions = [...mentionCounts.entries()]
    .sort((a, b) => (b[1] !== a[1] ? b[1] - a[1] : a[0].localeCompare(b[0])))
    .map(([target, count]) => ({ target, count }));

  const units: ParsedUnit[] = parsed.messages.map((m) => ({
    id: `c${m.line}`,
    text: m.text,
    ref: {
      kind: "chat",
      line: m.line,
      author: m.author,
      at: m.timestampIso ?? m.timestampRaw,
      quote: m.text.slice(0, 220)
    }
  }));

  const { tasks, decisions } = extractDeterministicCandidates(units);

  return {
    chatStats: {
      totalMessages: parsed.messages.length,
      systemMessagesIgnored: parsed.systemMessagesIgnored,
      dateRange,
      messagesByAuthor,
      busiestHour,
      busiestDay,
      sharedLinks,
      sharedFiles,
      mentions,
      unansweredQuestions
    },
    tasks,
    decisions
  };
}
