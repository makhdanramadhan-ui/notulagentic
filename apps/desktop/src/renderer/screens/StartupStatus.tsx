import { CheckCircle2, Circle, Loader2, XCircle } from "lucide-react";
import type { RuntimeComponentStatus, RuntimeStatus } from "@notulagentic/shared";
import { GlassPanel, NeuButton } from "../components/ui/Primitives";
import { useText } from "../i18n/useText";

function StatusIcon({ state }: { state: RuntimeComponentStatus }) {
  if (state === "ready") return <CheckCircle2 className="w-4 h-4 text-emerald-600" />;
  if (state === "starting") return <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />;
  if (state === "error") return <XCircle className="w-4 h-4 text-red-600" />;
  return <Circle className="w-4 h-4" style={{ color: "var(--text-3)" }} />;
}

export function StartupStatus({ status }: { status: RuntimeStatus }) {
  const tr = useText();
  const rows: Array<{ label: string; state: RuntimeComponentStatus }> = [
    { label: tr("Engine lokal", "Local engine"), state: status.engine },
    { label: tr("Workflow bawaan", "Bundled workflows"), state: status.workflow },
    { label: tr("n8n lokal", "Embedded n8n"), state: status.n8n }
  ];
  const stateLabel: Record<RuntimeComponentStatus, string> = {
    ready: tr("Siap", "Ready"),
    starting: tr("Menyiapkan…", "Starting…"),
    error: tr("Gagal", "Failed"),
    pending: tr("Menunggu", "Waiting")
  };

  return (
    <GlassPanel className="px-5 py-4 flex flex-col gap-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="text-[14px] font-semibold flex items-center gap-2">
            {status.error ? null : (
              <Loader2 className="w-4 h-4 animate-spin" style={{ color: "var(--accent)" }} />
            )}
            {status.error
              ? tr("Layanan latar belakang gagal dijalankan", "Background services failed to start")
              : tr("Menyiapkan layanan di latar belakang", "Starting background services")}
          </div>
          <p className="m-0 mt-1 text-[13px]" style={{ color: "var(--text-2)" }}>
            {status.error
              ? tr(
                  "Biasanya ini terjadi saat laptop sedang berat, misalnya RAM hampir penuh. Data Anda aman. Tutup aplikasi lain yang tidak dipakai, lalu tekan Coba lagi. Riwayat, Konek Provider, dan Chat tetap bisa dipakai.",
                  "This usually happens when the computer is under heavy load, for example when RAM is almost full. Your data is safe. Close apps you are not using, then press Retry. History, Connect Provider, and Chat still work."
                )
              : tr(
                  "Pembukaan pertama bisa memakan waktu 2 sampai 4 menit karena n8n disiapkan; pembukaan berikutnya sekitar 15 detik. Sambil menunggu, Anda sudah bisa mengatur bahasa dan menyambungkan provider LLM. Memproses file dan Automation aktif begitu semua siap.",
                  "The first launch can take 2 to 4 minutes while n8n is prepared; later launches take about 15 seconds. Meanwhile you can already set the language and connect an LLM provider. Processing files and Automation become available once everything is ready."
                )}
          </p>
        </div>
        {status.error ? (
          <NeuButton variant="primary" onClick={() => void window.notulagentic.retryStartup()}>
            {tr("Coba lagi", "Retry")}
          </NeuButton>
        ) : null}
      </div>
      <ul className="list-none p-0 m-0 flex flex-wrap gap-2">
        {rows.map((r) => (
          <li
            key={r.label}
            className="flex items-center gap-2 px-3 py-1.5 rounded-full border text-[12px]"
            style={{ background: "var(--bg)", borderColor: "var(--border)" }}
          >
            <StatusIcon state={r.state} />
            <span className="font-medium">{r.label}</span>
            <span style={{ color: "var(--text-3)" }}>{stateLabel[r.state]}</span>
          </li>
        ))}
      </ul>
      {status.error ? (
        <details className="text-[12px]" style={{ color: "var(--text-3)" }}>
          <summary className="cursor-pointer">{tr("Detail teknis", "Technical details")}</summary>
          <p className="m-0 mt-1 break-words">{status.error}</p>
        </details>
      ) : null}
    </GlassPanel>
  );
}
