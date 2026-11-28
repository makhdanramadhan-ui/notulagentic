import { readFileSync } from "node:fs";
import path from "node:path";
import Papa from "papaparse";
import type { ParsedData } from "./types.js";

const MAX_DATA_ROWS = 1_000_000;

function detectDelimiter(sample: string): string {
  const firstLines = sample.split(/\r?\n/).slice(0, 5).join("\n");
  const counts: Record<string, number> = {
    ",": (firstLines.match(/,/g) ?? []).length,
    ";": (firstLines.match(/;/g) ?? []).length,
    "\t": (firstLines.match(/\t/g) ?? []).length
  };
  let best = ",";
  let max = -1;
  for (const [delim, count] of Object.entries(counts)) {
    if (count > max) {
      max = count;
      best = delim;
    }
  }
  return best;
}

export function parseCsvFile(filePath: string): ParsedData {
  const raw = readFileSync(filePath, "utf8").replace(/^\uFEFF/, "");
  const delimiter = detectDelimiter(raw);
  const parsed = Papa.parse<Record<string, unknown>>(raw, {
    header: true,
    delimiter,
    skipEmptyLines: "greedy",
    transformHeader: (h) => h.trim()
  });

  if (parsed.data.length > MAX_DATA_ROWS) {
    throw new Error(
      `Jumlah baris CSV (${parsed.data.length}) melebihi batas ${MAX_DATA_ROWS} baris.`
    );
  }

  const headers = (parsed.meta.fields ?? []).filter((h) => h.length > 0);
  const warnings = parsed.errors.slice(0, 5).map((e) => `Baris ${e.row ?? "?"}: ${e.message}`);

  return {
    kind: "data",
    format: "csv",
    sheets: [
      {
        name: path.basename(filePath, path.extname(filePath)) || "Sheet1",
        headers,
        rows: parsed.data
      }
    ],
    warnings
  };
}
