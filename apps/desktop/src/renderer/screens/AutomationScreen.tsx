import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Bot,
  CalendarClock,
  CheckCircle2,
  Copy,
  ExternalLink,
  Info,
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
  type PermissionEntry,
  type ProviderProfile,
  type RoutinePlan,
  type RoutineRecord,
  type RoutineRunRecord,
  type ValidationIssue
} from "@notulagentic/shared";
import { useUiStore } from "../store/uiStore";
import { GlassPanel, NeuButton, NeuSegmented } from "../components/ui/Primitives";

const EXAMPLE_PROMPTS = [
  "Tiap jam 8 pagi rangkum PDF yang masuk ke email saya kemarin",
  "Tiap jam 12 malam rangkum grup Telegram Tim Proyek hari ini",
  "Tiap Jumat jam 5 sore gabungkan semua hasil minggu ini jadi satu laporan",
  "Kalau ada file Excel baru di folder Laporan, buat statistiknya",
  "Tiap Senin hitung total invoice minggu lalu, kirim ke Telegram kalau lebih dari 10 juta"
];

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
      { id: "s3", block: "process.summarize", params: { template: "default", mode: "deterministic" } },
      { id: "s4", block: "output.history", params: {} }
    ],
    missedRunPolicy: "ask"
  };
}

export function AutomationScreen() {
  const { lang, setScreen, pushToast } = useUiStore();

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
  const [filter, setFilter] = useState<"all" | "active" | "paused" | "issues">("all");
  const [editorMode, setEditorMode] = useState<"chat" | "manual" | "runs">("chat");

  const [builderProfileId, setBuilderProfileId] = useState<string>("");
  const [chatInput, setChatInput] = useState("");
  const [chatItems, setChatItems] = useState<ChatItem[]>([]);
  const [building, setBuilding] = useState(false);

  const [draftPlan, setDraftPlan] = useState<RoutinePlan | null>(null);
  const [planDiff, setPlanDiff] = useState<{ added: string[]; changed: string[]; removed: string[] } | null>(null);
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

  const loadRoutineDetail = useCallback(async (id: string) => {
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
    setPermReviewed(detail.routine.status === "active");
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

  async function handleEnableLoginItem() {
    await window.notulagentic.setLoginItem(true);
    pushToast("success", "NotulAgentic diatur berjalan otomatis saat login.");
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
      pushToast("error", err instanceof Error ? err.message : String(err));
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
          ? `Uji coba gagal: ${res.run.error}`
          : `Uji coba selesai (${res.run.itemsCount} item).`
      );
      await loadRoutineDetail(id);
    } catch (err) {
      pushToast("error", err instanceof Error ? err.message : String(err));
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
      pushToast("success", "Routine aktif dan terpublikasi di n8n.");
      await loadAll();
      await loadRoutineDetail(id);
    } catch (err) {
      pushToast("error", err instanceof Error ? err.message : String(err));
    } finally {
      setBusyAction(null);
    }
  }

  async function handlePause() {
    if (!selectedId) return;
    setBusyAction("pause");
    try {
      await window.notulagentic.pauseRoutine(selectedId);
      pushToast("info", "Routine dijeda.");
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
          ? `Gagal: ${res.run.error}`
          : `Routine selesai (${res.run.itemsCount} item diproses).`
      );
      await loadAll();
      await loadRoutineDetail(selectedId);
    } catch (err) {
      pushToast("error", err instanceof Error ? err.message : String(err));
    } finally {
      setBusyAction(null);
    }
  }

  async function handleDuplicate() {
    if (!draftPlan) return;
    const copyPlan: RoutinePlan = { ...draftPlan, name: `${draftPlan.name} (Salinan)` };
    const created = await window.notulagentic.createRoutine({
      plan: copyPlan,
      allowInvalidDraft: true
    });
    if (created.routine) {
      setSelectedId(created.routine.id);
      await loadAll();
      pushToast("success", "Routine diduplikasi sebagai draft.");
    }
  }

  async function handleDelete() {
    if (!selectedId) return;
    await window.notulagentic.deleteRoutine(selectedId);
    setSelectedId(null);
    setDraftPlan(null);
    setSelectedRuns([]);
    await loadAll();
    pushToast("info", "Routine dihapus.");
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
              ? `${missedRuns.length} routine terlewat`
              : activeCount > 0
                ? `Penjadwal aktif · ${activeCount} routine`
                : "Penjadwal siaga"}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <NeuButton aria-label="Info self-hosted" onClick={() => setBannerOpen(true)}>
            <Info className="w-4 h-4" />
          </NeuButton>
          <NeuButton variant="primary" onClick={handleNewRoutine}>
            <Plus className="w-4 h-4" /> Routine baru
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
                <Server className="w-4 h-4" /> Routine berjalan di perangkat ini
              </div>
              <p className="m-0 text-[13px]" style={{ color: "var(--text-2)" }}>
                NotulAgentic bersifat self-hosted: tidak ada server kami yang menjalankan routine-mu.
                Agar routine berjalan sesuai jadwal:
              </p>
              <ul className="m-0 pl-5 text-[13px] flex flex-col gap-1" style={{ color: "var(--text-2)" }}>
                <li>
                  Perangkat harus <strong>menyala dan tidak dalam mode sleep</strong>.
                </li>
                <li>
                  NotulAgentic harus <strong>terbuka atau berjalan di system tray</strong>.
                </li>
                <li>
                  Untuk sumber online (email, Telegram), perangkat harus{" "}
                  <strong>terhubung ke internet</strong>.
                </li>
              </ul>
              <p className="m-0 text-[13px]" style={{ color: "var(--text-2)" }}>
                Jika perangkat mati saat jadwal tiba, routine tidak berjalan. Saat NotulAgentic dibuka
                lagi, kamu akan ditawari untuk menjalankan routine yang terlewat.
              </p>
              <p className="m-0 text-[13px]" style={{ color: "var(--text-2)" }}>
                Khusus Telegram: Telegram hanya menyimpan pesan untuk bot selama{" "}
                <strong>24 jam</strong>. Jika NotulAgentic mati lebih dari 24 jam, pesan pada rentang
                itu tidak bisa diambil lagi.
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                <NeuButton variant="primary" onClick={() => void handleDismissBanner()}>
                  Saya mengerti
                </NeuButton>
                <NeuButton onClick={() => void handleEnableLoginItem()}>
                  Atur agar jalan saat login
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
              {missedRuns.length} routine terlewat saat perangkat mati
            </div>
            <NeuButton onClick={() => setMissedDialogOpen(false)}>Lewati semua</NeuButton>
          </div>
          <div className="flex flex-col gap-2">
            {missedRuns.map((m, idx) => (
              <div
                key={`${m.routineId}-${idx}`}
                className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-[12px]"
                style={{ background: "var(--bg)" }}
              >
                <div className="text-[13px]">
                  <strong>{m.routineName}</strong> · jadwal{" "}
                  {new Date(m.scheduledFor).toLocaleString("id-ID")}
                </div>
                <NeuButton
                  variant="primary"
                  onClick={async () => {
                    await window.notulagentic.runRoutineNow(m.routineId, {
                      triggerKind: "catchup",
                      scheduledFor: m.scheduledFor
                    });
                    setMissedRuns((prev) => prev.filter((_, i) => i !== idx));
                    pushToast("success", `Run susulan ${m.routineName} dijalankan.`);
                  }}
                >
                  Jalankan sekarang
                </NeuButton>
              </div>
            ))}
          </div>
        </GlassPanel>
      ) : null}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        <GlassPanel className="xl:col-span-3 p-4 flex flex-col gap-3">
          <NeuSegmented
            ariaLabel="Filter routine"
            value={filter}
            onChange={setFilter}
            options={[
              { value: "all", label: "Semua" },
              { value: "active", label: "Aktif" },
              { value: "paused", label: "Dijeda" },
              { value: "issues", label: "Masalah" }
            ]}
          />

          {filteredRoutines.length === 0 ? (
            <div className="text-[13px] py-6 text-center" style={{ color: "var(--text-3)" }}>
              Belum ada routine. Klik <strong>Routine baru</strong> untuk mulai.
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

        <GlassPanel className="xl:col-span-5 p-4 flex flex-col gap-3 min-h-[520px]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <NeuSegmented
              ariaLabel="Mode penyusun"
              value={editorMode}
              onChange={setEditorMode}
              options={[
                { value: "chat", label: "Chat AI" },
                { value: "manual", label: "Manual" },
                { value: "runs", label: `Riwayat (${selectedRuns.length})` }
              ]}
            />
            {selectedRoutine ? (
              <div className="flex items-center gap-1.5">
                <NeuButton
                  aria-label="Jalankan sekarang"
                  disabled={busyAction !== null}
                  onClick={() => void handleRunNow()}
                >
                  <Play className="w-3.5 h-3.5" />
                </NeuButton>
                <NeuButton aria-label="Duplikat" onClick={() => void handleDuplicate()}>
                  <Copy className="w-3.5 h-3.5" />
                </NeuButton>
                <NeuButton
                  aria-label="Buka di editor n8n"
                  onClick={() => void window.notulagentic.openN8nEditor()}
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                </NeuButton>
                <NeuButton aria-label="Hapus routine" onClick={() => void handleDelete()}>
                  <Trash2 className="w-3.5 h-3.5" />
                </NeuButton>
              </div>
            ) : null}
          </div>

          {editorMode === "chat" ? (
            <div className="flex flex-col gap-3 flex-1">
              <div className="flex flex-col gap-1">
                <label className="text-[12px] font-medium flex items-center justify-between gap-2">
                  <span>Model penyusun</span>
                  <button
                    type="button"
                    className="text-[11px] underline bg-transparent border-0 cursor-pointer"
                    style={{ color: "var(--accent-link)" }}
                    onClick={() => setScreen("settings")}
                  >
                    Kelola Koneksi & Model
                  </button>
                </label>
                <select
                  value={builderProfileId}
                  onChange={(e) => setBuilderProfileId(e.target.value)}
                  className="neu-inset px-3 py-2 min-h-[38px] text-[13px]"
                >
                  {providers.length === 0 ? (
                    <option value="">Belum ada profil LLM (gunakan tab Manual)</option>
                  ) : (
                    providers.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.label} · {p.defaultModel}
                      </option>
                    ))
                  )}
                </select>
                <span className="text-[11px]" style={{ color: "var(--text-3)" }}>
                  Model kecil (≤ 8B) bisa salah menyusun rencana. Hasil selalu dicek sistem dan
                  ditunjukkan ke kamu sebelum aktif.
                </span>
              </div>

              <div className="flex-1 overflow-y-auto flex flex-col gap-2.5 pr-1 max-h-[320px]">
                {chatItems.length === 0 ? (
                  <div className="flex flex-col gap-2.5 py-4">
                    <div className="text-[13px]" style={{ color: "var(--text-2)" }}>
                      Ceritakan tugas rutinmu, nanti NotulAgentic yang menyusun langkah-langkahnya.
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {EXAMPLE_PROMPTS.map((ex) => (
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
                          Alternatif: {m.alternative}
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
                  <div className="text-[12px] flex items-center gap-2" style={{ color: "var(--text-3)" }}>
                    <Sparkles className="w-3.5 h-3.5 animate-pulse" /> Menyusun dan memeriksa rencana...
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
                  placeholder="Tulis permintaan routine… (Enter untuk kirim)"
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
                  <Wrench className="w-4 h-4" /> Mulai susun rencana manual
                </NeuButton>
              ) : (
                <>
                  <label className="flex flex-col gap-1">
                    Nama routine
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
                      Pemicu
                      <select
                        value={draftPlan.trigger.block}
                        onChange={(e) => {
                          const blk = e.target.value;
                          const params =
                            blk === "trigger.schedule"
                              ? { frequency: "daily", time: "08:00", timezone: draftPlan.timezone }
                              : {};
                          void handleManualPlanChange({
                            ...draftPlan,
                            trigger: { id: "t1", block: blk, params }
                          });
                        }}
                        className="neu-inset px-3 py-2"
                      >
                        {BLOCK_CATALOG.filter((b) => b.kind === "trigger").map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.title}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="flex flex-col gap-1">
                      Jam (HH:mm)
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
                    <div className="font-semibold">Langkah balok ({draftPlan.steps.length})</div>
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
                            aria-label={`Hapus ${step.block}`}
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
                      <select
                        id="add-block-select"
                        defaultValue="process.summarize"
                        className="neu-inset px-3 py-2 flex-1"
                      >
                        {BLOCK_CATALOG.filter((b) => b.kind !== "trigger").map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.kind}: {b.title} ({b.id})
                          </option>
                        ))}
                      </select>
                      <NeuButton
                        onClick={() => {
                          const el = document.getElementById("add-block-select") as HTMLSelectElement | null;
                          const blkId = el?.value ?? "process.summarize";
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
                        <Plus className="w-4 h-4" /> Tambah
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
                  Belum ada riwayat run untuk routine ini.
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
                        {new Date(run.startedAt).toLocaleString("id-ID")}
                      </span>
                    </div>
                    <div>Item diproses: {run.itemsCount}</div>
                    {run.error ? <div className="text-red-500">{run.error}</div> : null}
                    {run.jobIds.length > 0 ? (
                      <button
                        type="button"
                        onClick={() => setScreen("history")}
                        className="self-start underline bg-transparent border-0 cursor-pointer p-0 text-[12px]"
                        style={{ color: "var(--accent-link)" }}
                      >
                        Lihat hasil di Riwayat ({run.jobIds.length})
                      </button>
                    ) : null}
                  </div>
                ))
              )}
            </div>
          ) : null}
        </GlassPanel>

        <GlassPanel className="xl:col-span-4 p-4 flex flex-col gap-3">
          <h2 className="text-[15px] font-bold m-0 flex items-center gap-2">
            <CalendarClock className="w-4 h-4" /> Pratinjau Rencana
          </h2>

          {!draftPlan ? (
            <div className="text-[13px] py-8 text-center" style={{ color: "var(--text-3)" }}>
              Rencana balok akan muncul di sini setelah disusun lewat chat atau tab Manual.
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
                        <span>{def ? def.title : blk.block}</span>
                        {isAdded ? (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/20">
                            Baru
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

              {validationIssues.length > 0 ? (
                <div className="p-3 rounded-[12px] bg-red-500/10 border border-red-500/30 text-[12px] flex flex-col gap-1">
                  <div className="font-semibold text-red-500">
                    Validasi ({validationIssues.length} masalah):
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
                    <CheckCircle2 className="w-3.5 h-3.5" /> Pratinjau Uji Coba ({dryRunResult.itemsCount} item)
                  </div>
                  {dryRunResult.outputs.map((o, idx) => (
                    <div key={idx} className="whitespace-pre-wrap" style={{ color: "var(--text-2)" }}>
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
                  <ShieldCheck className="w-4 h-4" /> Kartu Izin
                </div>
                {(permissions.length > 0
                  ? permissions
                  : [
                      {
                        key: "never",
                        category: "never",
                        label: "Tidak akan menghapus, memindahkan, atau mengubah email maupun file apa pun"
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
                  Saya sudah meninjau izin ini
                </label>
              </div>

              <div className="flex flex-wrap gap-2">
                <NeuButton disabled={busyAction !== null} onClick={() => void handleDryRun()}>
                  <Bot className="w-4 h-4" /> {busyAction === "dry-run" ? "Menguji..." : "Uji coba"}
                </NeuButton>
                {selectedRoutine?.status === "active" ? (
                  <NeuButton disabled={busyAction !== null} onClick={() => void handlePause()}>
                    <Pause className="w-4 h-4" /> Jeda
                  </NeuButton>
                ) : (
                  <NeuButton
                    variant="primary"
                    disabled={!permReviewed || validationIssues.length > 0 || busyAction !== null}
                    onClick={() => void handleActivate()}
                  >
                    <Play className="w-4 h-4" />{" "}
                    {busyAction === "activate" ? "Memasang..." : "Aktifkan"}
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
