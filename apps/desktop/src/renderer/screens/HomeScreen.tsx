import { useEffect, useState, type DragEvent } from "react";
import { FileSpreadsheet, FileText, MessageSquare, Mic, Upload } from "lucide-react";
import { motion } from "motion/react";
import type { JobRecord } from "@notulagentic/shared";
import { useText } from "../i18n/useText";
import { errorText } from "../lib/errorText";
import { useUiStore } from "../store/uiStore";
import { GlassPanel, Modal, ModeBadge, NeuButton } from "../components/ui/Primitives";
import { TradeoffTable } from "../components/ui/DataViews";

const EASE_SPRING = [0.22, 1, 0.36, 1] as const;

function inputIcon(type: JobRecord["inputType"]) {
  if (type === "data") return <FileSpreadsheet className="w-5 h-5" />;
  if (type === "chat") return <MessageSquare className="w-5 h-5" />;
  if (type === "meeting") return <Mic className="w-5 h-5" />;
  return <FileText className="w-5 h-5" />;
}

export function HomeScreen() {
  const { lang, setSelectedFile, setScreen, setActiveJob, pushToast } = useUiStore();
  const locale = lang === "en" ? "en-US" : "id-ID";
  const tr = useText();
  const [recentJobs, setRecentJobs] = useState<JobRecord[]>([]);
  const [dragging, setDragging] = useState(false);
  const [waGuideOpen, setWaGuideOpen] = useState(false);
  const [tradeoffOpen, setTradeoffOpen] = useState(false);
  const [hasProvider, setHasProvider] = useState(false);

  useEffect(() => {
    void window.notulagentic
      .listProviders()
      .then((list) => setHasProvider(list.length > 0))
      .catch(() => {});
  }, []);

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
      pushToast("error", errorText(err));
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
    const file = e.dataTransfer.files[0];
    const filePath = file ? window.notulagentic.getPathForFile(file) : "";
    if (filePath) {
      await selectFilePath(filePath);
    } else {
      pushToast(
        "warning",
        tr(
          "Gunakan tombol Pilih file untuk memilih dokumen dari komputer.",
          "Use Choose file to pick a document from your computer."
        )
      );
    }
  }

  async function openExistingJob(jobId: string) {
    try {
      const data = await window.notulagentic.getJob(jobId);
      setActiveJob(jobId, data.job, data.result);
      setScreen("result");
    } catch (err) {
      pushToast("error", errorText(err));
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[26px] font-bold tracking-tight m-0">
            {tr("Rangkum file kantor secara lokal", "Summarize office files locally")}
          </h1>
          <p className="text-[14px] m-0 mt-1" style={{ color: "var(--text-2)" }}>
            {tr(
              "Diproses di perangkat Anda. Angka dihitung kode, setiap poin memiliki sumber.",
              "Processed on your device. Numbers are computed by code, and every point cites its source."
            )}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {hasProvider ? null : (
            <NeuButton onClick={() => setScreen("providers")}>
              {tr("Pakai LLM", "Use an LLM")}
            </NeuButton>
          )}
          <ModeBadge
            mode={{ kind: "deterministic" }}
            label={
              hasProvider ? tr("LLM tersambung", "LLM connected") : tr("Tanpa LLM", "Without LLM")
            }
          />
          <NeuButton onClick={() => setTradeoffOpen(true)}>
            {tr("Lihat perbedaannya", "See the difference")}
          </NeuButton>
        </div>
      </div>

      <motion.div
        role="button"
        tabIndex={0}
        whileHover={{ scale: 1.005 }}
        whileTap={{ scale: 0.992 }}
        transition={{ duration: 0.2, ease: EASE_SPRING }}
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
        className={`dropzone-surface ${dragging ? "dropzone-dragging" : ""} p-11 flex flex-col items-center justify-center text-center gap-3.5 cursor-pointer`}
      >
        <motion.div
          animate={dragging ? { y: -6, scale: 1.08 } : { y: 0, scale: 1 }}
          transition={{ type: "spring", stiffness: 360, damping: 22 }}
          className="w-16 h-16 rounded-2xl flex items-center justify-center"
          style={{
            background: "var(--glass-strong)",
            color: "var(--accent-link)",
            boxShadow: "var(--neu-raised-sm)"
          }}
        >
          <Upload className="w-7 h-7" />
        </motion.div>
        <div className="text-[17px] font-semibold">
          {tr("Tarik file ke sini atau pilih file", "Drop a file here or choose a file")}
        </div>
        <div className="text-[13px] max-w-md" style={{ color: "var(--text-2)" }}>
          {tr(
            "PDF, DOCX, PPTX, TXT, MD, XLSX, CSV, atau ekspor WhatsApp (.txt / .zip)",
            "PDF, DOCX, PPTX, TXT, MD, XLSX, CSV, or exported WhatsApp chat (.txt / .zip)"
          )}
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3 mt-1 text-[13px]" style={{ color: "var(--text-3)" }}>
          <span
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border"
            style={{ background: "var(--glass)", borderColor: "var(--border)" }}
          >
            <FileText className="w-3.5 h-3.5" /> {tr("Dokumen", "Document")}
          </span>
          <span
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border"
            style={{ background: "var(--glass)", borderColor: "var(--border)" }}
          >
            <FileSpreadsheet className="w-3.5 h-3.5" /> {tr("Data", "Data")}
          </span>
          <span
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border"
            style={{ background: "var(--glass)", borderColor: "var(--border)" }}
          >
            <Mic className="w-3.5 h-3.5" /> {tr("Rapat", "Meeting")}
          </span>
          <span
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border"
            style={{ background: "var(--glass)", borderColor: "var(--border)" }}
          >
            <MessageSquare className="w-3.5 h-3.5" /> {tr("Chat", "Chat")}
          </span>
        </div>
      </motion.div>

      <div className="flex items-center justify-between">
        <h2 className="text-[18px] font-semibold m-0">{tr("Hasil terbaru", "Recent results")}</h2>
        <button
          type="button"
          onClick={() => setWaGuideOpen(true)}
          className="bg-transparent border-0 text-[13px] font-medium underline cursor-pointer"
          style={{ color: "var(--accent-link)" }}
        >
          {tr("Cara ekspor chat WhatsApp", "How to export WhatsApp chat")}
        </button>
      </div>

      {recentJobs.length === 0 ? (
        <GlassPanel className="p-8 text-center">
          <p className="m-0 text-[14px]" style={{ color: "var(--text-2)" }}>
            {tr(
              "Belum ada hasil. Tarik file pertama ke sini.",
              "No results yet. Drop your first file here."
            )}
          </p>
        </GlassPanel>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {recentJobs.map((job, idx) => (
            <motion.button
              key={job.id}
              type="button"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.24, delay: idx * 0.04, ease: EASE_SPRING }}
              whileHover={{ y: -2 }}
              whileTap={{ scale: 0.985 }}
              onClick={() => void openExistingJob(job.id)}
              className="result-card p-4 text-left flex items-start justify-between gap-3 cursor-pointer"
            >
              <div className="flex items-start gap-3 min-w-0">
                <div
                  className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                  style={{ background: "var(--bg)", color: "var(--accent-link)" }}
                >
                  {inputIcon(job.inputType)}
                </div>
                <div className="min-w-0">
                  <div className="font-semibold text-[14px] truncate">{job.fileName}</div>
                  <div className="font-mono-num text-[12px] mt-1" style={{ color: "var(--text-3)" }}>
                    {new Date(job.createdAt).toLocaleString(locale)}
                  </div>
                </div>
              </div>
              <ModeBadge mode={job.mode} />
            </motion.button>
          ))}
        </div>
      )}

      <Modal
        open={waGuideOpen}
        title={tr("Cara ekspor chat WhatsApp", "How to export WhatsApp chat")}
        onClose={() => setWaGuideOpen(false)}
      >
        <div className="flex flex-col gap-3 text-[14px]">
          <p className="m-0">
            {tr(
              "Android: Buka grup → ikon titik tiga → Lainnya → Ekspor chat → Tanpa media.",
              "Android: Open chat → More menu (⋮) → More → Export chat → Without media."
            )}
          </p>
          <p className="m-0">
            {tr(
              "iPhone: Buka grup → ketuk nama grup → Ekspor Chat → Tanpa Media.",
              "iPhone: Open chat → tap group name → Export Chat → Without Media."
            )}
          </p>
        </div>
      </Modal>

      <Modal
        open={tradeoffOpen}
        title={tr("Lihat perbedaannya", "See the difference")}
        onClose={() => setTradeoffOpen(false)}
      >
        <TradeoffTable />
      </Modal>
    </div>
  );
}
