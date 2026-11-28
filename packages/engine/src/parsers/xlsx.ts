import ExcelJS from "exceljs";
import type { ParsedData, ParsedSheet } from "./types.js";

const MAX_DATA_ROWS = 1_000_000;

function unwrapCellValue(val: ExcelJS.CellValue): unknown {
  if (val === null || val === undefined) return null;
  if (val instanceof Date) return val.toISOString();
  if (typeof val === "object") {
    if ("result" in val && val.result !== undefined) {
      return unwrapCellValue(val.result as ExcelJS.CellValue);
    }
    if ("richText" in val && Array.isArray(val.richText)) {
      return val.richText.map((part) => part.text).join("");
    }
    if ("text" in val && typeof val.text === "string") {
      return val.text;
    }
    if ("error" in val) {
      return null;
    }
  }
  return val;
}

export async function parseXlsxFile(filePath: string): Promise<ParsedData> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(filePath);

  const sheets: ParsedSheet[] = [];
  let totalRows = 0;

  for (const worksheet of workbook.worksheets) {
    const headers: string[] = [];
    const rows: Record<string, unknown>[] = [];

    worksheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
      const rawValues = Array.isArray(row.values) ? row.values.slice(1) : [];
      if (rowNumber === 1) {
        rawValues.forEach((cell, idx) => {
          const text = String(unwrapCellValue(cell as ExcelJS.CellValue) ?? "").trim();
          headers.push(text || `Column_${idx + 1}`);
        });
        return;
      }

      totalRows++;
      if (totalRows > MAX_DATA_ROWS) {
        throw new Error(`Jumlah baris XLSX melebihi batas ${MAX_DATA_ROWS} baris.`);
      }

      const record: Record<string, unknown> = {};
      headers.forEach((header, idx) => {
        record[header] = unwrapCellValue((rawValues[idx] as ExcelJS.CellValue) ?? null);
      });
      rows.push(record);
    });

    if (headers.length > 0) {
      sheets.push({
        name: worksheet.name,
        headers,
        rows
      });
    }
  }

  return {
    kind: "data",
    format: "xlsx",
    sheets,
    warnings: []
  };
}
