import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { parseFile } from "./index.js";

const fixturesDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
  "..",
  "..",
  "fixtures"
);

describe("parsers (all M1 formats)", () => {
  it("parses Markdown preserving headings as outline", async () => {
    const { detected, parsed } = await parseFile(path.join(fixturesDir, "sample-report.md"));
    expect(detected.inputType).toBe("document");
    expect(parsed.kind).toBe("document");
    if (parsed.kind === "document") {
      expect(parsed.outline.map((o) => o.title)).toContain("Laporan Evaluasi Layanan Q1 2026");
      expect(parsed.outline.map((o) => o.title)).toContain("Keputusan Utama");
      expect(parsed.units.length).toBeGreaterThanOrEqual(3);
    }
  });

  it("parses plain TXT document", async () => {
    const { detected, parsed } = await parseFile(path.join(fixturesDir, "sample-report.txt"));
    expect(detected.inputType).toBe("document");
    expect(parsed.kind).toBe("document");
  });

  it("parses multi-page PDF and rejects scanned PDF without text layer", async () => {
    const { parsed } = await parseFile(path.join(fixturesDir, "sample-report.pdf"));
    expect(parsed.kind).toBe("document");
    if (parsed.kind === "document") {
      expect(parsed.units).toHaveLength(2);
      expect(parsed.units[0]?.ref).toMatchObject({ kind: "page", page: 1 });
      expect(parsed.units[1]?.ref).toMatchObject({ kind: "page", page: 2 });
    }

    await expect(parseFile(path.join(fixturesDir, "sample-scan.pdf"))).rejects.toThrow(
      /OCR belum didukung/i
    );
  });

  it("parses DOCX preserving headings", async () => {
    const { parsed } = await parseFile(path.join(fixturesDir, "sample-doc.docx"));
    expect(parsed.kind).toBe("document");
    if (parsed.kind === "document") {
      expect(parsed.outline.map((o) => o.title)).toContain("Laporan Operasional Kuartal 1");
      expect(parsed.fullText).toContain("Rp 120.000.000");
    }
  });

  it("parses PPTX slides AND speaker notes", async () => {
    const { parsed } = await parseFile(path.join(fixturesDir, "sample-slides.pptx"));
    expect(parsed.kind).toBe("document");
    if (parsed.kind === "document") {
      const bodyUnits = parsed.units.filter(
        (u) => u.ref.kind === "slide" && u.ref.part === "body"
      );
      const notesUnits = parsed.units.filter(
        (u) => u.ref.kind === "slide" && u.ref.part === "notes"
      );
      expect(bodyUnits).toHaveLength(2);
      expect(notesUnits).toHaveLength(1);
      expect(notesUnits[0]?.text).toContain("Surabaya");
    }
  });

  it("parses semicolon CSV with localized numbers", async () => {
    const { detected, parsed } = await parseFile(path.join(fixturesDir, "sample-sales.csv"));
    expect(detected.inputType).toBe("data");
    expect(parsed.kind).toBe("data");
    if (parsed.kind === "data") {
      expect(parsed.sheets[0]?.headers).toEqual(["Tanggal", "Produk", "Nilai"]);
      expect(parsed.sheets[0]?.rows).toHaveLength(5);
    }
  });

  it("parses XLSX workbook", async () => {
    const { detected, parsed } = await parseFile(path.join(fixturesDir, "sample-sales.xlsx"));
    expect(detected.inputType).toBe("data");
    expect(parsed.kind).toBe("data");
    if (parsed.kind === "data") {
      expect(parsed.sheets[0]?.name).toBe("Penjualan");
      expect(parsed.sheets[0]?.rows).toHaveLength(7);
    }
  });

  it("parses WhatsApp Android ID, iOS EN, and ZIP exports", async () => {
    const android = await parseFile(path.join(fixturesDir, "whatsapp-android-id.txt"));
    expect(android.detected.inputType).toBe("chat");
    expect(android.parsed.kind).toBe("chat");
    if (android.parsed.kind === "chat") {
      expect(android.parsed.systemMessagesIgnored).toBe(1);
      expect(android.parsed.messages).toHaveLength(5);
      expect(android.parsed.messages[1]?.text).toContain("https://docs.example.com/q1");
    }

    const ios = await parseFile(path.join(fixturesDir, "whatsapp-ios-en.txt"));
    expect(ios.parsed.kind).toBe("chat");
    if (ios.parsed.kind === "chat") {
      expect(ios.parsed.systemMessagesIgnored).toBe(1);
      expect(ios.parsed.messages).toHaveLength(4);
      expect(ios.parsed.messages[2]?.hour).toBe(13);
    }

    const zip = await parseFile(path.join(fixturesDir, "whatsapp-export.zip"));
    expect(zip.parsed.kind).toBe("chat");
    if (zip.parsed.kind === "chat") {
      expect(zip.parsed.messages).toHaveLength(5);
    }
  });
});
