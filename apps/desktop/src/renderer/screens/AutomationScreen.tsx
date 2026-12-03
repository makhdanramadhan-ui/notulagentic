import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Bot,
  CalendarClock,
  CheckCircle2,
  Copy,
  ExternalLink,
  Info,
  MonitorDown,
  Pause,
  Play,
  Plus,
  Send,
  Server,
  ShieldCheck,
  Sparkles,
  Trash2,
  Wrench
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import {
  BLOCK_CATALOG,
  getBlockDefinition,
  type BlockInstance,
  type ConnectionRecord,
  type MissedRunItem,
  type ModelChoice,
  type PermissionEntry,
  type ProviderProfile,
  type RoutinePlan,
  type RoutineRecord,
  type RoutineRunRecord,
  type ValidationIssue
} from "@notulagentic/shared";
import { ModelPicker } from "../components/ModelPicker";
import { GlassPanel, NeuButton, NeuSegmented } from "../components/ui/Primitives";
import { Select } from "../components/ui/Select";
import { useText } from "../i18n/useText";
import { errorText } from "../lib/errorText";
import { useUiStore } from "../store/uiStore";

const EXAMPLE_PROMPTS: Array<[string, string]> = [
  [
    "Tiap jam 8 pagi rangkum PDF yang masuk ke email saya kemarin",
    "Every day at 8 AM, summarize the PDFs that reached my email yesterday"
  ],
  [
    "Tiap jam 12 malam rangkum grup Telegram Tim Proyek hari ini",
    "Every night at midnight, summarize today's Project Team Telegram group"
  ],
  [
    "Tiap Jumat jam 5 sore gabungkan semua hasil minggu ini jadi satu laporan",
    "Every Friday at 5 PM, merge this week's results into one report"
  ],
  [
    "Kalau ada file Excel baru di folder Laporan, buat statistiknya",
    "When a new Excel file lands in the Reports folder, compute its statistics"
  ],
  [
    "Tiap Senin hitung total invoice minggu lalu, kirim ke Telegram kalau lebih dari 10 juta",
    "Every Monday, total last week's invoices and send it to Telegram if it exceeds 10 million"
  ]
];

const LLM_STEP_BLOCKS = new Set([
  "process.summarize",
  "process.extract_tasks",
  "process.extract_amounts",
  "process.classify",
  "process.translate"
]);

function routineModelChoice(plan: RoutinePlan): ModelChoice | null {
  for (const step of plan.steps) {
    if (!LLM_STEP_BLOCKS.has(step.block)) continue;
    const mode = step.params.mode;
    if (typeof mode === "string" && mode !== "deterministic") return { profileId: mode, model: "" };
    if (
      mode &&
      typeof mode === "object" &&
      "kind" in mode &&
      mode.kind === "llm" &&
      "profileId" in mode
    ) {
      const m = mode as { profileId: string; model?: string; effort?: ModelChoice["effort"] };
      return { profileId: m.profileId, model: m.model ?? "", effort: m.effort };
    }
  }
  return null;
}

function withRoutineModel(plan: RoutinePlan, choice: ModelChoice | null): RoutinePlan {
  const mode = choice
    ? {
        kind: "llm" as const,
        profileId: choice.profileId,
        model: choice.model || undefined,
        effort: choice.effort
      }
    : "deterministic";
  return {
    ...plan,
    steps: plan.steps.map((step) =>
      LLM_STEP_BLOCKS.has(step.block) ? { ...step, params: { ...step.params, mode } } : step
    )
  };
}

interface ChatItem {
  id: string;
  role: "user" | "assistant";
  content: string;
  responseType?: "plan" | "question" | "unsupported" | "text" | null;
  options?: string[];
  alternative?: string;
}

function makeDefaultManualPlan(connections: ConnectionRecord[]): RoutinePlan {
  const folderConn = connections.find((c) => c.kind === "folder");
  return {
    schemaVersion: 1,
    name: "Routine Baru",
    description: "Rangkum dokumen otomatis",
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Jakarta",
    trigger: {
      id: "t1",
      block: "trigger.schedule",
      params: { frequency: "daily", time: "08:00", timezone: "Asia/Jakarta" }
    },
    steps: [
      folderConn
        ? {
            id: "s1",
            block: "source.folder",
            params: {
              connectionId: folderConn.id,
              recursive: false,
              fileTypes: ["pdf", "docx", "txt"],
              range: { kind: "previous_day" },
              maxItems: 50
            }
          }
        : {
            id: "s1",
            block: "source.history",
            params: { inputTypes: [], range: { kind: "previous_week", weekStartsOn: "monday" } }
          },
      { id: "s2", block: "logic.skip_if_empty", params: {} },
      {
        id: "s3",
        block: "process.summarize",
        params: { template: "default", mode: "deterministic" }
      },
      { id: "s4", block: "output.history", params: {} }
    ],
    missedRunPolicy: "ask"
  };
}

export function AutomationScreen() {
  const { lang, setScreen, pushToast } = useUiStore();
  const tr = useText();
  const locale = lang === "en" ? "en-US" : "id-ID";

  const [routines, setRoutines] = useState<RoutineRecord[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedRuns, setSelectedRuns] = useState<RoutineRunRecord[]>([]);
  const [permissions, setPermissions] = useState<PermissionEntry[]>([]);
  const [providers, setProviders] = useState<ProviderProfile[]>([]);
  const [connections, setConnections] = useState<ConnectionRecord[]>([]);
  const [missedRuns, setMissedRuns] = useState<MissedRunItem[]>([]);
  const [missedDialogOpen, setMissedDialogOpen] = useState(false);

  const [bannerSeen, setBannerSeen] = useState<boolean>(true);
  const [bannerOpen, setBannerOpen] = useState<boolean>(false);
  const [openAtLogin, setOpenAtLogin] = useState(false);
  const [filter, setFilter] = useState<"all" | "active" | "paused" | "issues">("all");
  const [editorMode, setEditorMode] = useState<"chat" | "manual" | "runs">("chat");

  const [builderProfileId, setBuilderProfileId] = useState<string>("");
  const [newBlockId, setNewBlockId] = useState("process.summarize");
  const [chatInput, setChatInput] = useState("");
  const [chatItems, setChatItems] = useState<ChatItem[]>([]);
  const [building, setBuilding] = useState(false);

  const [draftPlan, setDraftPlan] = useState<RoutinePlan | null>(null);
  const [planDiff, setPlanDiff] = useState<{
    added: string[];
    changed: string[];
    removed: string[];
  } | null>(null);
  const [validationIssues, setValidationIssues] = useState<ValidationIssue[]>([]);
  const [permReviewed, setPermReviewed] = useState(false);
  const [dryRunResult, setDryRunResult] = useState<RoutineRunRecord | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    const [rtList, provList, connRes, missed, seenFlag] = await Promise.all([
      window.notulagentic.listRoutines(),
      window.notulagentic.listProviders(),
      window.notulagentic.listConnections(),
      window.notulagentic.listMissedRuns(),
      window.notulagentic.getSetting<boolean>("automation_banner_seen")
    ]);
    setRoutines(rtList);
    setProviders(provList);
    setConnections(connRes.connections);
    setMissedRuns(missed);
    if (missed.length > 0) setMissedDialogOpen(true);
    if (!builderProfileId && provList[0]) setBuilderProfileId(provList[0].id);
    const seen = Boolean(seenFlag);
    setBannerSeen(seen);
    if (!seen) setBannerOpen(true);
  }, [builderProfileId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    void window.notulagentic.getLoginItem().then(setOpenAtLogin);
  }, []);

  const loadRoutineDetail = useCallback(async (id: string, keepReview = false) => {
    const detail = await window.notulagentic.getRoutine(id);
    setDraftPlan(detail.routine.plan);
    setSelectedRuns(detail.runs);
    setPermissions(detail.permissions);
    setChatItems(
      detail.messages.map((m) => ({
        id: m.id,
        role: m.role,
        content: m.content,
        responseType: m.responseType
      }))
    );
    if (!keepReview) setPermReviewed(detail.routine.status === "active");
    setDryRunResult(null);
    setPlanDiff(null);
    const val = await window.notulagentic.validateRoutine(detail.routine.plan);
    setValidationIssues(val.issues);
  }, []);

  useEffect(() => {
    if (selectedId) {
      void loadRoutineDetail(selectedId);
    }
  }, [selectedId, loadRoutineDetail]);

  const filteredRoutines = useMemo(() => {
    return routines.filter((r) => {
      if (filter === "active") return r.status === "active";
      if (filter === "paused") return r.status === "paused" || r.status === "draft";
      if (filter === "issues") return r.status === "error" || r.status === "needs_attention";
      return true;
    });
  }, [routines, filter]);

  const activeCount = routines.filter((r) => r.status === "active").length;
  const selectedRoutine = routines.find((r) => r.id === selectedId) ?? null;

  async function handleDismissBanner() {
    setBannerOpen(false);
    if (!bannerSeen) {
      setBannerSeen(true);
      await window.notulagentic.setSetting("automation_banner_seen", true);
    }
  }

  async function toggleOpenAtLogin(enabled: boolean) {
    const applied = await window.notulagentic.setLoginItem(enabled);
    setOpenAtLogin(applied);
    pushToast(
      "success",
      applied
        ? tr(
            "NotulAgentic akan jalan di background tiap laptop nyala, tanpa membuka jendela.",
            "NotulAgentic will run in the background whenever the laptop starts, without opening a window."
          )
        : tr("Jalan otomatis saat laptop nyala dimatikan.", "Start with the laptop turned off.")
    );
  }

  async function handleEnableLoginItem() {
    await toggleOpenAtLogin(true);
    await handleDismissBanner();
  }

  function handleNewRoutine() {
    setSelectedId(null);
    setSelectedRuns([]);
    setChatItems([]);
    setDryRunResult(null);
    setPlanDiff(null);
    setPermReviewed(false);
    const base = makeDefaultManualPlan(connections);
    setDraftPlan(base);
    void window.notulagentic.validateRoutine(base).then((v) => setValidationIssues(v.issues));
  }

  async function handleSendChat(textOverride?: string) {
    const text = (textOverride ?? chatInput).trim();
    if (!text) return;
    setChatInput("");
    setChatItems((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, role: "user", content: text, responseType: "text" }
    ]);
    setBuilding(true);
    try {
      const res = await window.notulagentic.runRoutineBuilder({
        routineId: selectedId ?? undefined,
        message: text,
        profileId: builderProfileId || undefined,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Jakarta"
      });
      if (res.response.type === "plan") {
        setDraftPlan(res.response.plan);
        setPlanDiff(res.diff ?? null);
        setPermReviewed(false);
        setValidationIssues([]);
        setChatItems((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: "assistant",
            content: res.response.type === "plan" ? res.response.explanation : "",
            responseType: "plan"
          }
        ]);
      } else if (res.response.type === "question") {
        setChatItems((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: "assistant",
            content: res.response.type === "question" ? res.response.question : "",
            responseType: "question",
            options: res.response.type === "question" ? res.response.options : []
          }
        ]);
      } else {
        setChatItems((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: "assistant",
            content: res.response.type === "unsupported" ? res.response.reason : "",
            responseType: "unsupported",
            alternative: res.response.type === "unsupported" ? res.response.alternative : undefined
          }
        ]);
        if (res.validationIssues) setValidationIssues(res.validationIssues);
      }
    } catch (err) {
      pushToast("error", errorText(err));
    } finally {
      setBuilding(false);
    }
  }

  async function ensureSavedDraft(): Promise<string | null> {
    if (!draftPlan) return null;
    if (selectedId) {
      await window.notulagentic.updateRoutine(selectedId, {
        plan: draftPlan,
        builderProfileId: builderProfileId || null
      });
      await loadAll();
      return selectedId;
    }
    const created = await window.notulagentic.createRoutine({
      plan: draftPlan,
      builderProfileId: builderProfileId || undefined,
      allowInvalidDraft: true
    });
    if (created.routine) {
      setSelectedId(created.routine.id);
      await loadAll();
      return created.routine.id;
    }
    return null;
  }

  async function handleDryRun() {
    setBusyAction("dry-run");
    try {
      const id = await ensureSavedDraft();
      if (!id) return;
      const res = await window.notulagentic.dryRunRoutine(id);
      setDryRunResult(res.run);
      pushToast(
        res.run.status === "error" ? "error" : "success",
        res.run.status === "error"
          ? tr(`Uji coba gagal: ${res.run.error}`, `Dry run failed: ${res.run.error}`)
          : tr(
              `Uji coba selesai (${res.run.itemsCount} item).`,
              `Dry run finished (${res.run.itemsCount} items).`
            )
      );
      await loadRoutineDetail(id, true);
    } catch (err) {
      pushToast("error", errorText(err));
    } finally {
      setBusyAction(null);
    }
  }

  async function handleActivate() {
    if (!permReviewed) return;
    setBusyAction("activate");
    try {
      const id = await ensureSavedDraft();
      if (!id) return;
      await window.notulagentic.activateRoutine(id);
      pushToast(
        "success",
        tr("Routine aktif dan terpublikasi di n8n.", "Routine is active and published to n8n.")
      );
      await loadAll();
      await loadRoutineDetail(id);
    } catch (err) {
      pushToast("error", errorText(err));
    } finally {
      setBusyAction(null);
    }
  }

  async function handlePause() {
    if (!selectedId) return;
    setBusyAction("pause");
    try {
      await window.notulagentic.pauseRoutine(selectedId);
      pushToast("info", tr("Routine dijeda.", "Routine paused."));
      await loadAll();
      await loadRoutineDetail(selectedId);
    } finally {
      setBusyAction(null);
    }
  }

  async function handleRunNow() {
    if (!selectedId) return;
    setBusyAction("run-now");
    try {
      const res = await window.notulagentic.runRoutineNow(selectedId, { triggerKind: "manual" });
      pushToast(
        res.run.status === "error" ? "error" : "success",
        res.run.status === "error"
          ? tr(`Gagal: ${res.run.error}`, `Failed: ${res.run.error}`)
          : tr(
              `Routine selesai (${res.run.itemsCount} item diproses).`,
              `Routine finished (${res.run.itemsCount} items processed).`
            )
      );
      await loadAll();
      await loadRoutineDetail(selectedId);
    } catch (err) {
      pushToast("error", errorText(err));
    } finally {
      setBusyAction(null);
    }
  }

  async function handleDuplicate() {
    if (!draftPlan) return;
    const copyPlan: RoutinePlan = {
      ...draftPlan,
      name: tr(`${draftPlan.name} (Salinan)`, `${draftPlan.name} (Copy)`)
    };
    const created = await window.notulagentic.createRoutine({
      plan: copyPlan,
      allowInvalidDraft: true
    });
    if (created.routine) {
      setSelectedId(created.routine.id);
      await loadAll();
      pushToast(
        "success",
        tr("Routine diduplikasi sebagai draft.", "Routine duplicated as a draft.")
      );
    }
  }

  async function handleDelete() {
    if (!selectedId) return;
    await window.notulagentic.deleteRoutine(selectedId);
    setSelectedId(null);
    setDraftPlan(null);
    setSelectedRuns([]);
    await loadAll();
    pushToast("info", tr("Routine dihapus.", "Routine deleted."));
  }

  async function handleManualPlanChange(next: RoutinePlan) {
    setDraftPlan(next);
    setPermReviewed(false);
    const v = await window.notulagentic.validateRoutine(next);
    setValidationIssues(v.issues);
  }

  const schedulerColor =
    missedRuns.length > 0 ? "#f59e0b" : activeCount > 0 ? "var(--accent-2)" : "var(--text-3)";

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-[22px] font-bold m-0">Automation</h1>
          <span
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-[12px] font-medium border"
            style={{ background: "var(--bg)", borderColor: "var(--border)" }}
          >
            <span className="w-2 h-2 rounded-full" style={{ background: schedulerColor }} />
            {missedRuns.length > 0
              ? tr(`${missedRuns.length} routine terlewat`, `${missedRuns.length} missed routines`)
              : activeCount > 0
                ? tr(
                    `Penjadwal aktif · ${activeCount} routine`,
                    `Scheduler active · ${activeCount} routines`
                  )
                : tr("Penjadwal siaga", "Scheduler idle")}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <NeuButton
            aria-pressed={openAtLogin}
            title={tr(
              "Saat aktif, NotulAgentic jalan di background tiap laptop nyala. Jendela tertutup supaya hemat RAM, routine tetap jalan. Buka lewat ikon di system tray.",
              "When on, NotulAgentic runs in the background whenever the laptop starts. The window stays closed to save RAM while routines keep running. Open it from the system tray icon."
            )}
            onClick={() => void toggleOpenAtLogin(!openAtLogin)}
          >
            <MonitorDown className="w-4 h-4" />
            {openAtLogin
              ? tr("Background saat laptop nyala: aktif", "Background at startup: on")
              : tr("Background saat laptop nyala: mati", "Background at startup: off")}
          </NeuButton>
          <NeuButton
            aria-label={tr("Info self-hosted", "Self-hosted info")}
            onClick={() => setBannerOpen(true)}
          >
            <Info className="w-4 h-4" />
          </NeuButton>
          <NeuButton variant="primary" onClick={handleNewRoutine}>
            <Plus className="w-4 h-4" /> {tr("Routine baru", "New routine")}
          </NeuButton>
        </div>
      </div>

      <AnimatePresence>
        {bannerOpen ? (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
          >
            <GlassPanel strong className="p-5 flex flex-col gap-3 border border-indigo-500/40">
              <div className="flex items-center gap-2 font-bold text-[15px]">
                <Server className="w-4 h-4" />{" "}
                {tr("Routine berjalan di perangkat ini", "Routines run on this device")}
              </div>
              <p className="m-0 text-[13px]" style={{ color: "var(--text-2)" }}>
                {tr(
                  "NotulAgentic bersifat self-hosted: tidak ada server kami yang menjalankan routine-mu. Agar routine berjalan sesuai jadwal:",
                  "NotulAgentic is self-hosted: no server of ours runs your routines. For routines to run on schedule:"
                )}
              </p>
              <ul
                className="m-0 pl-5 text-[13px] flex flex-col gap-1"
                style={{ color: "var(--text-2)" }}
              >
                <li>
                  {tr("Perangkat harus", "The device must be")}{" "}
                  <strong>{tr("menyala dan tidak dalam mode sleep", "on and not asleep")}</strong>.
                </li>
                <li>
                  {tr("NotulAgentic harus", "NotulAgentic must be")}{" "}
                  <strong>
                    {tr(
                      "terbuka atau berjalan di system tray",
                      "open or running in the system tray"
                    )}
                  </strong>
                  .
                </li>
                <li>
                  {tr(
                    "Untuk sumber online (email, Telegram), perangkat harus",
                    "For online sources (email, Telegram), the device must be"
                  )}{" "}
                  <strong>{tr("terhubung ke internet", "connected to the internet")}</strong>.
                </li>
              </ul>
              <p className="m-0 text-[13px]" style={{ color: "var(--text-2)" }}>
                {tr(
                  "Jika perangkat mati saat jadwal tiba, routine tidak berjalan. Saat NotulAgentic dibuka lagi, kamu akan ditawari untuk menjalankan routine yang terlewat.",
                  "If the device is off when a run is due, the routine does not run. When NotulAgentic opens again, it offers to run missed routines."
                )}
              </p>
              <p className="m-0 text-[13px]" style={{ color: "var(--text-2)" }}>
                {tr(
                  "Khusus Telegram: Telegram hanya menyimpan pesan untuk bot selama 24 jam. Jika NotulAgentic mati lebih dari 24 jam, pesan pada rentang itu tidak bisa diambil lagi.",
                  "Telegram only keeps messages for bots for 24 hours. If NotulAgentic is off for longer, messages from that window cannot be fetched."
                )}
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                <NeuButton variant="primary" onClick={() => void handleDismissBanner()}>
                  {tr("Saya mengerti", "Got it")}
                </NeuButton>
                <NeuButton onClick={() => void handleEnableLoginItem()}>
                  {tr("Jalan di background saat laptop nyala", "Run in the background at startup")}
                </NeuButton>
              </div>
            </GlassPanel>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {missedDialogOpen && missedRuns.length > 0 ? (
        <GlassPanel strong className="p-4 flex flex-col gap-3 border border-amber-500/50">
          <div className="flex items-center justify-between gap-2">
            <div className="font-semibold text-[14px] flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-500" />
              {tr(
                `${missedRuns.length} routine terlewat saat perangkat mati`,
                `${missedRuns.length} routines missed while the device was off`
              )}
            </div>
            <NeuButton onClick={() => setMissedDialogOpen(false)}>
              {tr("Lewati semua", "Skip all")}
            </NeuButton>
          </div>
          <div className="flex flex-col gap-2">
            {missedRuns.map((m, idx) => (
              <div
                key={`${m.routineId}-${idx}`}
                className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-[12px]"
                style={{ background: "var(--bg)" }}
              >
                <div className="text-[13px]">
                  <strong>{m.routineName}</strong> · {tr("jadwal", "scheduled")}{" "}
                  {new Date(m.scheduledFor).toLocaleString(locale)}
                </div>
                <NeuButton
                  variant="primary"
                  onClick={async () => {
                    await window.notulagentic.runRoutineNow(m.routineId, {
                      triggerKind: "catchup",
                      scheduledFor: m.scheduledFor
                    });
                    setMissedRuns((prev) => prev.filter((_, i) => i !== idx));
                    pushToast(
                      "success",
                      tr(
                        `Run susulan ${m.routineName} dijalankan.`,
                        `Catch-up run for ${m.routineName} started.`
                      )
                    );
                  }}
                >
                  {tr("Jalankan sekarang", "Run now")}
                </NeuButton>
              </div>
            ))}
          </div>
        </GlassPanel>
      ) : null}

      <div className="flex flex-col gap-4">
        <GlassPanel className="p-4 flex flex-col gap-3">
          <NeuSegmented
            fill
            ariaLabel={tr("Filter routine", "Filter routines")}
            value={filter}
            onChange={setFilter}
            options={[
              { value: "all", label: tr("Semua", "All") },
              { value: "active", label: tr("Aktif", "Active") },
              { value: "paused", label: tr("Dijeda", "Paused") },
              { value: "issues", label: tr("Masalah", "Issues") }
            ]}
          />

          {filteredRoutines.length === 0 ? (
            <div className="text-[13px] py-6 text-center" style={{ color: "var(--text-3)" }}>
              {tr("Belum ada routine. Klik", "No routines yet. Click")}{" "}
              <strong>{tr("Routine baru", "New routine")}</strong> {tr("untuk mulai.", "to start.")}
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {filteredRoutines.map((r) => {
                const selected = r.id === selectedId;
                const trigDef = getBlockDefinition(r.plan.trigger.block);
                const trigText = trigDef
                  ? trigDef.summarize(r.plan.trigger.params, lang)
                  : r.plan.trigger.block;
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setSelectedId(r.id)}
                    className="text-left p-3 rounded-[14px] border cursor-pointer transition-transform"
                    style={{
                      background: "var(--bg)",
                      borderColor: selected ? "var(--accent)" : "var(--border)",
                      opacity: r.status === "paused" ? 0.72 : 1
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[13px] truncate">{r.name}</span>
                      <span
                        className="text-[11px] px-2 py-0.5 rounded-full"
                        style={{
                          background:
                            r.status === "active"
                              ? "rgba(16,185,129,0.16)"
                              : r.status === "error" || r.status === "needs_attention"
                                ? "rgba(239,68,68,0.16)"
                                : "rgba(148,163,184,0.18)"
                        }}
                      >
                        {r.status}
                      </span>
                    </div>
                    <div className="text-[12px] mt-1 truncate" style={{ color: "var(--text-3)" }}>
                      {trigText}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </GlassPanel>

        <GlassPanel className="p-4 flex flex-col gap-3 min-h-[520px]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <NeuSegmented
              ariaLabel={tr("Mode penyusun", "Builder mode")}
              value={editorMode}
              onChange={setEditorMode}
              options={[
                { value: "chat", label: "Chat AI" },
                { value: "manual", label: "Manual" },
                {
                  value: "runs",
                  label: tr(`Riwayat (${selectedRuns.length})`, `Runs (${selectedRuns.length})`)
                }
              ]}
            />
            {selectedRoutine ? (
              <div className="flex items-center gap-1.5">
                <NeuButton
                  aria-label={tr("Jalankan sekarang", "Run now")}
                  disabled={busyAction !== null}
                  onClick={() => void handleRunNow()}
                >
                  <Play className="w-3.5 h-3.5" />
                </NeuButton>
                <NeuButton
                  aria-label={tr("Duplikat", "Duplicate")}
                  onClick={() => void handleDuplicate()}
                >
                  <Copy className="w-3.5 h-3.5" />
                </NeuButton>
                <NeuButton
                  aria-label={tr("Buka di editor n8n", "Open in n8n editor")}
                  onClick={() => void window.notulagentic.openN8nEditor()}
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                </NeuButton>
                <NeuButton
                  aria-label={tr("Hapus routine", "Delete routine")}
                  onClick={() => void handleDelete()}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </NeuButton>
              </div>
            ) : null}
          </div>

          {editorMode === "chat" ? (
            <div className="flex flex-col gap-3 flex-1">
              <div className="flex flex-col gap-1">
                <label className="text-[12px] font-medium flex items-center justify-between gap-2">
                  <span>{tr("Model penyusun", "Builder model")}</span>
                  <button
                    type="button"
                    className="text-[11px] underline bg-transparent border-0 cursor-pointer"
                    style={{ color: "var(--accent-link)" }}
                    onClick={() => setScreen("providers")}
                  >
                    {tr("Kelola provider & model", "Manage providers & models")}
                  </button>
                </label>
                <Select
                  value={builderProfileId || undefined}
                  onChange={setBuilderProfileId}
                  disabled={providers.length === 0}
                  placeholder={
                    providers.length === 0
                      ? tr(
                          "Belum ada provider LLM (pakai tab Manual)",
                          "No LLM provider yet (use the Manual tab)"
                        )
                      : undefined
                  }
                  options={providers.map((p) => ({
                    value: p.id,
                    label: p.label,
                    hint: p.defaultModel
                  }))}
                />
                <span className="text-[11px]" style={{ color: "var(--text-3)" }}>
                  {tr(
                    "Model kecil (≤ 8B) bisa salah menyusun rencana. Hasil selalu dicek sistem dan ditunjukkan ke kamu sebelum aktif.",
                    "Small models (≤ 8B) may build wrong plans. Every plan is validated and shown to you before it goes live."
                  )}
                </span>
              </div>

              <div className="flex-1 overflow-y-auto flex flex-col gap-2.5 pr-1 max-h-[320px]">
                {chatItems.length === 0 ? (
                  <div className="flex flex-col gap-2.5 py-4">
                    <div className="text-[13px]" style={{ color: "var(--text-2)" }}>
                      {tr(
                        "Ceritakan tugas rutinmu, nanti NotulAgentic yang menyusun langkah-langkahnya.",
                        "Describe your routine task and NotulAgentic builds the steps."
                      )}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {EXAMPLE_PROMPTS.map(([exId, exEn]) => tr(exId, exEn)).map((ex) => (
                        <button
                          key={ex}
                          type="button"
                          onClick={() => void handleSendChat(ex)}
                          className="text-left text-[12px] px-3 py-2 rounded-[12px] border cursor-pointer"
                          style={{ background: "var(--bg)", borderColor: "var(--border)" }}
                        >
                          {ex}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  chatItems.map((m) => (
                    <div
                      key={m.id}
                      className={`p-3 rounded-[14px] text-[13px] max-w-[90%] ${
                        m.role === "user" ? "self-end" : "self-start"
                      }`}
                      style={{
                        background:
                          m.role === "user"
                            ? "var(--accent)"
                            : m.responseType === "unsupported"
                              ? "rgba(245,158,11,0.14)"
                              : "var(--bg)",
                        color: m.role === "user" ? "var(--accent-text)" : "var(--text)"
                      }}
                    >
                      <div className="whitespace-pre-wrap">{m.content}</div>
                      {m.alternative ? (
                        <div className="mt-1.5 text-[12px] opacity-85">
                          {tr("Alternatif", "Alternative")}: {m.alternative}
                        </div>
                      ) : null}
                      {m.options && m.options.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5 mt-2">
                          {m.options.map((opt) => (
                            <NeuButton key={opt} onClick={() => void handleSendChat(opt)}>
                              {opt}
                            </NeuButton>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  ))
                )}
                {building ? (
                  <div
                    className="text-[12px] flex items-center gap-2"
                    style={{ color: "var(--text-3)" }}
                  >
                    <Sparkles className="w-3.5 h-3.5 animate-pulse" />{" "}
                    {tr("Menyusun dan memeriksa rencana...", "Building and checking the plan...")}
                  </div>
                ) : null}
              </div>

              <div className="flex gap-2 items-end">
                <textarea
                  rows={2}
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      void handleSendChat();
                    }
                  }}
                  placeholder={tr(
                    "Tulis permintaan routine… (Enter untuk kirim)",
                    "Describe the routine… (Enter to send)"
                  )}
                  className="neu-inset px-3 py-2 text-[13px] flex-1 resize-none"
                />
                <NeuButton
                  variant="primary"
                  disabled={building || !chatInput.trim()}
                  onClick={() => void handleSendChat()}
                >
                  <Send className="w-4 h-4" />
                </NeuButton>
              </div>
            </div>
          ) : null}

          {editorMode === "manual" ? (
            <div className="flex flex-col gap-3 text-[13px]">
              {!draftPlan ? (
                <NeuButton variant="primary" onClick={handleNewRoutine}>
                  <Wrench className="w-4 h-4" />{" "}
                  {tr("Mulai susun rencana manual", "Start a manual plan")}
                </NeuButton>
              ) : (
                <>
                  <label className="flex flex-col gap-1">
                    {tr("Nama routine", "Routine name")}
                    <input
                      value={draftPlan.name}
                      onChange={(e) =>
                        void handleManualPlanChange({ ...draftPlan, name: e.target.value })
                      }
                      className="neu-inset px-3 py-2"
                    />
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="flex flex-col gap-1">
                      {tr("Pemicu", "Trigger")}
                      <Select
                        value={draftPlan.trigger.block}
                        onChange={(blk) => {
                          const params =
                            blk === "trigger.schedule"
                              ? { frequency: "daily", time: "08:00", timezone: draftPlan.timezone }
                              : {};
                          void handleManualPlanChange({
                            ...draftPlan,
                            trigger: { id: "t1", block: blk, params }
                          });
                        }}
                        options={BLOCK_CATALOG.filter((b) => b.kind === "trigger").map((b) => ({
                          value: b.id,
                          label: lang === "en" ? b.titleEn : b.title
                        }))}
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      {tr("Jam (HH:mm)", "Time (HH:mm)")}
                      <input
                        value={String(draftPlan.trigger.params.time ?? "08:00")}
                        onChange={(e) =>
                          void handleManualPlanChange({
                            ...draftPlan,
                            trigger: {
                              ...draftPlan.trigger,
                              params: { ...draftPlan.trigger.params, time: e.target.value }
                            }
                          })
                        }
                        className="neu-inset px-3 py-2 font-mono-num"
                      />
                    </label>
                  </div>

                  <div className="flex flex-col gap-2">
                    <div className="font-semibold">
                      {tr(
                        `Langkah balok (${draftPlan.steps.length})`,
                        `Block steps (${draftPlan.steps.length})`
                      )}
                    </div>
                    {draftPlan.steps.map((step, idx) => (
                      <div
                        key={step.id}
                        className="p-2.5 rounded-[12px] border flex items-center justify-between gap-2"
                        style={{ background: "var(--bg)", borderColor: "var(--border)" }}
                      >
                        <span className="font-mono-num text-[12px]">
                          {idx + 1}. {step.block}
                        </span>
                        {step.block !== "output.history" ? (
                          <NeuButton
                            aria-label={tr(`Hapus ${step.block}`, `Remove ${step.block}`)}
                            onClick={() =>
                              void handleManualPlanChange({
                                ...draftPlan,
                                steps: draftPlan.steps.filter((_, i) => i !== idx)
                              })
                            }
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </NeuButton>
                        ) : null}
                      </div>
                    ))}
                    <div className="flex gap-2">
                      <div className="flex-1 min-w-0">
                        <Select
                          value={newBlockId}
                          onChange={setNewBlockId}
                          options={BLOCK_CATALOG.filter((b) => b.kind !== "trigger").map((b) => ({
                            value: b.id,
                            group: b.kind,
                            label: lang === "en" ? b.titleEn : b.title,
                            hint: b.id
                          }))}
                        />
                      </div>
                      <NeuButton
                        onClick={() => {
                          const blkId = newBlockId;
                          const newStep: BlockInstance = {
                            id: `s${Date.now().toString(36).slice(-4)}`,
                            block: blkId,
                            params:
                              blkId === "process.summarize"
                                ? { template: "default", mode: "deterministic" }
                                : {}
                          };
                          const nextSteps = [...draftPlan.steps];
                          const histIdx = nextSteps.findIndex((s) => s.block === "output.history");
                          if (histIdx >= 0) nextSteps.splice(histIdx, 0, newStep);
                          else nextSteps.push(newStep);
                          void handleManualPlanChange({ ...draftPlan, steps: nextSteps });
                        }}
                      >
                        <Plus className="w-4 h-4" /> {tr("Tambah", "Add")}
                      </NeuButton>
                    </div>
                  </div>
                </>
              )}
            </div>
          ) : null}

          {editorMode === "runs" ? (
            <div className="flex flex-col gap-2 max-h-[420px] overflow-y-auto" aria-live="polite">
              {selectedRuns.length === 0 ? (
                <div className="text-[13px] py-6 text-center" style={{ color: "var(--text-3)" }}>
                  {tr("Belum ada riwayat run untuk routine ini.", "No runs for this routine yet.")}
                </div>
              ) : (
                selectedRuns.map((run) => (
                  <div
                    key={run.id}
                    className="p-3 rounded-[12px] border flex flex-col gap-1 text-[12px]"
                    style={{ background: "var(--bg)", borderColor: "var(--border)" }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold">
                        {run.triggerKind} · {run.status}
                      </span>
                      <span style={{ color: "var(--text-3)" }}>
                        {new Date(run.startedAt).toLocaleString(locale)}
                      </span>
                    </div>
                    <div>
                      {tr("Item diproses", "Items processed")}: {run.itemsCount}
                    </div>
                    {run.error ? <div className="text-red-500">{run.error}</div> : null}
                    {run.jobIds.length > 0 ? (
                      <button
                        type="button"
                        onClick={() => setScreen("history")}
                        className="self-start underline bg-transparent border-0 cursor-pointer p-0 text-[12px]"
                        style={{ color: "var(--accent-link)" }}
                      >
                        {tr(
                          `Lihat hasil di Riwayat (${run.jobIds.length})`,
                          `View results in History (${run.jobIds.length})`
                        )}
                      </button>
                    ) : null}
                  </div>
                ))
              )}
            </div>
          ) : null}
        </GlassPanel>

        <GlassPanel className="p-4 flex flex-col gap-3">
          <h2 className="text-[15px] font-bold m-0 flex items-center gap-2">
            <CalendarClock className="w-4 h-4" /> {tr("Pratinjau rencana", "Plan preview")}
          </h2>

          {!draftPlan ? (
            <div className="text-[13px] py-8 text-center" style={{ color: "var(--text-3)" }}>
              {tr(
                "Rencana balok akan muncul di sini setelah disusun lewat chat atau tab Manual.",
                "The block plan appears here once built through chat or the Manual tab."
              )}
            </div>
          ) : (
            <>
              <div className="flex flex-col gap-2">
                {[draftPlan.trigger, ...draftPlan.steps].map((blk, i) => {
                  const def = getBlockDefinition(blk.block);
                  const isAdded = planDiff?.added.includes(blk.id);
                  const isChanged = planDiff?.changed.includes(blk.id);
                  return (
                    <motion.div
                      key={`${blk.id}-${i}`}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: i * 0.04, duration: 0.2 }}
                      className="p-3 rounded-[12px] border text-[12px]"
                      style={{
                        background: "var(--bg)",
                        borderColor: isChanged ? "var(--accent)" : "var(--border)",
                        borderLeftWidth: isChanged || isAdded ? 3 : 1
                      }}
                    >
                      <div className="flex items-center justify-between gap-2 font-semibold">
                        <span>{def ? (lang === "en" ? def.titleEn : def.title) : blk.block}</span>
                        {isAdded ? (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/20">
                            {tr("Baru", "New")}
                          </span>
                        ) : null}
                      </div>
                      <div style={{ color: "var(--text-2)" }}>
                        {def ? def.summarize(blk.params, lang) : blk.block}
                      </div>
                    </motion.div>
                  );
                })}
              </div>

              <div
                className="p-3.5 rounded-[14px] border flex flex-col gap-2 text-[12px]"
                style={{ background: "var(--bg)", borderColor: "var(--border)" }}
              >
                <div className="font-semibold flex items-center gap-1.5">
                  <Bot className="w-4 h-4" />{" "}
                  {tr("Model AI untuk routine ini", "AI model for this routine")}
                </div>
                <div style={{ color: "var(--text-3)" }}>
                  {tr(
                    "Dipakai oleh langkah ringkas, ekstrak tugas, klasifikasi, dan terjemah. Pilih Tanpa LLM agar routine tetap offline.",
                    "Used by the summarize, extract tasks, classify, and translate steps. Choose Without LLM to keep the routine offline."
                  )}
                </div>
                <ModelPicker
                  providers={providers}
                  value={routineModelChoice(draftPlan)}
                  allowNone
                  onChange={(next) =>
                    void handleManualPlanChange(withRoutineModel(draftPlan, next))
                  }
                />
              </div>

              {validationIssues.length > 0 ? (
                <div className="p-3 rounded-[12px] bg-red-500/10 border border-red-500/30 text-[12px] flex flex-col gap-1">
                  <div className="font-semibold text-red-500">
                    {tr(
                      `Validasi (${validationIssues.length} masalah):`,
                      `Validation (${validationIssues.length} issues):`
                    )}
                  </div>
                  {validationIssues.map((iss, idx) => (
                    <div key={idx}>• {iss.message}</div>
                  ))}
                </div>
              ) : null}

              {dryRunResult ? (
                <div
                  className="p-3 rounded-[12px] border text-[12px] flex flex-col gap-1"
                  style={{ background: "var(--bg)", borderColor: "var(--accent)" }}
                >
                  <div className="font-semibold flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5" />{" "}
                    {tr(
                      `Pratinjau uji coba (${dryRunResult.itemsCount} item)`,
                      `Dry run preview (${dryRunResult.itemsCount} items)`
                    )}
                  </div>
                  {dryRunResult.outputs.map((o, idx) => (
                    <div
                      key={idx}
                      className="whitespace-pre-wrap"
                      style={{ color: "var(--text-2)" }}
                    >
                      {String(o.preview ?? JSON.stringify(o))}
                    </div>
                  ))}
                </div>
              ) : null}

              <div
                className="p-3.5 rounded-[14px] border flex flex-col gap-2 text-[12px]"
                style={{ background: "var(--bg)", borderColor: "var(--border)" }}
              >
                <div className="font-semibold flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4" /> {tr("Kartu izin", "Permission card")}
                </div>
                {(permissions.length > 0
                  ? permissions
                  : [
                      {
                        key: "never",
                        category: "never",
                        label: tr(
                          "Tidak akan menghapus, memindahkan, atau mengubah email maupun file apa pun",
                          "Never deletes, moves, or edits any email or file"
                        )
                      }
                    ]
                ).map((perm) => (
                  <div key={perm.key} style={{ color: "var(--text-2)" }}>
                    • {perm.label}
                  </div>
                ))}
                <label className="flex items-center gap-2 pt-1 cursor-pointer font-medium">
                  <input
                    type="checkbox"
                    checked={permReviewed}
                    onChange={(e) => setPermReviewed(e.target.checked)}
                  />
                  {tr("Saya sudah meninjau izin ini", "I have reviewed these permissions")}
                </label>
              </div>

              <div className="flex flex-wrap gap-2">
                <NeuButton disabled={busyAction !== null} onClick={() => void handleDryRun()}>
                  <Bot className="w-4 h-4" />{" "}
                  {busyAction === "dry-run"
                    ? tr("Menguji...", "Testing...")
                    : tr("Uji coba", "Dry run")}
                </NeuButton>
                {selectedRoutine?.status === "active" ? (
                  <NeuButton disabled={busyAction !== null} onClick={() => void handlePause()}>
                    <Pause className="w-4 h-4" /> {tr("Jeda", "Pause")}
                  </NeuButton>
                ) : (
                  <NeuButton
                    variant="primary"
                    disabled={!permReviewed || validationIssues.length > 0 || busyAction !== null}
                    onClick={() => void handleActivate()}
                  >
                    <Play className="w-4 h-4" />{" "}
                    {busyAction === "activate"
                      ? tr("Memasang...", "Deploying...")
                      : tr("Aktifkan", "Activate")}
                  </NeuButton>
                )}
              </div>
            </>
          )}
        </GlassPanel>
      </div>
    </div>
  );
}
