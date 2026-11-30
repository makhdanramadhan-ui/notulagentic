import type { CSSProperties } from "react";
import { Download, FileText, RefreshCw } from "lucide-react";
import { useText } from "../i18n/useText";
import type { UpdateState } from "../vite-env";

const DRAG = { WebkitAppRegion: "drag" } as CSSProperties;
const NO_DRAG = { WebkitAppRegion: "no-drag" } as CSSProperties;

function UpdateAction({ update }: { update: UpdateState | null }) {
  const tr = useText();
  if (!update) return null;
  const base =
    "h-7 px-3 rounded-full flex items-center gap-1.5 text-[12px] font-semibold border-0 cursor-pointer";

  if (update.status === "downloaded") {
    return (
      <button
        type="button"
        className={base}
        style={{ ...NO_DRAG, background: "var(--accent)", color: "var(--accent-text)" }}
        title={tr(
          `Pasang NotulAgentic v${update.latestVersion}`,
          `Install NotulAgentic v${update.latestVersion}`
        )}
        onClick={() => void window.notulagentic.installUpdate()}
      >
        <RefreshCw className="w-3.5 h-3.5" />
        {tr("Restart untuk update", "Restart to update")}
      </button>
    );
  }

  if (update.status === "downloading") {
    return (
      <span
        className="h-7 px-3 rounded-full flex items-center gap-1.5 text-[12px] font-medium"
        style={{ color: "var(--text-2)", background: "var(--glass)" }}
      >
        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
        {tr("Mengunduh update", "Downloading update")} {update.progress ?? 0}%
      </span>
    );
  }

  if (update.status === "available") {
    return (
      <button
        type="button"
        className={base}
        style={{ ...NO_DRAG, background: "var(--glass)", color: "var(--text)" }}
        onClick={() => void window.notulagentic.downloadUpdate()}
      >
        <Download className="w-3.5 h-3.5" />
        Update v{update.latestVersion}
      </button>
    );
  }

  return null;
}

export function TitleBar({ title, update }: { title: string; update: UpdateState | null }) {
  return (
    <div
      className="fixed top-0 z-50 flex items-center justify-between gap-3 select-none"
      style={{
        ...DRAG,
        left: "env(titlebar-area-x, 0px)",
        width: "env(titlebar-area-width, 100%)",
        height: "env(titlebar-area-height, 40px)",
        background: "var(--bg)",
        color: "var(--text)"
      }}
    >
      <div className="flex items-center gap-2.5 pl-4 min-w-0">
        <div
          className="w-5 h-5 rounded-md flex items-center justify-center shrink-0"
          style={{ background: "var(--accent)", color: "var(--accent-text)" }}
        >
          <FileText className="w-3 h-3" />
        </div>
        <span className="text-[13px] font-semibold tracking-tight">NotulAgentic</span>
        <span className="text-[13px]" style={{ color: "var(--text-3)" }}>
          /
        </span>
        <span className="text-[13px] truncate" style={{ color: "var(--text-2)" }}>
          {title}
        </span>
      </div>
      <div className="flex items-center gap-2 pr-3">
        <UpdateAction update={update} />
      </div>
    </div>
  );
}
