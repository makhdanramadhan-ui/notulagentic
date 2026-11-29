import { z } from "zod";
import {
  BlockInstanceSchema,
  TimeRangeSchema,
  type BlockKind,
  type PermissionEntry,
  type PortType,
  type TimeRange
} from "./schemas.js";
import { ReasoningEffortSchema } from "../result.js";

export interface BlockDefinition<P = Record<string, unknown>> {
  id: string;
  kind: BlockKind;
  title: string;
  titleEn: string;
  description: string;
  input: PortType | null;
  output: PortType | null;
  params: z.ZodType<P>;
  requiresLlm: boolean;
  permissions: (params: P) => PermissionEntry[];
  summarize: (params: P, locale: "id" | "en") => string;
}

/* eslint-disable @typescript-eslint/no-explicit-any */
export type AnyBlockDefinition = BlockDefinition<any>;
/* eslint-enable @typescript-eslint/no-explicit-any */

const DayOfWeekSchema = z.enum([
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday"
]);

const DAY_LABELS_ID: Record<string, string> = {
  monday: "Senin",
  tuesday: "Selasa",
  wednesday: "Rabu",
  thursday: "Kamis",
  friday: "Jumat",
  saturday: "Sabtu",
  sunday: "Minggu"
};

export function summarizeTimeRange(range: TimeRange, locale: "id" | "en"): string {
  switch (range.kind) {
    case "previous_day":
      if (range.startTime || range.endTime) {
        return locale === "id"
          ? `kemarin ${range.startTime ?? "00:00"}–${range.endTime ?? "23:59"}`
          : `yesterday ${range.startTime ?? "00:00"}–${range.endTime ?? "23:59"}`;
      }
      return locale === "id" ? "kemarin" : "yesterday";
    case "since_last_run":
      return locale === "id" ? "sejak run terakhir" : "since last run";
    case "last_n_hours":
      return locale === "id" ? `${range.hours} jam terakhir` : `last ${range.hours} hours`;
    case "previous_week":
      return locale === "id" ? "minggu lalu" : "previous week";
    case "previous_month":
      return locale === "id" ? "bulan lalu" : "previous month";
    case "custom_relative": {
      const startH = Math.round(Math.abs(range.startOffsetMinutes) / 60);
      const endH = Math.round(Math.abs(range.endOffsetMinutes) / 60);
      return locale === "id"
        ? `${startH} jam lalu sampai ${endH === 0 ? "sekarang" : `${endH} jam lalu`}`
        : `${startH}h ago to ${endH === 0 ? "now" : `${endH}h ago`}`;
    }
  }
}

const AttachmentTypeSchema = z.enum(["pdf", "docx", "pptx", "xlsx", "csv", "txt", "audio"]);

export const TriggerScheduleParamsSchema = z.object({
  frequency: z.enum(["daily", "weekly", "monthly", "interval"]),
  time: z.string().regex(/^\d{2}:\d{2}$/).default("08:00"),
  daysOfWeek: z.array(DayOfWeekSchema).optional(),
  dayOfMonth: z.number().int().min(1).max(31).optional(),
  intervalMinutes: z.number().int().min(15).max(1440).optional(),
  timezone: z.string().min(1).default("Asia/Jakarta")
});

export const TriggerFolderParamsSchema = z.object({
  connectionId: z.string().min(1),
  fileTypes: z.array(AttachmentTypeSchema).default([]),
  pollMinutes: z.number().int().min(5).max(1440).default(15)
});

export const TriggerEmailParamsSchema = z.object({
  connectionId: z.string().min(1),
  mailbox: z.string().min(1).default("INBOX"),
  pollMinutes: z.number().int().min(5).max(1440).default(15),
  from: z.array(z.string()).default([]),
  subjectContains: z.string().optional()
});

export const TriggerManualParamsSchema = z.object({});

export const SourceEmailParamsSchema = z.object({
  connectionId: z.string().min(1),
  mailbox: z.string().min(1).default("INBOX"),
  range: TimeRangeSchema.default({ kind: "previous_day" }),
  from: z.array(z.string()).default([]),
  subjectContains: z.string().optional(),
  attachmentTypes: z.array(AttachmentTypeSchema).default([]),
  includeBody: z.boolean().default(true),
  maxItems: z.number().int().min(1).max(200).default(50)
});

export const SourceFolderParamsSchema = z.object({
  connectionId: z.string().min(1),
  recursive: z.boolean().default(false),
  fileTypes: z.array(AttachmentTypeSchema).default([]),
  range: TimeRangeSchema.default({ kind: "previous_day" }),
  maxItems: z.number().int().min(1).max(200).default(50)
});

export const SourceTelegramParamsSchema = z.object({
  connectionId: z.string().min(1),
  chatIds: z.array(z.string().min(1)).min(1),
  range: TimeRangeSchema.default({ kind: "previous_day" })
});

export const SourceWhatsappExportParamsSchema = z.object({
  connectionId: z.string().min(1),
  range: TimeRangeSchema.default({ kind: "previous_day" })
});

export const SourceHistoryParamsSchema = z.object({
  inputTypes: z.array(z.enum(["document", "data", "meeting", "chat"])).default([]),
  range: TimeRangeSchema.default({ kind: "previous_week", weekStartsOn: "monday" }),
  routineId: z.string().optional()
});

export const FilterMatchParamsSchema = z.object({
  field: z.enum(["subject", "from", "fileName", "text"]),
  operator: z.enum(["contains", "not_contains", "equals", "starts_with"]),
  value: z.string().min(1),
  caseSensitive: z.boolean().default(false)
});

export const FilterFileTypeParamsSchema = z.object({
  types: z.array(AttachmentTypeSchema).min(1)
});

export const FilterSizeParamsSchema = z.object({
  minKb: z.number().nonnegative().optional(),
  maxKb: z.number().positive().optional()
});

export const FilterDedupeParamsSchema = z.object({
  scope: z.literal("this_routine").default("this_routine")
});

export const FilterLimitParamsSchema = z.object({
  max: z.number().int().min(1).max(200).default(20),
  order: z.enum(["newest", "oldest"]).default("newest")
});

export const ProcessModeSchema = z.union([
  z.literal("deterministic"),
  z.object({ kind: z.literal("deterministic") }),
  z.object({
    kind: z.literal("llm"),
    profileId: z.string().min(1),
    model: z.string().min(1).optional(),
    effort: ReasoningEffortSchema.optional()
  }),
  z.string().min(1)
]);

export const ProcessSummarizeParamsSchema = z.object({
  template: z.string().default("default"),
  mode: ProcessModeSchema.default("deterministic")
});

export const ProcessExtractTasksParamsSchema = z.object({
  mode: ProcessModeSchema.default("deterministic")
});

export const ProcessExtractAmountsParamsSchema = z.object({
  currency: z.string().min(1).default("IDR")
});

export const ProcessDataStatsParamsSchema = z.object({});

export const ProcessClassifyParamsSchema = z.object({
  labels: z.array(z.string().min(1)).min(2).max(10),
  mode: ProcessModeSchema
});

export const ProcessTranslateParamsSchema = z.object({
  targetLanguage: z.enum(["id", "en"]),
  mode: ProcessModeSchema
});

export const ProcessMergeParamsSchema = z.object({
  title: z.string().min(1).default("Ringkasan Gabungan"),
  groupBy: z.enum(["none", "source", "day"]).default("none"),
  mode: ProcessModeSchema.default("deterministic")
});

export const LogicComputeParamsSchema = z.object({
  metric: z.enum(["count_items", "sum_amounts", "max_amount", "count_tasks"])
});

export const LogicIfParamsSchema = z.object({
  operator: z.enum([">", ">=", "<", "<=", "==", "!="]),
  threshold: z.number(),
  then: z.array(BlockInstanceSchema).default([]),
  else: z.array(BlockInstanceSchema).default([])
});

export const LogicSkipIfEmptyParamsSchema = z.object({});

export const OutputHistoryParamsSchema = z.object({});

export const OutputNotifyParamsSchema = z.object({
  when: z.enum(["always", "on_error"]).default("always")
});

export const OutputEmailParamsSchema = z.object({
  connectionId: z.string().min(1),
  to: z.array(z.string().email()).min(1),
  subjectTemplate: z.string().min(1).default("{routineName} - {date}"),
  attach: z.enum(["none", "docx", "md"]).default("none")
});

export const OutputTelegramParamsSchema = z.object({
  connectionId: z.string().min(1),
  chatId: z.string().min(1),
  format: z.enum(["short", "full"]).default("short")
});

export const OutputFileParamsSchema = z.object({
  connectionId: z.string().min(1),
  format: z.enum(["docx", "md"]).default("md"),
  fileNameTemplate: z.string().min(1).default("{routineName}-{date}")
});

function formatModeLabel(mode: z.infer<typeof ProcessModeSchema>, locale: "id" | "en"): string {
  if (mode === "deterministic" || (typeof mode === "object" && mode.kind === "deterministic")) {
    return locale === "id" ? "Tanpa LLM" : "Without LLM";
  }
  if (typeof mode === "object" && mode.kind === "llm" && mode.model) {
    return mode.effort ? `LLM ${mode.model} (effort ${mode.effort})` : `LLM ${mode.model}`;
  }
  return "LLM";
}

export const BLOCK_CATALOG: readonly AnyBlockDefinition[] = [
  {
    id: "trigger.schedule",
    kind: "trigger",
    title: "Jadwal",
    titleEn: "Schedule",
    description: "Jalankan routine pada jadwal harian, mingguan, bulanan, atau interval.",
    input: null,
    output: "none",
    params: TriggerScheduleParamsSchema,
    requiresLlm: false,
    permissions: () => [],
    summarize: (p: z.infer<typeof TriggerScheduleParamsSchema>, locale) => {
      if (p.frequency === "interval") {
        return locale === "id"
          ? `Setiap ${p.intervalMinutes ?? 15} menit (${p.timezone})`
          : `Every ${p.intervalMinutes ?? 15} minutes (${p.timezone})`;
      }
      if (p.frequency === "weekly") {
        const days = (p.daysOfWeek ?? ["monday"])
          .map((d) => (locale === "id" ? DAY_LABELS_ID[d] ?? d : d))
          .join(", ");
        return locale === "id"
          ? `Setiap ${days} pukul ${p.time} (${p.timezone})`
          : `Every ${days} at ${p.time} (${p.timezone})`;
      }
      if (p.frequency === "monthly") {
        return locale === "id"
          ? `Setiap tanggal ${p.dayOfMonth ?? 1} pukul ${p.time} (${p.timezone})`
          : `Monthly on day ${p.dayOfMonth ?? 1} at ${p.time} (${p.timezone})`;
      }
      return locale === "id"
        ? `Setiap hari pukul ${p.time} (${p.timezone})`
        : `Daily at ${p.time} (${p.timezone})`;
    }
  },
  {
    id: "trigger.folder",
    kind: "trigger",
    title: "Pantau folder",
    titleEn: "Watch folder",
    description: "Pantau file baru di folder lokal yang diizinkan.",
    input: null,
    output: "none",
    params: TriggerFolderParamsSchema,
    requiresLlm: false,
    permissions: (p: z.infer<typeof TriggerFolderParamsSchema>) => [
      { key: `read:folder:${p.connectionId}`, category: "read", label: `Memantau folder (${p.connectionId})` }
    ],
    summarize: (p: z.infer<typeof TriggerFolderParamsSchema>, locale) =>
      locale === "id"
        ? `Pantau folder setiap ${p.pollMinutes} menit`
        : `Poll folder every ${p.pollMinutes} min`
  },
  {
    id: "trigger.email",
    kind: "trigger",
    title: "Pantau email masuk",
    titleEn: "Watch incoming email",
    description: "Pantau email baru di kotak masuk IMAP.",
    input: null,
    output: "none",
    params: TriggerEmailParamsSchema,
    requiresLlm: false,
    permissions: (p: z.infer<typeof TriggerEmailParamsSchema>) => [
      { key: `read:email:${p.connectionId}:${p.mailbox}`, category: "read", label: `Memantau email ${p.mailbox} (${p.connectionId})` }
    ],
    summarize: (p: z.infer<typeof TriggerEmailParamsSchema>, locale) =>
      locale === "id"
        ? `Pantau email ${p.mailbox} setiap ${p.pollMinutes} menit`
        : `Poll ${p.mailbox} every ${p.pollMinutes} min`
  },
  {
    id: "trigger.manual",
    kind: "trigger",
    title: "Manual",
    titleEn: "Manual",
    description: "Hanya berjalan saat tombol Jalankan sekarang ditekan.",
    input: null,
    output: "none",
    params: TriggerManualParamsSchema,
    requiresLlm: false,
    permissions: () => [],
    summarize: (_p, locale) => (locale === "id" ? "Jalankan manual" : "Manual trigger")
  },
  {
    id: "source.email",
    kind: "source",
    title: "Ambil email",
    titleEn: "Fetch email",
    description: "Ambil email atau lampiran dari akun IMAP dalam rentang waktu.",
    input: "none",
    output: "items",
    params: SourceEmailParamsSchema,
    requiresLlm: false,
    permissions: (p: z.infer<typeof SourceEmailParamsSchema>) => [
      {
        key: `read:email:${p.connectionId}:${p.mailbox}`,
        category: "read",
        label: `Membaca email ${p.mailbox} (${p.attachmentTypes.length ? p.attachmentTypes.join(", ").toUpperCase() : "isi & lampiran"})`
      }
    ],
    summarize: (p: z.infer<typeof SourceEmailParamsSchema>, locale) => {
      const types = p.attachmentTypes.length ? p.attachmentTypes.join(", ").toUpperCase() : "email";
      const rng = summarizeTimeRange(p.range, locale);
      return locale === "id"
        ? `Ambil ${types} dari ${p.mailbox} (${rng})`
        : `Fetch ${types} from ${p.mailbox} (${rng})`;
    }
  },
  {
    id: "source.folder",
    kind: "source",
    title: "Ambil file folder",
    titleEn: "Read folder files",
    description: "Ambil file dari folder lokal yang diizinkan.",
    input: "none",
    output: "items",
    params: SourceFolderParamsSchema,
    requiresLlm: false,
    permissions: (p: z.infer<typeof SourceFolderParamsSchema>) => [
      { key: `read:folder:${p.connectionId}`, category: "read", label: `Membaca folder (${p.connectionId})` }
    ],
    summarize: (p: z.infer<typeof SourceFolderParamsSchema>, locale) => {
      const rng = summarizeTimeRange(p.range, locale);
      return locale === "id" ? `Ambil file folder (${rng})` : `Read folder files (${rng})`;
    }
  },
  {
    id: "source.telegram",
    kind: "source",
    title: "Ambil pesan Telegram",
    titleEn: "Fetch Telegram messages",
    description: "Ambil pesan grup Telegram dari pengumpul lokal.",
    input: "none",
    output: "items",
    params: SourceTelegramParamsSchema,
    requiresLlm: false,
    permissions: (p: z.infer<typeof SourceTelegramParamsSchema>) => [
      {
        key: `read:telegram:${p.connectionId}:${p.chatIds.join(",")}`,
        category: "read",
        label: `Membaca pesan Telegram (${p.chatIds.length} grup)`
      }
    ],
    summarize: (p: z.infer<typeof SourceTelegramParamsSchema>, locale) => {
      const rng = summarizeTimeRange(p.range, locale);
      return locale === "id"
        ? `Ambil pesan ${p.chatIds.length} grup Telegram (${rng})`
        : `Read ${p.chatIds.length} Telegram chat(s) (${rng})`;
    }
  },
  {
    id: "source.whatsapp_export",
    kind: "source",
    title: "Ekspor chat WhatsApp",
    titleEn: "WhatsApp export folder",
    description: "Ambil file ekspor manual WhatsApp (.txt/.zip) dari folder yang diizinkan.",
    input: "none",
    output: "items",
    params: SourceWhatsappExportParamsSchema,
    requiresLlm: false,
    permissions: (p: z.infer<typeof SourceWhatsappExportParamsSchema>) => [
      {
        key: `read:folder:${p.connectionId}`,
        category: "read",
        label: `Membaca folder ekspor WhatsApp (${p.connectionId})`
      }
    ],
    summarize: (p: z.infer<typeof SourceWhatsappExportParamsSchema>, locale) => {
      const rng = summarizeTimeRange(p.range, locale);
      return locale === "id"
        ? `Ambil ekspor WhatsApp dari folder (${rng})`
        : `Read WhatsApp exports (${rng})`;
    }
  },
  {
    id: "source.history",
    kind: "source",
    title: "Ambil riwayat lokal",
    titleEn: "Read local history",
    description: "Ambil hasil NotulAgentic sebelumnya untuk digest berkala.",
    input: "none",
    output: "items",
    params: SourceHistoryParamsSchema,
    requiresLlm: false,
    permissions: () => [
      { key: "read:history", category: "read", label: "Membaca hasil di Riwayat lokal NotulAgentic" }
    ],
    summarize: (p: z.infer<typeof SourceHistoryParamsSchema>, locale) => {
      const rng = summarizeTimeRange(p.range, locale);
      return locale === "id" ? `Ambil hasil Riwayat (${rng})` : `Read History results (${rng})`;
    }
  },
  {
    id: "filter.match",
    kind: "filter",
    title: "Saring teks",
    titleEn: "Filter text",
    description: "Saring item berdasarkan kecocokan teks pada subjek, pengirim, nama file, atau isi.",
    input: "items",
    output: "items",
    params: FilterMatchParamsSchema,
    requiresLlm: false,
    permissions: () => [],
    summarize: (p: z.infer<typeof FilterMatchParamsSchema>, locale) =>
      locale === "id"
        ? `Saring ${p.field} ${p.operator} "${p.value}"`
        : `Filter ${p.field} ${p.operator} "${p.value}"`
  },
  {
    id: "filter.file_type",
    kind: "filter",
    title: "Saring jenis file",
    titleEn: "Filter file type",
    description: "Saring item berdasarkan ekstensi file.",
    input: "items",
    output: "items",
    params: FilterFileTypeParamsSchema,
    requiresLlm: false,
    permissions: () => [],
    summarize: (p: z.infer<typeof FilterFileTypeParamsSchema>, locale) =>
      locale === "id"
        ? `Hanya file ${p.types.join(", ").toUpperCase()}`
        : `Only ${p.types.join(", ").toUpperCase()} files`
  },
  {
    id: "filter.size",
    kind: "filter",
    title: "Saring ukuran",
    titleEn: "Filter size",
    description: "Saring item berdasarkan ukuran minimum atau maksimum (KB).",
    input: "items",
    output: "items",
    params: FilterSizeParamsSchema,
    requiresLlm: false,
    permissions: () => [],
    summarize: (p: z.infer<typeof FilterSizeParamsSchema>, locale) =>
      locale === "id"
        ? `Ukuran ${p.minKb ?? 0}–${p.maxKb ?? "∞"} KB`
        : `Size ${p.minKb ?? 0}–${p.maxKb ?? "∞"} KB`
  },
  {
    id: "filter.dedupe",
    kind: "filter",
    title: "Lewati duplikat",
    titleEn: "Skip duplicates",
    description: "Lewati item yang sudah pernah diproses routine ini.",
    input: "items",
    output: "items",
    params: FilterDedupeParamsSchema,
    requiresLlm: false,
    permissions: () => [],
    summarize: (_p, locale) =>
      locale === "id" ? "Lewati item yang sudah diproses" : "Skip already processed items"
  },
  {
    id: "filter.limit",
    kind: "filter",
    title: "Batasi jumlah",
    titleEn: "Limit items",
    description: "Batasi jumlah item yang diproses.",
    input: "items",
    output: "items",
    params: FilterLimitParamsSchema,
    requiresLlm: false,
    permissions: () => [],
    summarize: (p: z.infer<typeof FilterLimitParamsSchema>, locale) =>
      locale === "id"
        ? `Ambil maks ${p.max} item (${p.order === "newest" ? "terbaru" : "terlama"})`
        : `Limit to ${p.max} (${p.order})`
  },
  {
    id: "process.summarize",
    kind: "process",
    title: "Rangkum",
    titleEn: "Summarize",
    description: "Rangkum setiap item menggunakan pipeline NotulAgentic.",
    input: "items",
    output: "results",
    params: ProcessSummarizeParamsSchema,
    requiresLlm: false,
    permissions: () => [],
    summarize: (p: z.infer<typeof ProcessSummarizeParamsSchema>, locale) =>
      locale === "id"
        ? `Rangkum (${formatModeLabel(p.mode, locale)})`
        : `Summarize (${formatModeLabel(p.mode, locale)})`
  },
  {
    id: "process.extract_tasks",
    kind: "process",
    title: "Ekstrak tugas",
    titleEn: "Extract tasks",
    description: "Ekstrak daftar tugas dan tindak lanjut dari setiap item.",
    input: "items",
    output: "results",
    params: ProcessExtractTasksParamsSchema,
    requiresLlm: false,
    permissions: () => [],
    summarize: (p: z.infer<typeof ProcessExtractTasksParamsSchema>, locale) =>
      locale === "id"
        ? `Ekstrak tugas (${formatModeLabel(p.mode, locale)})`
        : `Extract tasks (${formatModeLabel(p.mode, locale)})`
  },
  {
    id: "process.extract_amounts",
    kind: "process",
    title: "Ekstrak nominal",
    titleEn: "Extract amounts",
    description: "Ekstrak nominal uang secara deterministik tanpa LLM.",
    input: "items",
    output: "results",
    params: ProcessExtractAmountsParamsSchema,
    requiresLlm: false,
    permissions: () => [],
    summarize: (p: z.infer<typeof ProcessExtractAmountsParamsSchema>, locale) =>
      locale === "id" ? `Ekstrak nominal (${p.currency})` : `Extract amounts (${p.currency})`
  },
  {
    id: "process.data_stats",
    kind: "process",
    title: "Statistik data",
    titleEn: "Data statistics",
    description: "Hitung statistik spreadsheet/CSV secara deterministik.",
    input: "items",
    output: "results",
    params: ProcessDataStatsParamsSchema,
    requiresLlm: false,
    permissions: () => [],
    summarize: (_p, locale) =>
      locale === "id" ? "Hitung statistik data (deterministik)" : "Compute data stats"
  },
  {
    id: "process.classify",
    kind: "process",
    title: "Klasifikasi",
    titleEn: "Classify",
    description: "Kelompokkan setiap item ke salah satu label menggunakan LLM.",
    input: "items",
    output: "results",
    params: ProcessClassifyParamsSchema,
    requiresLlm: true,
    permissions: () => [],
    summarize: (p: z.infer<typeof ProcessClassifyParamsSchema>, locale) =>
      locale === "id"
        ? `Klasifikasi ke ${p.labels.join(", ")}`
        : `Classify into ${p.labels.join(", ")}`
  },
  {
    id: "process.translate",
    kind: "process",
    title: "Terjemahkan",
    titleEn: "Translate",
    description: "Terjemahkan ringkasan ke bahasa Indonesia atau Inggris menggunakan LLM.",
    input: "results",
    output: "results",
    params: ProcessTranslateParamsSchema,
    requiresLlm: true,
    permissions: () => [],
    summarize: (p: z.infer<typeof ProcessTranslateParamsSchema>, locale) =>
      locale === "id"
        ? `Terjemahkan ke ${p.targetLanguage === "id" ? "Indonesia" : "Inggris"}`
        : `Translate to ${p.targetLanguage.toUpperCase()}`
  },
  {
    id: "process.merge",
    kind: "process",
    title: "Gabungkan digest",
    titleEn: "Merge into digest",
    description: "Gabungkan seluruh hasil menjadi satu dokumen digest.",
    input: "results",
    output: "digest",
    params: ProcessMergeParamsSchema,
    requiresLlm: false,
    permissions: () => [],
    summarize: (p: z.infer<typeof ProcessMergeParamsSchema>, locale) =>
      locale === "id" ? `Gabungkan menjadi "${p.title}"` : `Merge into "${p.title}"`
  },
  {
    id: "logic.compute",
    kind: "logic",
    title: "Hitung metrik",
    titleEn: "Compute metric",
    description: "Hitung angka skalar (jumlah item, total nominal, nominal maks, jumlah tugas).",
    input: "results",
    output: "value",
    params: LogicComputeParamsSchema,
    requiresLlm: false,
    permissions: () => [],
    summarize: (p: z.infer<typeof LogicComputeParamsSchema>, locale) => {
      const map: Record<string, [string, string]> = {
        count_items: ["Hitung jumlah item", "Count items"],
        sum_amounts: ["Jumlahkan semua nominal", "Sum amounts"],
        max_amount: ["Cari nominal terbesar", "Max amount"],
        count_tasks: ["Hitung jumlah tugas", "Count tasks"]
      };
      const pair = map[p.metric] ?? [p.metric, p.metric];
      return locale === "id" ? pair[0] : pair[1];
    }
  },
  {
    id: "logic.if",
    kind: "logic",
    title: "Kondisi jika",
    titleEn: "If condition",
    description: "Jalankan keluaran berbeda tergantung perbandingan angka terhadap ambang batas.",
    input: "value",
    output: "value",
    params: LogicIfParamsSchema,
    requiresLlm: false,
    permissions: () => [],
    summarize: (p: z.infer<typeof LogicIfParamsSchema>, locale) =>
      locale === "id"
        ? `Jika nilai ${p.operator} ${p.threshold.toLocaleString("id-ID")}`
        : `If value ${p.operator} ${p.threshold.toLocaleString("en-US")}`
  },
  {
    id: "logic.skip_if_empty",
    kind: "logic",
    title: "Lewati jika kosong",
    titleEn: "Skip if empty",
    description: "Hentikan run bila tidak ada item ditemukan.",
    input: "items",
    output: "items",
    params: LogicSkipIfEmptyParamsSchema,
    requiresLlm: false,
    permissions: () => [],
    summarize: (_p, locale) =>
      locale === "id" ? "Hentikan jika tidak ada item" : "Stop if no items"
  },
  {
    id: "output.history",
    kind: "output",
    title: "Simpan ke Riwayat",
    titleEn: "Save to History",
    description: "Simpan hasil ke Riwayat lokal NotulAgentic (wajib ada).",
    input: "results",
    output: "none",
    params: OutputHistoryParamsSchema,
    requiresLlm: false,
    permissions: () => [],
    summarize: (_p, locale) =>
      locale === "id" ? "Simpan ke Riwayat lokal" : "Save to local History"
  },
  {
    id: "output.notify",
    kind: "output",
    title: "Notifikasi desktop",
    titleEn: "Desktop notification",
    description: "Tampilkan notifikasi desktop saat run selesai atau gagal.",
    input: "results",
    output: "none",
    params: OutputNotifyParamsSchema,
    requiresLlm: false,
    permissions: () => [],
    summarize: (p: z.infer<typeof OutputNotifyParamsSchema>, locale) =>
      locale === "id"
        ? `Notifikasi desktop (${p.when === "always" ? "selalu" : "saat gagal"})`
        : `Desktop notification (${p.when})`
  },
  {
    id: "output.email",
    kind: "output",
    title: "Kirim email",
    titleEn: "Send email",
    description: "Kirim ringkasan lewat SMTP ke penerima terverifikasi.",
    input: "results",
    output: "none",
    params: OutputEmailParamsSchema,
    requiresLlm: false,
    permissions: (p: z.infer<typeof OutputEmailParamsSchema>) => [
      {
        key: `send:email:${p.to.join(",")}`,
        category: "send",
        label: `Mengirim email ke ${p.to.join(", ")}`
      }
    ],
    summarize: (p: z.infer<typeof OutputEmailParamsSchema>, locale) =>
      locale === "id" ? `Kirim email ke ${p.to.join(", ")}` : `Send email to ${p.to.join(", ")}`
  },
  {
    id: "output.telegram",
    kind: "output",
    title: "Kirim Telegram",
    titleEn: "Send Telegram",
    description: "Kirim pesan ke chat Telegram terverifikasi.",
    input: "results",
    output: "none",
    params: OutputTelegramParamsSchema,
    requiresLlm: false,
    permissions: (p: z.infer<typeof OutputTelegramParamsSchema>) => [
      {
        key: `send:telegram:${p.chatId}`,
        category: "send",
        label: `Mengirim pesan Telegram ke ${p.chatId}`
      }
    ],
    summarize: (p: z.infer<typeof OutputTelegramParamsSchema>, locale) =>
      locale === "id" ? `Kirim ke Telegram (${p.chatId})` : `Send to Telegram (${p.chatId})`
  },
  {
    id: "output.file",
    kind: "output",
    title: "Simpan file lokal",
    titleEn: "Save local file",
    description: "Tulis file DOCX atau Markdown ke folder yang diizinkan tanpa menimpa.",
    input: "results",
    output: "none",
    params: OutputFileParamsSchema,
    requiresLlm: false,
    permissions: (p: z.infer<typeof OutputFileParamsSchema>) => [
      {
        key: `write:folder:${p.connectionId}:${p.format}`,
        category: "write",
        label: `Menulis file ${p.format.toUpperCase()} ke folder (${p.connectionId})`
      }
    ],
    summarize: (p: z.infer<typeof OutputFileParamsSchema>, locale) =>
      locale === "id"
        ? `Simpan file ${p.format.toUpperCase()} ke folder`
        : `Write ${p.format.toUpperCase()} file to folder`
  }
];

export const BLOCK_MAP = new Map<string, AnyBlockDefinition>(
  BLOCK_CATALOG.map((b) => [b.id, b])
);

export function getBlockDefinition(id: string): AnyBlockDefinition | undefined {
  return BLOCK_MAP.get(id);
}

export function isPortCompatible(output: PortType | null, input: PortType | null): boolean {
  if (!input || input === "none") return true;
  if (!output) return false;
  if (output === input) return true;
  if (input === "results" && (output === "digest" || output === "value" || output === "items")) {
    return true;
  }
  return false;
}
