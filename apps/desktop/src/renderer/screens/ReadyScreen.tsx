import { useState } from "react";
import { ArrowLeft, Play } from "lucide-react";
import { TRANSLATIONS } from "../i18n/translations";
import { useUiStore } from "../store/uiStore";
import { GlassPanel, ModeBadge, NeuButton } from "../components/ui/Primitives";

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function ReadyScreen() {
  const { lang, selectedFile, setScreen, setActiveJob, pushToast } = useUiStore();
  const t = TRANSLATIONS[lang];
  const [template, setTemplate] = useState("standard");
  const [submitting, setSubmitting] = useState(false);

  if (!selectedFile) {
    return null;
  }

  async function handleProcess() {
    if (!selectedFile) return;
    setSubmitting(true);
    try {
      const job = await window.notulagentic.createJob({
        filePath: selectedFile.filePath,
        inputType: selectedFile.detected.inputType,
        mode: { kind: "deterministic" },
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

        <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t" style={{ borderColor: "var(--border)" }}>
          <div>
            <div className="text-[12px] mb-1" style={{ color: "var(--text-3)" }}>
              {t.modeLabel}
            </div>
            <ModeBadge mode={{ kind: "deterministic" }} label={t.modeDeterministic} />
          </div>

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
