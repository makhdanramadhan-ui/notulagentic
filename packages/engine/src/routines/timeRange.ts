import { Cron } from "croner";
import type { BlockInstance, TimeRange } from "@notulagentic/shared";

export interface ResolvedRange {
  start: Date;
  end: Date;
}

const DAY_TO_CRON: Record<string, number> = {
  sunday: 0,
  monday: 1,
  tuesday: 2,
  wednesday: 3,
  thursday: 4,
  friday: 5,
  saturday: 6
};

export function isValidTimezone(tz: string): boolean {
  try {
    Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

function getTzParts(date: Date, timeZone: string): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  weekday: number;
} {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    weekday: "short",
    hour12: false
  });
  const parts = fmt.formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "0";
  const wdMap: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6
  };
  const hourNum = Number.parseInt(get("hour"), 10);
  return {
    year: Number.parseInt(get("year"), 10),
    month: Number.parseInt(get("month"), 10),
    day: Number.parseInt(get("day"), 10),
    hour: hourNum === 24 ? 0 : hourNum,
    minute: Number.parseInt(get("minute"), 10),
    second: Number.parseInt(get("second"), 10),
    weekday: wdMap[get("weekday")] ?? 0
  };
}

function makeDateInTz(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  timeZone: string
): Date {
  const approxUtc = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
  const approxDate = new Date(approxUtc);
  const actual = getTzParts(approxDate, timeZone);
  const actualUtc = Date.UTC(
    actual.year,
    actual.month - 1,
    actual.day,
    actual.hour,
    actual.minute,
    0,
    0
  );
  const offsetMs = actualUtc - approxUtc;
  return new Date(approxUtc - offsetMs);
}

export function resolveTimeRange(
  range: TimeRange,
  anchor: Date,
  timeZone: string,
  lastRunAt?: Date | null
): ResolvedRange {
  const tz = isValidTimezone(timeZone) ? timeZone : "UTC";
  const p = getTzParts(anchor, tz);

  switch (range.kind) {
    case "since_last_run": {
      const start = lastRunAt ?? new Date(anchor.getTime() - 24 * 60 * 60 * 1000);
      return { start, end: anchor };
    }
    case "last_n_hours": {
      return {
        start: new Date(anchor.getTime() - range.hours * 60 * 60 * 1000),
        end: anchor
      };
    }
    case "custom_relative": {
      return {
        start: new Date(anchor.getTime() + range.startOffsetMinutes * 60 * 1000),
        end: new Date(anchor.getTime() + range.endOffsetMinutes * 60 * 1000)
      };
    }
    case "previous_day": {
      const [sh, sm] = (range.startTime ?? "00:00").split(":").map((n) => Number.parseInt(n, 10) || 0);
      const [eh, em] = (range.endTime ?? "23:59").split(":").map((n) => Number.parseInt(n, 10) || 0);
      const prev = new Date(Date.UTC(p.year, p.month - 1, p.day - 1));
      const py = prev.getUTCFullYear();
      const pm = prev.getUTCMonth() + 1;
      const pd = prev.getUTCDate();
      const start = makeDateInTz(py, pm, pd, sh ?? 0, sm ?? 0, tz);
      const endBase = makeDateInTz(py, pm, pd, eh ?? 23, em ?? 59, tz);
      const end = range.endTime ? endBase : new Date(endBase.getTime() + 59_999);
      return { start, end };
    }
    case "previous_week": {
      const startDay = range.weekStartsOn === "sunday" ? 0 : 1;
      const diffToCurrentWeekStart = (p.weekday - startDay + 7) % 7;
      const curWeekStartUtc = new Date(Date.UTC(p.year, p.month - 1, p.day - diffToCurrentWeekStart));
      const prevWeekStartUtc = new Date(curWeekStartUtc.getTime() - 7 * 86_400_000);
      const start = makeDateInTz(
        prevWeekStartUtc.getUTCFullYear(),
        prevWeekStartUtc.getUTCMonth() + 1,
        prevWeekStartUtc.getUTCDate(),
        0,
        0,
        tz
      );
      const end = new Date(
        makeDateInTz(
          curWeekStartUtc.getUTCFullYear(),
          curWeekStartUtc.getUTCMonth() + 1,
          curWeekStartUtc.getUTCDate(),
          0,
          0,
          tz
        ).getTime() - 1
      );
      return { start, end };
    }
    case "previous_month": {
      const prevMonthYear = p.month === 1 ? p.year - 1 : p.year;
      const prevMonth = p.month === 1 ? 12 : p.month - 1;
      const start = makeDateInTz(prevMonthYear, prevMonth, 1, 0, 0, tz);
      const end = new Date(makeDateInTz(p.year, p.month, 1, 0, 0, tz).getTime() - 1);
      return { start, end };
    }
  }
}

export function triggerToCronExpression(trigger: BlockInstance): string | null {
  if (trigger.block === "trigger.manual") return null;
  if (trigger.block === "trigger.folder" || trigger.block === "trigger.email") {
    const mins = Math.max(5, Number(trigger.params.pollMinutes ?? 15));
    return `*/${mins} * * * *`;
  }
  if (trigger.block !== "trigger.schedule") return null;

  const freq = String(trigger.params.frequency ?? "daily");
  const timeStr = String(trigger.params.time ?? "08:00");
  const [hourStr, minStr] = timeStr.split(":");
  const hour = Number.parseInt(hourStr ?? "8", 10) || 0;
  const minute = Number.parseInt(minStr ?? "0", 10) || 0;

  if (freq === "interval") {
    const mins = Math.max(15, Number(trigger.params.intervalMinutes ?? 15));
    if (mins < 60) return `*/${mins} * * * *`;
    const hrs = Math.max(1, Math.round(mins / 60));
    return `0 */${hrs} * * *`;
  }
  if (freq === "weekly") {
    const days = Array.isArray(trigger.params.daysOfWeek) && trigger.params.daysOfWeek.length > 0
      ? trigger.params.daysOfWeek
      : ["monday"];
    const nums = days
      .map((d) => DAY_TO_CRON[String(d).toLowerCase()])
      .filter((n): n is number => typeof n === "number");
    return `${minute} ${hour} * * ${nums.length > 0 ? nums.join(",") : "1"}`;
  }
  if (freq === "monthly") {
    const dom = Math.min(31, Math.max(1, Number(trigger.params.dayOfMonth ?? 1)));
    return `${minute} ${hour} ${dom} * *`;
  }
  return `${minute} ${hour} * * *`;
}

export function computeNextRunAt(
  trigger: BlockInstance,
  timezone: string,
  fromDate: Date = new Date()
): string | null {
  const expr = triggerToCronExpression(trigger);
  if (!expr) return null;
  const tz = isValidTimezone(timezone) ? timezone : "UTC";
  const job = new Cron(expr, { timezone: tz });
  const next = job.nextRun(fromDate);
  return next ? next.toISOString() : null;
}

export function computeMissedRuns(
  trigger: BlockInstance,
  timezone: string,
  sinceDate: Date,
  nowDate: Date = new Date(),
  maxCount = 10
): string[] {
  const expr = triggerToCronExpression(trigger);
  if (!expr) return [];
  const tz = isValidTimezone(timezone) ? timezone : "UTC";
  const job = new Cron(expr, { timezone: tz });
  const missed: string[] = [];
  let cursor = sinceDate;
  while (missed.length < maxCount) {
    const next = job.nextRun(cursor);
    if (!next || next.getTime() > nowDate.getTime()) break;
    missed.push(next.toISOString());
    cursor = new Date(next.getTime() + 1000);
  }
  return missed;
}
