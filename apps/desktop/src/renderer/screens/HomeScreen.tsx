import { useEffect, useState, type DragEvent } from "react";
import { FileSpreadsheet, FileText, MessageSquare, Mic, Upload } from "lucide-react";
import type { JobRecord } from "@notulagentic/shared";
import { TRANSLATIONS } from "../i18n/translations";
import { useUiStore } from "../store/uiStore";
import {
  GlassPanel,
  Modal,
  ModeBadge,
  NeuButton
} from "../components/ui/Primitives";
import { TradeoffTable } from "../components/ui/DataViews";

function inputIcon(type: JobRecord["inputType"]) {
  if (type === "data") return <FileSpreadsheet className="w-5 h-5" />;
  if (type === "chat") return <MessageSquare className="w-5 h-5" />;
  if (type === "meeting") return <Mic className="w-5 h-5" />;
  return <FileText className="w-5 h-5" />;
}

export function HomeScreen() {
  const { lang, setSelectedFile, setScreen, setActiveJob, pushToast } = useUiStore();
  const t = TRANSLATIONS[lang];
  const [recentJobs, setRecentJobs] = useState<JobRecord[]>([]);
  const [dragging, setDragging] = useState(false);
  const [waGuideOpen, setWaGuideOpen] = useState(false);
  const [tradeoffOpen, setTradeoffOpen] = useState(false);

  useEffect(() => {
    void window.notulagentic
      .listJobs({ status: "completed" })
      .then((list) => setRecentJobs(list.slice(0, 6)))
      .catch(() => {});
  }, []);

  async function selectFilePath(filePath: string) {
    try {
      const detected = await window.notulagentic.detectFile(filePath);
      const parts = filePath.split(/[/\\]/);
      const fileName = parts[parts.length - 1] ?? filePath;
      setSelectedFile({ filePath, fileName, detected });
      setScreen("ready");
    } catch (err) {
      pushToast("error", err instanceof Error ? err.message : String(err));
    }
  }

  async function handleBrowse() {
    const filePath = await window.notulagentic.openFileDialog();
    if (filePath) {
      await selectFilePath(filePath);
    }
  }

  async function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files[0] as (File & { path?: string }) | undefined;
    if (file?.path) {
      await selectFilePath(file.path);
    } else {
      pushToast("warning", "Gunakan tombol Pilih file untuk memilih dokumen dari komputer.");
    }
  }

  async function openExistingJob(jobId: string) {
    try {
      const data = await window.notulagentic.getJob(jobId);
      setActiveJob(jobId, data.job, data.result);
      setScreen("result");
    } catch (err) {
      pushToast("error", err instanceof Error ? err.message : String(err));
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[24px] font-bold m-0">{t.greeting}</h1>
          <p className="text-[14px] m-0 mt-1" style={{ color: "var(--text-2)" }}>
            100% lokal di perangkat Anda. Angka dihitung kode, setiap poin memiliki sumber.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <ModeBadge mode={{ kind: "deterministic" }} label={t.modeDeterministic} />
          <NeuButton onClick={() => setTradeoffOpen(true)}>{t.compareModes}</NeuButton>
        </div>
      </div>

      <div
        role="button"
        tabIndex={0}
        onClick={() => void handleBrowse()}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            void handleBrowse();
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => void handleDrop(e)}
        className="neu-inset p-10 flex flex-col items-center justify-center text-center gap-3 cursor-pointer"
        style={{
          borderColor: dragging ? "var(--accent)" : "var(--border)",
          borderWidth: dragging ? 2 : 1
        }}
      >
        <div
          className="w-14 h-14 rounded-2xl flex items-center justify-center"
          style={{ background: "var(--glass-strong)", color: "var(--accent)" }}
        >
          <Upload className="w-7 h-7" />
        </div>
        <div className="text-[16px] font-semibold">{t.dropzoneTitle}</div>
        <div className="text-[13px] max-w-md" style={{ color: "var(--text-2)" }}>
          {t.dropzoneHint}
        </div>
        <div className="flex items-center gap-4 mt-2 text-[13px]" style={{ color: "var(--text-3)" }}>
          <span className="inline-flex items-center gap-1">
            <FileText className="w-4 h-4" /> {t.typeDocument}
          </span>
          <span className="inline-flex items-center gap-1">
            <FileSpreadsheet className="w-4 h-4" /> {t.typeData}
          </span>
          <span className="inline-flex items-center gap-1">
            <MessageSquare className="w-4 h-4" /> {t.typeChat}
          </span>
        </div>
      </div>

      <div className="flex items-center justify-between">
        <h2 className="text-[18px] font-semibold m-0">{t.recentResults}</h2>
        <button
          type="button"
          onClick={() => setWaGuideOpen(true)}
          className="bg-transparent border-0 text-[13px] font-medium underline cursor-pointer"
          style={{ color: "var(--accent-link)" }}
        >
          {t.waGuideLink}
        </button>
      </div>

      {recentJobs.length === 0 ? (
        <GlassPanel className="p-8 text-center">
          <p className="m-0 text-[14px]" style={{ color: "var(--text-2)" }}>
            {t.emptyHistory}
          </p>
        </GlassPanel>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {recentJobs.map((job) => (
            <button
              key={job.id}
              type="button"
              onClick={() => void openExistingJob(job.id)}
              className="glass-panel p-4 text-left flex items-start justify-between gap-3 cursor-pointer hover:opacity-95 transition-opacity"
            >
              <div className="flex items-start gap-3 min-w-0">
                <div className="mt-0.5" style={{ color: "var(--accent)" }}>
                  {inputIcon(job.inputType)}
                </div>
                <div className="min-w-0">
                  <div className="font-semibold text-[14px] truncate">{job.fileName}</div>
                  <div className="font-mono-num text-[12px] mt-1" style={{ color: "var(--text-3)" }}>
                    {new Date(job.createdAt).toLocaleString("id-ID")}
                  </div>
                </div>
              </div>
              <ModeBadge mode={job.mode} />
            </button>
          ))}
        </div>
      )}

      <Modal open={waGuideOpen} title={t.waGuideTitle} onClose={() => setWaGuideOpen(false)}>
        <div className="flex flex-col gap-3 text-[14px]">
          <p className="m-0">{t.waGuideAndroid}</p>
          <p className="m-0">{t.waGuideIos}</p>
        </div>
      </Modal>

      <Modal open={tradeoffOpen} title={t.compareModes} onClose={() => setTradeoffOpen(false)}>
        <TradeoffTable />
      </Modal>
    </div>
  );
}
