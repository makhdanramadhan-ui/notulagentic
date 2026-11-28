import { useEffect, useState } from "react";
import { CheckCircle2, Circle, Loader2, XCircle } from "lucide-react";
import type { JobEvent, JobStage } from "@notulagentic/shared";
import { TRANSLATIONS } from "../i18n/translations";
import { useUiStore } from "../store/uiStore";
import { GlassPanel, NeuButton } from "../components/ui/Primitives";

const STAGES: Array<{ id: JobStage; label: string }> = [
  { id: "queued", label: "Antrean" },
  { id: "parsing", label: "Membaca file" },
  { id: "analyzing", label: "Menganalisis" },
  { id: "finalizing", label: "Menyusun hasil" }
];

export function ProcessingScreen() {
  const { lang, activeJobId, activeJob, setActiveJob, setScreen, pushToast } = useUiStore();
  const t = TRANSLATIONS[lang];
  const [stage, setStage] = useState<JobStage>(activeJob?.stage ?? "queued");
  const [logs, setLogs] = useState<string[]>([]);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const timer = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!activeJobId) return;
    let active = true;

    const finishLoad = async () => {
      const data = await window.notulagentic.getJob(activeJobId);
      if (!active) return;
      setActiveJob(activeJobId, data.job, data.result);
      if (data.job.status === "completed") {
        setScreen("result");
      } else if (data.job.status === "failed") {
        setErrorMsg(data.job.error ?? "Proses gagal.");
      } else if (data.job.status === "cancelled") {
        setScreen("home");
      }
    };

    const unsub = window.notulagentic.onJobEvent((ev: JobEvent) => {
      if (ev.jobId !== activeJobId) return;
      setStage(ev.stage);
      if (ev.message) {
        setLogs((prev) => [...prev.slice(-15), ev.message]);
      }
      if (ev.status === "completed" || ev.status === "failed" || ev.status === "cancelled") {
        void finishLoad();
      }
    });

    void window.notulagentic.subscribeJob(activeJobId);

    const poll = setInterval(() => {
      void window.notulagentic.getJob(activeJobId).then((data) => {
        if (!active) return;
        setStage(data.job.stage);
        if (data.job.status === "completed" || data.job.status === "failed" || data.job.status === "cancelled") {
          void finishLoad();
        }
      });
    }, 1500);

    return () => {
      active = false;
      clearInterval(poll);
      unsub();
      void window.notulagentic.unsubscribeJob(activeJobId);
    };
  }, [activeJobId, setActiveJob, setScreen]);

  async function handleCancel() {
    if (!activeJobId) return;
    try {
      await window.notulagentic.cancelJob(activeJobId);
      pushToast("info", "Pemrosesan dibatalkan.");
      setScreen("home");
    } catch (err) {
      pushToast("error", err instanceof Error ? err.message : String(err));
    }
  }

  const currentIdx = STAGES.findIndex((s) => s.id === stage);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-[22px] font-bold m-0">{t.processingTitle}</h1>
          <p className="text-[14px] m-0 mt-1" style={{ color: "var(--text-2)" }}>
            {activeJob?.fileName ?? ""} · {t.elapsed}:{" "}
            <span className="font-mono-num">{elapsedSec}s</span>
          </p>
        </div>
        <NeuButton onClick={() => void handleCancel()}>{t.cancel}</NeuButton>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <GlassPanel className="p-5">
          <ol className="list-none p-0 m-0 flex flex-col gap-4">
            {STAGES.map((st, idx) => {
              const done = stage === "completed" || (currentIdx > idx && stage !== "failed");
              const running = currentIdx === idx && stage !== "failed";
              return (
                <li key={st.id} className="flex items-center gap-3 text-[14px]">
                  {done ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                  ) : running ? (
                    <Loader2 className="w-5 h-5 animate-spin text-indigo-600" />
                  ) : stage === "failed" && currentIdx === idx ? (
                    <XCircle className="w-5 h-5 text-red-600" />
                  ) : (
                    <Circle className="w-5 h-5" style={{ color: "var(--text-3)" }} />
                  )}
                  <span className={running ? "font-semibold" : ""}>{st.label}</span>
                </li>
              );
            })}
          </ol>
        </GlassPanel>

        <GlassPanel className="p-5 flex flex-col gap-2">
          <h2 className="text-[15px] font-semibold m-0">Aktivitas</h2>
          {logs.length === 0 ? (
            <p className="text-[13px] m-0" style={{ color: "var(--text-3)" }}>
              Menghubungkan ke workflow lokal…
            </p>
          ) : (
            <ul className="list-none p-0 m-0 flex flex-col gap-1.5 text-[13px]">
              {logs.map((line, i) => (
                <li key={i} style={{ color: "var(--text-2)" }}>
                  {line}
                </li>
              ))}
            </ul>
          )}
          {errorMsg ? (
            <div
              className="mt-3 p-4 rounded-[12px] text-[13px] flex flex-col gap-3"
              style={{ background: "var(--danger-bg)", color: "var(--danger)" }}
            >
              <div>{errorMsg}</div>
              <div className="flex flex-wrap gap-2">
                <NeuButton
                  variant="primary"
                  onClick={async () => {
                    if (!activeJob) return;
                    const retryJob = await window.notulagentic.createJob({
                      filePath: activeJob.filePath,
                      inputType: activeJob.inputType,
                      mode: activeJob.mode,
                      template: activeJob.template ?? undefined
                    });
                    setErrorMsg(null);
                    setActiveJob(retryJob.id, retryJob, null);
                  }}
                >
                  Coba lagi
                </NeuButton>
                <NeuButton onClick={() => setScreen("settings")}>Ganti model</NeuButton>
                <NeuButton
                  onClick={async () => {
                    if (!activeJob) return;
                    const detJob = await window.notulagentic.createJob({
                      filePath: activeJob.filePath,
                      inputType: activeJob.inputType,
                      mode: { kind: "deterministic" },
                      template: activeJob.template ?? undefined
                    });
                    setErrorMsg(null);
                    setActiveJob(detJob.id, detJob, null);
                  }}
                >
                  Lanjutkan tanpa LLM
                </NeuButton>
              </div>
            </div>
          ) : null}
        </GlassPanel>
      </div>
    </div>
  );
}
