import { CheckCircle2, Circle, Loader2, XCircle } from "lucide-react";
import type { RuntimeComponentStatus, RuntimeStatus } from "@notulagentic/shared";
import { TRANSLATIONS } from "../i18n/translations";
import { useUiStore } from "../store/uiStore";
import { GlassPanel, NeuButton } from "../components/ui/Primitives";

function StatusIcon({ state }: { state: RuntimeComponentStatus }) {
  if (state === "ready") return <CheckCircle2 className="w-5 h-5 text-emerald-600" />;
  if (state === "starting") return <Loader2 className="w-5 h-5 animate-spin text-indigo-600" />;
  if (state === "error") return <XCircle className="w-5 h-5 text-red-600" />;
  return <Circle className="w-5 h-5" style={{ color: "var(--text-3)" }} />;
}

export function SplashScreen({ status }: { status: RuntimeStatus }) {
  const lang = useUiStore((s) => s.lang);
  const t = TRANSLATIONS[lang];

  const rows: Array<{ label: string; state: RuntimeComponentStatus }> = [
    { label: t.componentEngine, state: status.engine },
    { label: t.componentWorkflow, state: status.workflow },
    { label: t.componentN8n, state: status.n8n }
  ];

  const stateLabel = (s: RuntimeComponentStatus) => {
    if (s === "ready") return t.statusReady;
    if (s === "starting") return t.statusStarting;
    if (s === "error") return t.statusError;
    return t.statusPending;
  };

  return (
    <main className="relative z-10 min-h-screen flex items-center justify-center p-6">
      <GlassPanel strong className="w-full max-w-md p-8">
        <div className="mb-6">
          <h1 className="text-[28px] font-bold tracking-tight m-0">{t.appName}</h1>
          <p className="text-[14px] mt-1 mb-0" style={{ color: "var(--text-2)" }}>
            {t.splashSubtitle}
          </p>
        </div>

        <ul className="list-none p-0 m-0 flex flex-col gap-3">
          {rows.map((r) => (
            <li
              key={r.label}
              className="flex items-center justify-between px-4 py-3 rounded-[14px] border"
              style={{ background: "var(--bg)", borderColor: "var(--border)" }}
            >
              <span className="flex items-center gap-3 font-medium">
                <StatusIcon state={r.state} />
                {r.label}
              </span>
              <span className="text-[13px]" style={{ color: "var(--text-2)" }}>
                {stateLabel(r.state)}
              </span>
            </li>
          ))}
        </ul>

        {status.error ? (
          <div
            className="mt-5 p-4 rounded-[14px] text-[13px]"
            style={{ background: "var(--danger-bg)", color: "var(--danger)" }}
          >
            <p className="m-0 mb-3">{status.error}</p>
            <NeuButton
              variant="primary"
              onClick={() => void window.notulagentic.retryStartup()}
            >
              {t.retry}
            </NeuButton>
          </div>
        ) : null}
      </GlassPanel>
    </main>
  );
}
