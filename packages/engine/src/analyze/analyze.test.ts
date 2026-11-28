import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { parseFile } from "../parsers/index.js";
import {
  analyzeChat,
  analyzeData,
  extractDeterministicCandidates,
  extractEntities,
  parseLocalizedNumber,
  runTextRank,
  splitSentences
} from "./index.js";

const fixturesDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
  "..",
  "..",
  "fixtures"
);

describe("deterministic analysis (M1)", () => {
  it("handles ID/EN abbreviations in sentence splitting and produces deterministic TextRank", async () => {
    const sents = splitSentences(
      "Bpk. Andi dan Ibu Sari meninjau proyek, dll. Total biaya Rp 50 juta sudah disetujui."
    );
    expect(sents).toHaveLength(2);

    const { parsed } = await parseFile(path.join(fixturesDir, "sample-report.md"));
    if (parsed.kind !== "document") throw new Error("Expected document");

    const run1 = runTextRank(parsed.units);
    const run2 = runTextRank(parsed.units);
    expect(run1).toEqual(run2);
    expect(run1.extractive.length).toBeGreaterThan(0);
    expect(run1.keywords.length).toBeGreaterThan(0);

    const entities = extractEntities(parsed.units);
    expect(entities.some((e) => e.type === "money")).toBe(true);
    expect(entities.some((e) => e.type === "percent")).toBe(true);
    expect(entities.some((e) => e.type === "email")).toBe(true);
    expect(entities.some((e) => e.type === "phone")).toBe(true);

    const { tasks, decisions } = extractDeterministicCandidates(parsed.units);
    expect(tasks.length).toBeGreaterThanOrEqual(2);
    expect(decisions.length).toBeGreaterThanOrEqual(1);
  });

  it("computes exact statistics, IQR outliers, duplicates, and trends for XLSX and CSV", async () => {
    expect(parseLocalizedNumber("1.234,56")).toBe(1234.56);
    expect(parseLocalizedNumber("1,234.56")).toBe(1234.56);
    expect(parseLocalizedNumber("Rp 120.000")).toBe(120000);

    const xlsx = await parseFile(path.join(fixturesDir, "sample-sales.xlsx"));
    if (xlsx.parsed.kind !== "data") throw new Error("Expected data");
    const profile = analyzeData(xlsx.parsed);
    const sheet = profile.sheets[0]!;
    expect(sheet.rowCount).toBe(7);

    const totalCol = sheet.columns.find((c) => c.name === "Total")!;
    expect(totalCol.inferredType).toBe("number");
    expect(totalCol.numeric?.sum).toBe(1590);
    expect(totalCol.numeric?.min).toBe(100);
    expect(totalCol.numeric?.max).toBe(900);
    expect(totalCol.numeric?.outliers.some((o) => o.value === 900 && o.bound === "high")).toBe(
      true
    );

    const trend = sheet.trends[0]!;
    expect(trend.granularity).toBe("month");
    expect(trend.points.map((p) => p.period)).toEqual(["2026-01", "2026-02", "2026-03"]);
    expect(trend.points[0]?.value).toBe(220);
    expect(trend.points[1]?.value).toBe(240);
    expect(trend.points[1]?.delta).toBe(20);
    expect(sheet.metrics.some((m) => m.metricId === "sheet:Penjualan/col:Total/sum")).toBe(true);

    const csv = await parseFile(path.join(fixturesDir, "sample-sales.csv"));
    if (csv.parsed.kind !== "data") throw new Error("Expected data");
    const csvProfile = analyzeData(csv.parsed);
    expect(csvProfile.sheets[0]?.duplicateRows).toBe(1);
    expect(csvProfile.sheets[0]?.trends[0]?.granularity).toBe("day");
  });

  it("analyzes WhatsApp chat stats, unanswered questions, links, files, and candidates", async () => {
    const wa = await parseFile(path.join(fixturesDir, "whatsapp-android-id.txt"));
    if (wa.parsed.kind !== "chat") throw new Error("Expected chat");

    const res = analyzeChat(wa.parsed);
    expect(res.chatStats.totalMessages).toBe(5);
    expect(res.chatStats.systemMessagesIgnored).toBe(1);
    expect(res.chatStats.sharedLinks).toHaveLength(1);
    expect(res.chatStats.sharedFiles[0]?.name).toBe("rekap_q1.xlsx");
    expect(res.chatStats.mentions[0]?.target).toBe("@rina");
    expect(res.chatStats.unansweredQuestions).toHaveLength(1);
    expect(res.chatStats.unansweredQuestions[0]?.author).toBe("Andi");
    expect(res.tasks.length).toBeGreaterThanOrEqual(1);
    expect(res.decisions.length).toBeGreaterThanOrEqual(1);
  });
});
