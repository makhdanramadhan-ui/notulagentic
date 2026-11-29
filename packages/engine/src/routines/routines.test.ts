import { describe, expect, it } from "vitest";
import type { ConnectionRecord, ProviderProfile, RoutinePlan, VerifiedRecipient } from "@notulagentic/shared";
import { EngineStore } from "../store/database.js";
import { RoutineStore } from "../store/routineStore.js";
import { compileRoutinePlan } from "./compile.js";
import { buildPermissionCard } from "./permissions.js";
import { computeMissedRuns, computeNextRunAt, resolveTimeRange } from "./timeRange.js";
import { validateRoutinePlan } from "./validate.js";

const mockConnections: ConnectionRecord[] = [
  {
    id: "conn_email_1",
    kind: "email",
    label: "Gmail Utama",
    config: { email: "kamu@gmail.com", imapHost: "imap.gmail.com" },
    status: "ok",
    createdAt: "2026-11-28T00:00:00Z",
    updatedAt: "2026-11-28T00:00:00Z"
  },
  {
    id: "conn_tg_1",
    kind: "telegram",
    label: "Bot Tim",
    config: { botUsername: "notul_bot" },
    status: "ok",
    createdAt: "2026-11-28T00:00:00Z",
    updatedAt: "2026-11-28T00:00:00Z"
  },
  {
    id: "conn_folder_1",
    kind: "folder",
    label: "Folder Laporan",
    config: { path: "D:\\Laporan" },
    status: "ok",
    createdAt: "2026-11-28T00:00:00Z",
    updatedAt: "2026-11-28T00:00:00Z"
  }
];

const mockRecipients: VerifiedRecipient[] = [
  {
    id: "vr1",
    connectionId: "conn_tg_1",
    kind: "telegram_chat",
    address: "verified_chat_1",
    displayName: "Akhdan",
    verifiedAt: "2026-11-28T00:00:00Z"
  },
  {
    id: "vr2",
    connectionId: "conn_email_1",
    kind: "email",
    address: "kamu@gmail.com",
    displayName: "Kamu",
    verifiedAt: "2026-11-28T00:00:00Z"
  }
];

const mockProviders: ProviderProfile[] = [
  {
    id: "prov_groq",
    preset: "groq",
    label: "Groq",
    baseUrl: "https://api.groq.com/openai/v1",
    defaultModel: "llama-3.3-70b-versatile",
    supportsJsonMode: true,
    supportsTranscription: false
  }
];

const sampleInvoicePlan: RoutinePlan = {
  schemaVersion: 1,
  name: "Rekap invoice mingguan",
  description: "Jumlahkan invoice PDF minggu lalu dan kirim peringatan bila > 10 juta.",
  timezone: "Asia/Jakarta",
  trigger: {
    id: "t1",
    block: "trigger.schedule",
    params: {
      frequency: "weekly",
      daysOfWeek: ["monday"],
      time: "07:00",
      timezone: "Asia/Jakarta"
    }
  },
  steps: [
    {
      id: "s1",
      block: "source.email",
      params: {
        connectionId: "conn_email_1",
        mailbox: "INBOX",
        range: { kind: "previous_week", weekStartsOn: "monday" },
        attachmentTypes: ["pdf"],
        includeBody: false,
        maxItems: 50
      }
    },
    {
      id: "s2",
      block: "filter.match",
      params: { field: "fileName", operator: "contains", value: "invoice", caseSensitive: false }
    },
    { id: "s3", block: "logic.skip_if_empty", params: {} },
    { id: "s4", block: "process.extract_amounts", params: { currency: "IDR" } },
    { id: "s5", block: "logic.compute", params: { metric: "sum_amounts" } },
    {
      id: "s6",
      block: "logic.if",
      params: {
        operator: ">",
        threshold: 10000000,
        then: [
          {
            id: "s6a",
            block: "output.telegram",
            params: { connectionId: "conn_tg_1", chatId: "verified_chat_1", format: "short" }
          }
        ],
        else: []
      }
    },
    { id: "s7", block: "output.history", params: {} }
  ],
  missedRunPolicy: "ask"
};

describe("R1: RoutinePlan validator, compiler, timeRange, permissions, and store", () => {
  const ctx = {
    connections: mockConnections,
    verifiedRecipients: mockRecipients,
    allowedFolders: [{ id: "af1", path: "D:\\Laporan", createdAt: "2026-11-28T00:00:00Z" }],
    providers: mockProviders,
    globalLlmEnabled: true
  };

  it("accepts a valid multi-block RoutinePlan with logic.if", () => {
    const res = validateRoutinePlan(sampleInvoicePlan, ctx);
    expect(res.valid).toBe(true);
    expect(res.issues).toHaveLength(0);
  });

  it("returns all validation errors at once (unknown block, unverified recipient, missing history, invalid tz)", () => {
    const badPlan = {
      ...sampleInvoicePlan,
      timezone: "Invalid/Zone",
      steps: [
        { id: "s1", block: "source.unknown_block", params: {} },
        {
          id: "s2",
          block: "output.telegram",
          params: { connectionId: "conn_tg_1", chatId: "unverified_999", format: "short" }
        }
      ]
    };
    const res = validateRoutinePlan(badPlan, ctx);
    expect(res.valid).toBe(false);
    const codes = new Set(res.issues.map((i) => i.code));
    expect(codes.has("invalid_timezone")).toBe(true);
    expect(codes.has("unknown_block")).toBe(true);
    expect(codes.has("unverified_recipient")).toBe(true);
    expect(codes.has("missing_source")).toBe(true);
    expect(codes.has("missing_output_history")).toBe(true);
  });

  it("compiles RoutinePlan into a scheduled n8n workflow that starts the routine run in the Engine", () => {
    const wf = compileRoutinePlan("rt_inv_1", sampleInvoicePlan);
    expect(wf.id).toBe("na-routine-rt_inv_1");
    expect(wf.settings.timezone).toBe("Asia/Jakarta");
    expect(wf.settings.errorWorkflow).toBe("na-error-v1");
    const trigger = wf.nodes.find((n) => n.type === "n8n-nodes-base.scheduleTrigger");
    const run = wf.nodes.find((n) => n.type === "n8n-nodes-base.httpRequest");
    expect(run).toMatchObject({
      parameters: { url: expect.stringContaining("/routine-steps/start") },
      notes: expect.stringContaining("Jika ya:")
    });
    expect(wf.connections[String(trigger?.name)]?.main[0]?.[0]?.node).toBe(run?.name);
    expect(wf.hash).toMatch(/^[a-f0-9]{64}$/);
  });

  it("resolves TimeRange across midnight, previous_month, and calculates missed runs via croner", () => {
    const anchor = new Date("2026-03-01T00:00:00+07:00");
    const custom = resolveTimeRange(
      { kind: "custom_relative", startOffsetMinutes: -18 * 60, endOffsetMinutes: 0 },
      anchor,
      "Asia/Jakarta"
    );
    expect(custom.end.getTime() - custom.start.getTime()).toBe(18 * 3600 * 1000);

    const prevMonth = resolveTimeRange({ kind: "previous_month" }, anchor, "Asia/Jakarta");
    expect(prevMonth.start.toISOString()).toBe("2026-01-31T17:00:00.000Z");

    const next = computeNextRunAt(sampleInvoicePlan.trigger, "Asia/Jakarta", anchor);
    expect(next).toBeTruthy();

    const missed = computeMissedRuns(
      {
        id: "t1",
        block: "trigger.schedule",
        params: { frequency: "daily", time: "08:00", timezone: "Asia/Jakarta" }
      },
      "Asia/Jakarta",
      new Date("2026-11-26T00:00:00+07:00"),
      new Date("2026-11-28T10:00:00+07:00")
    );
    expect(missed).toHaveLength(3);
  });

  it("builds PermissionCard and flags newly added permissions on plan diff", () => {
    const basePlan: RoutinePlan = {
      ...sampleInvoicePlan,
      steps: [
        sampleInvoicePlan.steps[0]!,
        { id: "s7", block: "output.history", params: {} }
      ]
    };
    const perms = buildPermissionCard(sampleInvoicePlan, {
      connections: mockConnections,
      providers: mockProviders,
      previousPlan: basePlan
    });
    expect(perms.some((p) => p.category === "never")).toBe(true);
    const tgSend = perms.find((p) => p.category === "send");
    expect(tgSend?.isNew).toBe(true);
  });

  it("persists routines, runs, dedupe keys, connections, and telegram messages in SQLite", () => {
    const engineStore = new EngineStore(":memory:");
    const store = new RoutineStore(engineStore.getRawDb());
    const created = store.createRoutine({ id: "rt_1", plan: sampleInvoicePlan });
    expect(created.name).toBe("Rekap invoice mingguan");
    expect(store.isItemProcessed("rt_1", "msg-1")).toBe(false);
    store.markItemProcessed("rt_1", "msg-1");
    expect(store.isItemProcessed("rt_1", "msg-1")).toBe(true);

    store.storeTelegramMessage({
      connectionId: "conn_tg_1",
      chatId: "chat_1",
      messageId: "100",
      sender: "Budi",
      text: "Laporan siap",
      sentAt: "2026-11-28T05:00:00.000Z"
    });
    const msgs = store.queryTelegramMessages(
      "conn_tg_1",
      "chat_1",
      "2026-11-28T00:00:00.000Z",
      "2026-11-28T12:00:00.000Z"
    );
    expect(msgs).toHaveLength(1);
    expect(msgs[0]?.text).toBe("Laporan siap");
    engineStore.close();
  });
});
