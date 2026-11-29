import { Quote } from "lucide-react";
import { useText } from "../i18n/useText";
import { useUiStore } from "../store/uiStore";
import { GlassPanel } from "../components/ui/Primitives";

export function SourcePanel() {
  const selectedSource = useUiStore((s) => s.selectedSource);
  const tr = useText();

  return (
    <aside
      aria-label={tr("Sumber & Kutipan", "Source & Quote")}
      className="w-full xl:w-[360px] shrink-0"
    >
      <GlassPanel className="p-5 h-full flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <Quote className="w-4 h-4" style={{ color: "var(--accent)" }} />
          <h2 className="text-[15px] font-semibold m-0">
            {tr("Sumber & Kutipan", "Source & Quote")}
          </h2>
        </div>

        {!selectedSource ? (
          <p className="text-[13px] m-0" style={{ color: "var(--text-3)" }}>
            {tr(
              "Klik chip rujukan pada poin mana pun untuk melihat kutipan aslinya di sini.",
              "Click any citation chip on a point to inspect the original quote here."
            )}
          </p>
        ) : (
          <div className="flex flex-col gap-3">
            <div className="font-mono-num text-[12px]" style={{ color: "var(--text-3)" }}>
              {selectedSource.kind === "page" &&
                tr(`Halaman ${selectedSource.page}`, `Page ${selectedSource.page}`)}
              {selectedSource.kind === "slide" &&
                `Slide ${selectedSource.slide} (${selectedSource.part})`}
              {selectedSource.kind === "chat" &&
                tr(
                  `Baris #${selectedSource.line} · ${selectedSource.author} · ${selectedSource.at}`,
                  `Line #${selectedSource.line} · ${selectedSource.author} · ${selectedSource.at}`
                )}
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
