import { useEffect, useState } from "react";
import { ArrowLeft, Play, ShieldAlert } from "lucide-react";
import type { ModelChoice, ProviderProfile, ResultMode } from "@notulagentic/shared";
import { ModelPicker } from "../components/ModelPicker";
import { errorText } from "../lib/errorText";
import { useText } from "../i18n/useText";
import { useUiStore } from "../store/uiStore";
import { GlassPanel, NeuButton } from "../components/ui/Primitives";

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function ReadyScreen() {
  const { selectedFile, runtime, setScreen, setActiveJob, pushToast } = useUiStore();
  const tr = useText();
  const [template, setTemplate] = useState("standard");
  const [providers, setProviders] = useState<ProviderProfile[]>([]);
  const [choice, setChoice] = useState<ModelChoice | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const inputType = selectedFile?.detected.inputType;
  const n8nReady = runtime.n8n === "ready" && runtime.workflow === "ready";

  useEffect(() => {
    if (!inputType) return;
    void Promise.all([
      window.notulagentic.listProviders(),
      window.notulagentic.getModelAssignments()
    ])
      .then(([list, assignments]) => {
        setProviders(list);
        const assigned = assignments[inputType];
        setChoice(assigned && list.some((p) => p.id === assigned.profileId) ? assigned : null);
      })
      .catch(() => {});
  }, [inputType]);

  if (!selectedFile) {
    return null;
  }

  const chosenProvider = providers.find((p) => p.id === choice?.profileId) ?? null;
  const isCloud =
    chosenProvider !== null &&
    chosenProvider.preset !== "ollama" &&
    chosenProvider.preset !== "lmstudio" &&
    !chosenProvider.baseUrl.includes("127.0.0.1") &&
    !chosenProvider.baseUrl.includes("localhost");

  async function handleProcess() {
    if (!selectedFile) return;
    setSubmitting(true);
    try {
      const mode: ResultMode =
        chosenProvider && choice
          ? {
              kind: "llm",
              provider: chosenProvider.label,
              model: choice.model.trim() || chosenProvider.defaultModel,
              profileId: chosenProvider.id,
              effort: choice.effort
            }
          : { kind: "deterministic" };

      const job = await window.notulagentic.createJob({
        filePath: selectedFile.filePath,
        inputType: selectedFile.detected.inputType,
        mode,
        template
      });
      setActiveJob(job.id, job, null);
      setScreen("processing");
    } catch (err) {
      pushToast("error", errorText(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center gap-3">
        <NeuButton onClick={() => setScreen("home")}>
          <ArrowLeft className="w-4 h-4" />
          {tr("Kembali", "Back")}
        </NeuButton>
        <h1 className="text-[22px] font-bold m-0">{tr("Siap diproses", "Ready to process")}</h1>
      </div>

      <GlassPanel className="p-6 flex flex-col gap-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <div className="text-[12px]" style={{ color: "var(--text-3)" }}>
              {tr("File", "File")}
            </div>
            <div className="font-semibold text-[15px] mt-0.5 break-all">{selectedFile.fileName}</div>
          </div>
          <div>
            <div className="text-[12px]" style={{ color: "var(--text-3)" }}>
              {tr("Jenis terdeteksi", "Detected type")}
            </div>
            <div className="font-medium text-[15px] mt-0.5 uppercase">
              {selectedFile.detected.inputType} ({selectedFile.detected.format})
            </div>
          </div>
          <div>
            <div className="text-[12px]" style={{ color: "var(--text-3)" }}>
              {tr("Ukuran file", "File size")}
            </div>
            <div className="font-mono-num text-[15px] mt-0.5">
              {formatSize(selectedFile.detected.sizeBytes)}
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-4 pt-3 border-t" style={{ borderColor: "var(--border)" }}>
          <div className="flex flex-col gap-1.5">
            <div className="text-[12px]" style={{ color: "var(--text-3)" }}>
              {tr("Mode pemrosesan", "Processing mode")}
            </div>
            <ModelPicker providers={providers} value={choice} allowNone onChange={setChoice} />
            {providers.length === 0 ? (
              <button
                type="button"
                onClick={() => setScreen("providers")}
                className="self-start p-0 border-0 bg-transparent cursor-pointer text-[12px] underline"
                style={{ color: "var(--accent-link)" }}
              >
                {tr(
                  "Mau ringkasan dengan LLM? Sambungkan provider di Konek Provider.",
                  "Want LLM summaries? Connect a provider in Connect Provider."
                )}
              </button>
            ) : null}
          </div>

          <label
            className="flex flex-col gap-1 text-[12px] md:max-w-sm"
            style={{ color: "var(--text-3)" }}
          >
            {tr("Template hasil", "Result template")}
            <select
              value={template}
              onChange={(e) => setTemplate(e.target.value)}
              className="neu-inset px-3 py-2 text-[14px] min-h-[40px]"
            >
              <option value="standard">
                {tr("Standar (ringkasan + poin + tugas)", "Standard (summary + points + tasks)")}
              </option>
              <option value="formal">{tr("Notulen formal", "Formal minutes")}</option>
            </select>
          </label>
        </div>
      </GlassPanel>

      {isCloud ? (
        <GlassPanel strong className="p-4 flex items-start gap-3">
          <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5" style={{ color: "var(--warn)" }} />
          <div className="text-[13px]">
            <strong>
              {tr("Yang akan dikirim ke luar", "What leaves your laptop")} ({chosenProvider.label}):
            </strong>{" "}
            {selectedFile.detected.inputType === "data"
              ? tr(
                  "Hanya ringkasan statistik yang sudah dihitung kode, bukan data mentah spreadsheet.",
                  "Only statistics computed by code, never the raw spreadsheet data."
                )
              : tr(
                  "Potongan teks isi file untuk diringkas.",
                  "Text chunks from the file, for summarizing."
                )}
          </div>
        </GlassPanel>
      ) : null}

      {selectedFile.detected.inputType === "data" ? (
        <GlassPanel className="p-5 border-l-4" strong>
          <h2 className="text-[15px] font-semibold m-0 mb-2">
            {tr(
              "Untuk file data, angka selalu dihitung tanpa LLM.",
              "For data files, numbers are always computed without an LLM."
            )}
          </h2>
          <p className="text-[13px] m-0 mb-2" style={{ color: "var(--text-2)" }}>
            {tr(
              "Total, rata-rata, tren, dan data aneh dihitung oleh rumus sehingga pasti tepat. LLM tidak pernah menghitung angka karena bisa salah hitung atau mengarang. Jika LLM aktif, ia hanya menjelaskan hasil hitungan dalam kalimat.",
              "Totals, averages, trends, and outliers are computed by formulas so they stay exact. The LLM never computes numbers. When enabled, it only explains the computed summary."
            )}
          </p>
          <p className="text-[13px] m-0 font-medium">
            {tr(
              "Kesimpulan: angka selalu dihitung tanpa LLM. Nyalakan LLM jika butuh penjelasan siap tempel ke laporan atau email; matikan jika data rahasia dan cukup butuh tabel serta grafik.",
              "Summary: numbers are always calculated deterministically. Enable an LLM for narrative prose; keep it off for confidential spreadsheets."
            )}
          </p>
        </GlassPanel>
      ) : null}

      <div className="flex flex-wrap items-center justify-end gap-3">
        {n8nReady ? null : (
          <span className="text-[13px]" style={{ color: "var(--text-3)" }}>
            {tr("Menunggu n8n selesai disiapkan…", "Waiting for n8n to finish starting…")}
          </span>
        )}
        <NeuButton
          variant="primary"
          disabled={submitting || !n8nReady}
          onClick={() => void handleProcess()}
        >
          <Play className="w-4 h-4" />
          {tr("Proses sekarang", "Process now")}
        </NeuButton>
      </div>
    </div>
  );
}
