import { useEffect, useState } from "react";
import { CheckCircle2, Circle, Loader2, XCircle } from "lucide-react";
import type { JobEvent, JobStage } from "@notulagentic/shared";
import { useText } from "../i18n/useText";
import { errorText } from "../lib/errorText";
import { useUiStore } from "../store/uiStore";
import { GlassPanel, NeuButton } from "../components/ui/Primitives";

const STAGES: Array<{ id: JobStage; label: [string, string]; llmOnly?: boolean }> = [
  { id: "queued", label: ["Antrean", "Queued"] },
  { id: "parsing", label: ["Membaca file", "Reading file"] },
  { id: "analyzing", label: ["Menganalisis", "Analyzing"] },
  { id: "llm_map", label: ["Meringkas dengan LLM", "Summarizing with the LLM"], llmOnly: true },
  { id: "finalizing", label: ["Menyusun hasil", "Building the result"] }
];

export function ProcessingScreen() {
  const { activeJobId, activeJob, setActiveJob, setScreen, pushToast } = useUiStore();
  const tr = useText();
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
        setErrorMsg(data.job.error ?? tr("Proses gagal.", "Processing failed."));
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
      pushToast("info", tr("Pemrosesan dibatalkan.", "Processing cancelled."));
      setScreen("home");
    } catch (err) {
      pushToast("error", errorText(err));
    }
  }

  const stages = STAGES.filter((s) => !s.llmOnly || activeJob?.mode.kind === "llm");
  const currentIdx = stages.findIndex((s) => s.id === (stage === "llm_reduce" ? "llm_map" : stage));

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-[22px] font-bold m-0">{tr("Sedang memproses", "Processing")}</h1>
          <p className="text-[14px] m-0 mt-1" style={{ color: "var(--text-2)" }}>
            {activeJob?.fileName ?? ""} · {tr("Waktu berjalan", "Elapsed")}:{" "}
            <span className="font-mono-num">{elapsedSec}s</span>
          </p>
        </div>
        <NeuButton onClick={() => void handleCancel()}>{tr("Batal", "Cancel")}</NeuButton>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <GlassPanel className="p-5">
          <ol className="list-none p-0 m-0 flex flex-col gap-4">
            {stages.map((st, idx) => {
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
                  <span className={running ? "font-semibold" : ""}>
                    {tr(st.label[0], st.label[1])}
                  </span>
                </li>
              );
            })}
          </ol>
        </GlassPanel>

        <GlassPanel className="p-5 flex flex-col gap-2">
          <h2 className="text-[15px] font-semibold m-0">{tr("Aktivitas", "Activity")}</h2>
          {logs.length === 0 ? (
            <p className="text-[13px] m-0" style={{ color: "var(--text-3)" }}>
              {tr("Menghubungkan ke workflow lokal…", "Connecting to the local workflow…")}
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
                  {tr("Coba lagi", "Retry")}
                </NeuButton>
                <NeuButton onClick={() => setScreen("providers")}>
                  {tr("Ganti model", "Change model")}
                </NeuButton>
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
                  {tr("Lanjutkan tanpa LLM", "Continue without LLM")}
                </NeuButton>
              </div>
            </div>
          ) : null}
        </GlassPanel>
      </div>
    </div>
  );
}
