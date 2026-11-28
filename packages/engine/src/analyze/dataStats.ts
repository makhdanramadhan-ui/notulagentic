import type {
  ColumnProfile,
  ColumnType,
  DataProfile,
  MetricEntry,
  OutlierItem,
  SheetProfile,
  SheetTrend,
  TrendPoint
} from "@notulagentic/shared";
import type { ParsedData, ParsedSheet } from "../parsers/types.js";

const ID_MONTHS: Record<string, number> = {
  januari: 1,
  jan: 1,
  februari: 2,
  feb: 2,
  maret: 3,
  mar: 3,
  april: 4,
  apr: 4,
  mei: 5,
  may: 5,
  juni: 6,
  jun: 6,
  juli: 7,
  jul: 7,
  agustus: 8,
  agu: 8,
  agt: 8,
  aug: 8,
  september: 9,
  sep: 9,
  oktober: 10,
  okt: 10,
  oct: 10,
  november: 11,
  nov: 11,
  desember: 12,
  des: 12,
  dec: 12
};

export function parseLocalizedNumber(raw: unknown): number | null {
  if (typeof raw === "number") {
    return Number.isFinite(raw) ? raw : null;
  }
  if (typeof raw !== "string") return null;
  const cleaned = raw
    .trim()
    .replace(/^(?:Rp\.?|IDR|USD|\$)\s*/i, "")
    .replace(/%$/, "")
    .replace(/\s+/g, "");
  if (!cleaned) return null;

  if (/^-?\d{1,3}(?:\.\d{3})+(?:,\d+)?$/.test(cleaned)) {
    const normalized = cleaned.replace(/\./g, "").replace(",", ".");
    const n = Number(normalized);
    return Number.isFinite(n) ? n : null;
  }

  if (/^-?\d+,\d+$/.test(cleaned)) {
    const n = Number(cleaned.replace(",", "."));
    return Number.isFinite(n) ? n : null;
  }

  if (/^-?\d{1,3}(?:,\d{3})+(?:\.\d+)?$/.test(cleaned)) {
    const n = Number(cleaned.replace(/,/g, ""));
    return Number.isFinite(n) ? n : null;
  }

  if (/^-?\d+(?:\.\d+)?$/.test(cleaned)) {
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : null;
  }

  return null;
}

export function parseLocalizedDate(raw: unknown): Date | null {
  if (raw instanceof Date) {
    return Number.isNaN(raw.getTime()) ? null : raw;
  }
  if (typeof raw !== "string") return null;
  const s = raw.trim();
  if (s.length < 6) return null;

  const isoMatch = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T\s].*)?$/);
  if (isoMatch) {
    const d = new Date(Date.UTC(Number(isoMatch[1]), Number(isoMatch[2]) - 1, Number(isoMatch[3])));
    return Number.isNaN(d.getTime()) ? null : d;
  }

  const slashMatch = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/);
  if (slashMatch) {
    const p1 = Number(slashMatch[1]);
    const p2 = Number(slashMatch[2]);
    let y = Number(slashMatch[3]);
    if (y < 100) y += y >= 70 ? 1900 : 2000;
    const day = p2 > 12 ? p2 : p1;
    const month = p2 > 12 ? p1 : p2;
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      const d = new Date(Date.UTC(y, month - 1, day));
      return Number.isNaN(d.getTime()) ? null : d;
    }
  }

  const textMonth = s.match(/^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})$/);
  if (textMonth) {
    const day = Number(textMonth[1]);
    const month = ID_MONTHS[(textMonth[2] ?? "").toLowerCase()];
    const year = Number(textMonth[3]);
    if (month && day >= 1 && day <= 31) {
      const d = new Date(Date.UTC(year, month - 1, day));
      return Number.isNaN(d.getTime()) ? null : d;
    }
  }

  return null;
}

function isBooleanLike(raw: unknown): boolean {
  if (typeof raw === "boolean") return true;
  if (typeof raw !== "string") return false;
  return /^(true|false|ya|tidak|yes|no)$/i.test(raw.trim());
}

function isMissing(raw: unknown): boolean {
  return raw === null || raw === undefined || (typeof raw === "string" && raw.trim() === "");
}

function quantile(sorted: number[], q: number): number {
  if (sorted.length === 0) return 0;
  const pos = (sorted.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  const low = sorted[base] ?? 0;
  const high = sorted[base + 1] ?? low;
  return low + rest * (high - low);
}

function round4(n: number): number {
  return Number(n.toFixed(4));
}

function inferColumnType(values: unknown[]): ColumnType {
  const nonEmpty = values.filter((v) => !isMissing(v));
  if (nonEmpty.length === 0) return "text";

  let numCount = 0;
  let dateCount = 0;
  let boolCount = 0;
  for (const v of nonEmpty) {
    if (parseLocalizedNumber(v) !== null) numCount++;
    if (parseLocalizedDate(v) !== null) dateCount++;
    if (isBooleanLike(v)) boolCount++;
  }

  const threshold = nonEmpty.length * 0.8;
  if (numCount >= threshold) return "number";
  if (dateCount >= threshold) return "date";
  if (boolCount >= threshold) return "boolean";
  return "text";
}

function profileSheet(sheet: ParsedSheet): SheetProfile {
  const rowCount = sheet.rows.length;
  const rowSignatures = new Set<string>();
  let duplicateRows = 0;

  for (const row of sheet.rows) {
    const sig = JSON.stringify(sheet.headers.map((h) => row[h] ?? null));
    if (rowSignatures.has(sig)) duplicateRows++;
    else rowSignatures.add(sig);
  }

  const columns: ColumnProfile[] = [];
  const metrics: MetricEntry[] = [];
  const dateColumns: string[] = [];
  const numericColumns: string[] = [];

  for (const colName of sheet.headers) {
    const values = sheet.rows.map((r) => r[colName]);
    const missing = values.filter(isMissing).length;
    const nonEmpty = values.filter((v) => !isMissing(v));
    const unique = new Set(nonEmpty.map((v) => String(v).trim())).size;
    const inferredType = inferColumnType(values);

    const profile: ColumnProfile = {
      name: colName,
      inferredType,
      count: nonEmpty.length,
      missing,
      unique
    };

    const prefix = `sheet:${sheet.name}/col:${colName}`;

    if (inferredType === "number") {
      numericColumns.push(colName);
      const parsedPairs: Array<{ rowIndex: number; val: number }> = [];
      values.forEach((v, idx) => {
        const n = parseLocalizedNumber(v);
        if (n !== null) parsedPairs.push({ rowIndex: idx + 1, val: n });
      });

      const nums = parsedPairs.map((p) => p.val);
      const sorted = [...nums].sort((a, b) => a - b);
      const sum = nums.reduce((a, b) => a + b, 0);
      const mean = nums.length > 0 ? sum / nums.length : 0;
      const median = quantile(sorted, 0.5);
      const q1 = quantile(sorted, 0.25);
      const q3 = quantile(sorted, 0.75);
      const iqr = q3 - q1;
      const lowBound = q1 - 1.5 * iqr;
      const highBound = q3 + 1.5 * iqr;
      const variance =
        nums.length > 0
          ? nums.reduce((acc, v) => acc + (v - mean) * (v - mean), 0) / nums.length
          : 0;
      const std = Math.sqrt(variance);

      const outliers: OutlierItem[] = [];
      for (const pair of parsedPairs) {
        if (pair.val < lowBound) {
          outliers.push({ rowIndex: pair.rowIndex, value: round4(pair.val), bound: "low" });
        } else if (pair.val > highBound) {
          outliers.push({ rowIndex: pair.rowIndex, value: round4(pair.val), bound: "high" });
        }
      }

      const min = sorted[0] ?? 0;
      const max = sorted[sorted.length - 1] ?? 0;

      profile.numeric = {
        sum: round4(sum),
        mean: round4(mean),
        median: round4(median),
        min: round4(min),
        max: round4(max),
        std: round4(std),
        q1: round4(q1),
        q3: round4(q3),
        outliers: outliers.slice(0, 50)
      };

      metrics.push(
        { metricId: `${prefix}/sum`, label: `${colName} (Total)`, value: round4(sum) },
        { metricId: `${prefix}/mean`, label: `${colName} (Rata-rata)`, value: round4(mean) },
        { metricId: `${prefix}/median`, label: `${colName} (Median)`, value: round4(median) },
        { metricId: `${prefix}/min`, label: `${colName} (Min)`, value: round4(min) },
        { metricId: `${prefix}/max`, label: `${colName} (Maks)`, value: round4(max) },
        { metricId: `${prefix}/outliers`, label: `${colName} (Pencilan IQR)`, value: outliers.length }
      );
    } else if (inferredType === "date") {
      dateColumns.push(colName);
      const dates = nonEmpty
        .map(parseLocalizedDate)
        .filter((d): d is Date => d !== null)
        .sort((a, b) => a.getTime() - b.getTime());
      if (dates.length > 0) {
        const minIso = dates[0]!.toISOString().slice(0, 10);
        const maxIso = dates[dates.length - 1]!.toISOString().slice(0, 10);
        profile.dateRange = { min: minIso, max: maxIso };
        metrics.push({
          metricId: `${prefix}/dateRange`,
          label: `${colName} (Rentang)`,
          value: `${minIso} .. ${maxIso}`
        });
      }
    } else {
      const counts = new Map<string, number>();
      for (const v of nonEmpty) {
        const key = String(v).trim();
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }
      profile.categories = [...counts.entries()]
        .sort((a, b) => (b[1] !== a[1] ? b[1] - a[1] : a[0].localeCompare(b[0])))
        .slice(0, 10)
        .map(([value, count]) => ({ value, count }));
    }

    columns.push(profile);
  }

  const trends: SheetTrend[] = [];
  if (dateColumns.length > 0 && numericColumns.length > 0) {
    const dateCol = dateColumns[0]!;
    const dates = sheet.rows
      .map((r) => parseLocalizedDate(r[dateCol]))
      .filter((d): d is Date => d !== null)
      .sort((a, b) => a.getTime() - b.getTime());

    if (dates.length >= 2) {
      const spanDays =
        (dates[dates.length - 1]!.getTime() - dates[0]!.getTime()) / (1000 * 60 * 60 * 24);
      const granularity: "day" | "month" = spanDays < 62 ? "day" : "month";

      for (const valueCol of numericColumns.slice(0, 3)) {
        const buckets = new Map<string, number>();
        for (const row of sheet.rows) {
          const d = parseLocalizedDate(row[dateCol]);
          const n = parseLocalizedNumber(row[valueCol]);
          if (!d || n === null) continue;
          const period =
            granularity === "day" ? d.toISOString().slice(0, 10) : d.toISOString().slice(0, 7);
          buckets.set(period, (buckets.get(period) ?? 0) + n);
        }

        const sortedPeriods = [...buckets.keys()].sort();
        const points: TrendPoint[] = [];
        let prevVal: number | null = null;

        for (const period of sortedPeriods) {
          const val = round4(buckets.get(period) ?? 0);
          const delta = prevVal !== null ? round4(val - prevVal) : null;
          const deltaPct =
            prevVal !== null && prevVal !== 0 ? round4(((val - prevVal) / Math.abs(prevVal)) * 100) : null;
          const metricId = `sheet:${sheet.name}/col:${valueCol}/trend/${period}`;
          points.push({ period, value: val, delta, deltaPct, metricId });
          metrics.push({
            metricId,
            label: `${valueCol} (${period})`,
            value: val
          });
          prevVal = val;
        }

        if (points.length > 0) {
          trends.push({ dateColumn: dateCol, valueColumn: valueCol, granularity, points });
        }
      }
    }
  }

  return {
    name: sheet.name,
    rowCount,
    columnCount: sheet.headers.length,
    duplicateRows,
    columns,
    trends,
    metrics
  };
}

export function analyzeData(parsed: ParsedData): DataProfile {
  return {
    sheets: parsed.sheets.map(profileSheet)
  };
}
