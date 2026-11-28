import { useCallback, useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import type { JobRecord } from "@notulagentic/shared";
import { TRANSLATIONS } from "../i18n/translations";
import { useUiStore } from "../store/uiStore";
import { GlassPanel, ModeBadge, NeuButton, NeuSegmented } from "../components/ui/Primitives";

export function HistoryScreen() {
  const { lang, setActiveJob, setScreen, pushToast } = useUiStore();
  const t = TRANSLATIONS[lang];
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
    pushToast("success", "Riwayat dihapus.");
    await load();
  }

  async function handleDeleteAll() {
    await window.notulagentic.deleteAllJobs();
    pushToast("success", "Semua riwayat dihapus.");
    await load();
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[22px] font-bold m-0">{t.navHistory}</h1>
        {jobs.length > 0 ? (
          <NeuButton onClick={() => void handleDeleteAll()}>
            <Trash2 className="w-4 h-4" /> {t.deleteAll}
          </NeuButton>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t.historySearch}
          aria-label={t.historySearch}
          className="neu-inset px-3.5 py-2 text-[14px] min-h-[40px] flex-1 min-w-[200px]"
        />
        <NeuSegmented
          ariaLabel="Filter jenis file"
          value={inputType}
          onChange={setInputType}
          options={[
            { value: "all", label: t.allTypes },
            { value: "document", label: t.typeDocument },
            { value: "data", label: t.typeData },
            { value: "chat", label: t.typeChat }
          ]}
        />
      </div>

      {jobs.length === 0 ? (
        <GlassPanel className="p-8 text-center">
          <p className="m-0 text-[14px]" style={{ color: "var(--text-2)" }}>
            {t.emptyHistory}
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
                  {new Date(job.createdAt).toLocaleString("id-ID")}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <ModeBadge mode={job.mode} />
                <NeuButton onClick={() => void handleOpen(job.id)}>{t.open}</NeuButton>
                <NeuButton
                  aria-label={`${t.delete} ${job.fileName}`}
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
