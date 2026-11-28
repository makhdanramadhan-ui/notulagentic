import { Quote } from "lucide-react";
import { TRANSLATIONS } from "../i18n/translations";
import { useUiStore } from "../store/uiStore";
import { GlassPanel } from "../components/ui/Primitives";

export function SourcePanel() {
  const { lang, selectedSource } = useUiStore();
  const t = TRANSLATIONS[lang];

  return (
    <aside aria-label={t.sourcePanelTitle} className="w-full xl:w-[360px] shrink-0">
      <GlassPanel className="p-5 h-full flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <Quote className="w-4 h-4" style={{ color: "var(--accent)" }} />
          <h2 className="text-[15px] font-semibold m-0">{t.sourcePanelTitle}</h2>
        </div>

        {!selectedSource ? (
          <p className="text-[13px] m-0" style={{ color: "var(--text-3)" }}>
            {t.sourcePanelEmpty}
          </p>
        ) : (
          <div className="flex flex-col gap-3">
            <div className="font-mono-num text-[12px]" style={{ color: "var(--text-3)" }}>
              {selectedSource.kind === "page" && `Halaman ${selectedSource.page}`}
              {selectedSource.kind === "slide" &&
                `Slide ${selectedSource.slide} (${selectedSource.part})`}
              {selectedSource.kind === "chat" &&
                `Baris #${selectedSource.line} · ${selectedSource.author} · ${selectedSource.at}`}
              {selectedSource.kind === "time" &&
                `${selectedSource.startSec}s – ${selectedSource.endSec}s`}
              {selectedSource.kind === "metric" && selectedSource.metricId}
            </div>

            <blockquote
              className="m-0 p-4 rounded-[14px] text-[14px] border-l-4"
              style={{
                background: "var(--warn-bg)",
                borderColor: "var(--warn)",
                color: "var(--text)"
              }}
            >
              {selectedSource.kind === "metric"
                ? `${selectedSource.metricId} = ${selectedSource.value}`
                : selectedSource.quote}
            </blockquote>
          </div>
        )}
      </GlassPanel>
    </aside>
  );
}
