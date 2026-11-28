import { useEffect, useState } from "react";
import { ArrowLeft, Play, ShieldAlert } from "lucide-react";
import type { ProviderProfile, ResultMode } from "@notulagentic/shared";
import { TRANSLATIONS } from "../i18n/translations";
import { useUiStore } from "../store/uiStore";
import { GlassPanel, NeuButton } from "../components/ui/Primitives";

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function ReadyScreen() {
  const { lang, selectedFile, setScreen, setActiveJob, pushToast } = useUiStore();
  const t = TRANSLATIONS[lang];
  const [template, setTemplate] = useState("standard");
  const [providers, setProviders] = useState<ProviderProfile[]>([]);
  const [selectedModeKey, setSelectedModeKey] = useState<string>("deterministic");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    void window.notulagentic
      .listProviders()
      .then(setProviders)
      .catch(() => {});
  }, []);

  if (!selectedFile) {
    return null;
  }

  const chosenProvider = providers.find((p) => p.id === selectedModeKey) ?? null;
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
      const mode: ResultMode = chosenProvider
        ? {
            kind: "llm",
            provider: chosenProvider.label,
            model: chosenProvider.defaultModel,
            profileId: chosenProvider.id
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
      pushToast("error", err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center gap-3">
        <NeuButton onClick={() => setScreen("home")}>
          <ArrowLeft className="w-4 h-4" />
          {t.back}
        </NeuButton>
        <h1 className="text-[22px] font-bold m-0">{t.readyTitle}</h1>
      </div>

      <GlassPanel className="p-6 flex flex-col gap-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <div className="text-[12px]" style={{ color: "var(--text-3)" }}>
              File
            </div>
            <div className="font-semibold text-[15px] mt-0.5 break-all">{selectedFile.fileName}</div>
          </div>
          <div>
            <div className="text-[12px]" style={{ color: "var(--text-3)" }}>
              {t.detectedType}
            </div>
            <div className="font-medium text-[15px] mt-0.5 uppercase">
              {selectedFile.detected.inputType} ({selectedFile.detected.format})
            </div>
          </div>
          <div>
            <div className="text-[12px]" style={{ color: "var(--text-3)" }}>
              {t.fileSize}
            </div>
            <div className="font-mono-num text-[15px] mt-0.5">
              {formatSize(selectedFile.detected.sizeBytes)}
            </div>
          </div>
        </div>

        <div
          className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t"
          style={{ borderColor: "var(--border)" }}
        >
          <label className="flex flex-col gap-1 text-[12px]" style={{ color: "var(--text-3)" }}>
            {t.modeLabel}
            <select
              value={selectedModeKey}
              onChange={(e) => setSelectedModeKey(e.target.value)}
              className="neu-inset px-3 py-2 text-[14px] min-h-[40px]"
            >
              <option value="deterministic">{t.modeDeterministic}</option>
              {providers.map((p) => (
                <option key={p.id} value={p.id}>
                  LLM: {p.label} · {p.defaultModel}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1 text-[12px]" style={{ color: "var(--text-3)" }}>
            {t.templateLabel}
            <select
              value={template}
              onChange={(e) => setTemplate(e.target.value)}
              className="neu-inset px-3 py-2 text-[14px] min-h-[40px]"
            >
              <option value="standard">{t.templateDefault}</option>
              <option value="formal">{t.templateFormal}</option>
            </select>
          </label>
        </div>
      </GlassPanel>

      {isCloud ? (
        <GlassPanel strong className="p-4 flex items-start gap-3">
          <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5" style={{ color: "var(--warn)" }} />
          <div className="text-[13px]">
            <strong>Yang akan dikirim ke luar ({chosenProvider.label}):</strong>{" "}
            {selectedFile.detected.inputType === "data"
              ? "Hanya ringkasan statistik yang sudah dihitung kode, bukan data mentah spreadsheet."
              : "Potongan teks isi file untuk diringkas."}
          </div>
        </GlassPanel>
      ) : null}

      {selectedFile.detected.inputType === "data" ? (
        <GlassPanel className="p-5 border-l-4" strong>
          <h2 className="text-[15px] font-semibold m-0 mb-2">{t.dataPanelTitle}</h2>
          <p className="text-[13px] m-0 mb-2" style={{ color: "var(--text-2)" }}>
            {t.dataPanelBody}
          </p>
          <p className="text-[13px] m-0 font-medium">{t.dataPanelConclusion}</p>
        </GlassPanel>
      ) : null}

      <div className="flex justify-end">
        <NeuButton variant="primary" disabled={submitting} onClick={() => void handleProcess()}>
          <Play className="w-4 h-4" />
          {t.processNow}
        </NeuButton>
      </div>
    </div>
  );
}
