import { useCallback, useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import type { JobRecord } from "@notulagentic/shared";
import { useText } from "../i18n/useText";
import { useUiStore } from "../store/uiStore";
import { GlassPanel, ModeBadge, NeuButton, NeuSegmented } from "../components/ui/Primitives";

export function HistoryScreen() {
  const { lang, setActiveJob, setScreen, pushToast } = useUiStore();
  const tr = useText();
  const locale = lang === "en" ? "en-US" : "id-ID";
  const [search, setSearch] = useState("");
  const [inputType, setInputType] = useState<"all" | "document" | "data" | "chat">("all");
  const [jobs, setJobs] = useState<JobRecord[]>([]);

  const load = useCallback(async () => {
    const list = await window.notulagentic.listJobs({
      search: search.trim() || undefined,
      inputType: inputType === "all" ? undefined : inputType
    });
    setJobs(list);
  }, [search, inputType]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleOpen(jobId: string) {
    const data = await window.notulagentic.getJob(jobId);
    setActiveJob(jobId, data.job, data.result);
    setScreen(data.result ? "result" : "processing");
  }

  async function handleDelete(jobId: string) {
    await window.notulagentic.deleteJob(jobId);
    pushToast("success", tr("Riwayat dihapus.", "Entry deleted."));
    await load();
  }

  async function handleDeleteAll() {
    await window.notulagentic.deleteAllJobs();
    pushToast("success", tr("Semua riwayat dihapus.", "All history deleted."));
    await load();
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[22px] font-bold m-0">{tr("Riwayat", "History")}</h1>
        {jobs.length > 0 ? (
          <NeuButton onClick={() => void handleDeleteAll()}>
            <Trash2 className="w-4 h-4" /> {tr("Hapus semua", "Delete all")}
          </NeuButton>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={tr("Cari nama file…", "Search file name…")}
          aria-label={tr("Cari nama file…", "Search file name…")}
          className="neu-inset px-3.5 py-2 text-[14px] min-h-[40px] flex-1 min-w-[200px]"
        />
        <NeuSegmented
          ariaLabel={tr("Filter jenis file", "Filter by file type")}
          value={inputType}
          onChange={setInputType}
          options={[
            { value: "all", label: tr("Semua", "All") },
            { value: "document", label: tr("Dokumen", "Document") },
            { value: "data", label: tr("Data", "Data") },
            { value: "chat", label: tr("Chat", "Chat") }
          ]}
        />
      </div>

      {jobs.length === 0 ? (
        <GlassPanel className="p-8 text-center">
          <p className="m-0 text-[14px]" style={{ color: "var(--text-2)" }}>
            {tr(
              "Belum ada hasil. Tarik file pertama ke sini.",
              "No results yet. Drop your first file here."
            )}
          </p>
        </GlassPanel>
      ) : (
        <div className="flex flex-col gap-3">
          {jobs.map((job) => (
            <GlassPanel key={job.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="font-semibold text-[14px] truncate">{job.fileName}</div>
                <div className="font-mono-num text-[12px] mt-0.5" style={{ color: "var(--text-3)" }}>
                  {job.inputType.toUpperCase()} · {job.status} ·{" "}
                  {new Date(job.createdAt).toLocaleString(locale)}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <ModeBadge mode={job.mode} />
                <NeuButton onClick={() => void handleOpen(job.id)}>{tr("Buka", "Open")}</NeuButton>
                <NeuButton
                  aria-label={`${tr("Hapus", "Delete")} ${job.fileName}`}
                  onClick={() => void handleDelete(job.id)}
                >
                  <Trash2 className="w-4 h-4" />
                </NeuButton>
              </div>
            </GlassPanel>
          ))}
        </div>
      )}
    </div>
  );
}
