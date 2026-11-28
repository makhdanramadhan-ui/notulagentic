import { useState } from "react";
import { Copy, Download, FileText, RefreshCw } from "lucide-react";
import type { Point } from "@notulagentic/shared";
import { TRANSLATIONS } from "../i18n/translations";
import { useUiStore } from "../store/uiStore";
import {
  GlassPanel,
  ModeBadge,
  NeuButton,
  NeuSegmented,
  SourceChip,
  StatusChip
} from "../components/ui/Primitives";
import { ChartCard, StatCard, TaskTable } from "../components/ui/DataViews";

export function ResultScreen() {
  const {
    lang,
    activeJob,
    activeResult,
    setActiveJob,
    setSelectedSource,
    setSelectedFile,
    setScreen,
    pushToast
  } = useUiStore();
  const t = TRANSLATIONS[lang];
  const [docTab, setDocTab] = useState<"summary" | "outline" | "tasks" | "entities">("summary");
  const [dataTab, setDataTab] = useState<"overview" | "trends" | "columns" | "anomalies">("overview");
  const [chatTab, setChatTab] = useState<"stats" | "tasks" | "unanswered">("stats");

  if (!activeJob || !activeResult) {
    return (
      <GlassPanel className="p-8 text-center">
        <p className="m-0">Hasil tidak ditemukan.</p>
      </GlassPanel>
    );
  }

  async function handleCopy() {
    if (!activeJob) return;
    try {
      const { text } = await window.notulagentic.exportMarkdown(activeJob.id, false);
      await window.notulagentic.copyToClipboard(text);
      pushToast("success", t.copied);
    } catch (err) {
      pushToast("error", err instanceof Error ? err.message : String(err));
    }
  }

  async function handleExportMd() {
    if (!activeJob) return;
    try {
      const { savedPath } = await window.notulagentic.exportMarkdown(activeJob.id, true);
      if (savedPath) pushToast("success", `${t.exportedTo} ${savedPath}`);
    } catch (err) {
      pushToast("error", err instanceof Error ? err.message : String(err));
    }
  }

  async function handleExportDocx() {
    if (!activeJob) return;
    try {
      const { savedPath } = await window.notulagentic.exportDocx(activeJob.id);
      if (savedPath) pushToast("success", `${t.exportedTo} ${savedPath}`);
    } catch (err) {
      pushToast("error", err instanceof Error ? err.message : String(err));
    }
  }

  async function handleToggleTask(taskId: string, done: boolean) {
    if (!activeJob) return;
    try {
      await window.notulagentic.updateTask(activeJob.id, taskId, { done });
      const refreshed = await window.notulagentic.getJob(activeJob.id);
      setActiveJob(activeJob.id, refreshed.job, refreshed.result);
    } catch (err) {
      pushToast("error", err instanceof Error ? err.message : String(err));
    }
  }

  async function handleReprocess() {
    if (!activeJob) return;
    try {
      const detected = await window.notulagentic.detectFile(activeJob.filePath);
      setSelectedFile({ filePath: activeJob.filePath, fileName: activeJob.fileName, detected });
      setScreen("ready");
    } catch (err) {
      pushToast("error", err instanceof Error ? err.message : String(err));
    }
  }

  const renderPoints = (points: Point[]) => {
    if (points.length === 0) {
      return (
        <p className="text-[14px]" style={{ color: "var(--text-3)" }}>
          Tidak ada butir pada bagian ini.
        </p>
      );
    }
    return (
      <ul className="list-none p-0 m-0 flex flex-col gap-3">
        {points.map((p) => (
          <li
            key={p.id}
            className="p-3.5 rounded-[14px] border flex flex-col gap-2"
            style={{
              background: p.status === "ok" ? "var(--bg)" : "var(--warn-bg)",
              borderColor: "var(--border)"
            }}
          >
            <div className="text-[14px]">{p.text}</div>
            <div className="flex flex-wrap items-center gap-2">
              {p.refs.map((r, idx) => (
                <SourceChip key={idx} sourceRef={r} onSelect={setSelectedSource} />
              ))}
              <StatusChip status={p.status} />
            </div>
          </li>
        ))}
      </ul>
    );
  };

  return (
    <div className="flex flex-col gap-5">
      <GlassPanel className="p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-[20px] font-bold m-0 truncate">{activeJob.fileName}</h1>
            <ModeBadge mode={activeResult.mode} />
          </div>
          <div className="font-mono-num text-[12px] mt-1" style={{ color: "var(--text-3)" }}>
            {activeResult.inputType.toUpperCase()} · {(activeResult.durationMs / 1000).toFixed(2)}s
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <NeuButton onClick={() => void handleCopy()}>
            <Copy className="w-4 h-4" /> {t.copyText}
          </NeuButton>
          <NeuButton onClick={() => void handleExportMd()}>
            <FileText className="w-4 h-4" /> MD
          </NeuButton>
          <NeuButton variant="primary" onClick={() => void handleExportDocx()}>
            <Download className="w-4 h-4" /> DOCX
          </NeuButton>
          <NeuButton onClick={() => void handleReprocess()}>
            <RefreshCw className="w-4 h-4" /> {t.reprocess}
          </NeuButton>
        </div>
      </GlassPanel>

      {activeResult.inputType === "document" ? (
        <>
          <NeuSegmented
            ariaLabel="Tab hasil dokumen"
            value={docTab}
            onChange={setDocTab}
            options={[
              { value: "summary", label: t.tabSummary },
              { value: "outline", label: t.tabOutline },
              { value: "tasks", label: t.tabTasksDecisions },
              { value: "entities", label: t.tabEntities }
            ]}
          />

          <GlassPanel className="p-5">
            {docTab === "summary" ? (
              <div className="flex flex-col gap-4">
                {renderPoints(activeResult.summary?.length ? activeResult.summary : activeResult.extractive ?? [])}
                {activeResult.keywords && activeResult.keywords.length > 0 ? (
                  <div className="pt-3 border-t" style={{ borderColor: "var(--border)" }}>
                    <div className="text-[12px] font-semibold mb-2" style={{ color: "var(--text-3)" }}>
                      Kata kunci
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {activeResult.keywords.map((kw) => (
                        <span
                          key={kw}
                          className="px-2.5 py-1 rounded-full text-[12px] border"
                          style={{ background: "var(--bg)", borderColor: "var(--border)" }}
                        >
                          {kw}
                        </span>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}

            {docTab === "outline" ? (
              <ul className="list-none p-0 m-0 flex flex-col gap-2">
                {(activeResult.outline ?? []).map((item, idx) => (
                  <li key={idx} className="flex items-center justify-between gap-3 py-2 border-b" style={{ borderColor: "var(--border)" }}>
                    <span className="font-medium">{item.title}</span>
                    <SourceChip sourceRef={item.ref} onSelect={setSelectedSource} />
                  </li>
                ))}
              </ul>
            ) : null}

            {docTab === "tasks" ? (
              <div className="flex flex-col gap-6">
                <div>
                  <h2 className="text-[16px] font-semibold mt-0 mb-3">Kandidat Tugas</h2>
                  <TaskTable
                    tasks={activeResult.tasks ?? []}
                    onToggle={(id, done) => void handleToggleTask(id, done)}
                    onSelectSource={setSelectedSource}
                  />
                </div>
                <div>
                  <h2 className="text-[16px] font-semibold mt-0 mb-3">Keputusan</h2>
                  {renderPoints(activeResult.decisions ?? [])}
                </div>
              </div>
            ) : null}

            {docTab === "entities" ? (
              <ul className="list-none p-0 m-0 flex flex-col gap-2">
                {(activeResult.entities ?? []).map((e, idx) => (
                  <li key={idx} className="flex items-center justify-between gap-3 py-2 border-b" style={{ borderColor: "var(--border)" }}>
                    <span>
                      <strong className="uppercase text-[12px] mr-2" style={{ color: "var(--accent)" }}>
                        {e.type}
                      </strong>
                      {e.value}
                    </span>
                    <SourceChip sourceRef={e.ref} onSelect={setSelectedSource} />
                  </li>
                ))}
              </ul>
            ) : null}
          </GlassPanel>
        </>
      ) : null}

      {activeResult.inputType === "data" && activeResult.data ? (
        <>
          <NeuSegmented
            ariaLabel="Tab hasil data"
            value={dataTab}
            onChange={setDataTab}
            options={[
              { value: "overview", label: t.tabOverview },
              { value: "trends", label: t.tabTrends },
              { value: "columns", label: t.tabColumns },
              { value: "anomalies", label: t.tabAnomalies }
            ]}
          />

          {activeResult.data.sheets.map((sheet) => (
            <div key={sheet.name} className="flex flex-col gap-4">
              <h2 className="text-[16px] font-semibold m-0">Sheet: {sheet.name}</h2>

              {dataTab === "overview" ? (
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  <StatCard label="Baris" value={sheet.rowCount} />
                  <StatCard label="Kolom" value={sheet.columnCount} />
                  <StatCard label="Duplikat" value={sheet.duplicateRows} />
                  {sheet.metrics.slice(0, 5).map((m) => (
                    <StatCard key={m.metricId} label={m.label} value={m.value} />
                  ))}
                </div>
              ) : null}

              {dataTab === "trends" ? (
                <div className="flex flex-col gap-4">
                  {sheet.trends.length === 0 ? (
                    <GlassPanel className="p-5">Tidak ada pasangan kolom tanggal + angka untuk tren.</GlassPanel>
                  ) : (
                    sheet.trends.map((tr) => (
                      <ChartCard key={`${tr.dateColumn}-${tr.valueColumn}`} trend={tr} />
                    ))
                  )}
                </div>
              ) : null}

              {dataTab === "columns" ? (
                <GlassPanel className="p-5 overflow-x-auto">
                  <table className="w-full border-collapse text-left text-[13px]">
                    <thead>
                      <tr style={{ borderBottom: "1px solid var(--border)", color: "var(--text-3)" }}>
                        <th className="py-2 pr-3">Kolom</th>
                        <th className="py-2 pr-3">Tipe</th>
                        <th className="py-2 pr-3">Isi</th>
                        <th className="py-2 pr-3">Kosong</th>
                        <th className="py-2 pr-3">Unik</th>
                        <th className="py-2">Statistik</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sheet.columns.map((c) => (
                        <tr key={c.name} style={{ borderBottom: "1px solid var(--border)" }}>
                          <td className="py-2 pr-3 font-medium">{c.name}</td>
                          <td className="py-2 pr-3">{c.inferredType}</td>
                          <td className="py-2 pr-3 font-mono-num">{c.count}</td>
                          <td className="py-2 pr-3 font-mono-num">{c.missing}</td>
                          <td className="py-2 pr-3 font-mono-num">{c.unique}</td>
                          <td className="py-2 font-mono-num">
                            {c.numeric
                              ? `sum=${c.numeric.sum}, avg=${c.numeric.mean}, min=${c.numeric.min}, max=${c.numeric.max}`
                              : c.dateRange
                                ? `${c.dateRange.min} .. ${c.dateRange.max}`
                                : (c.categories?.slice(0, 3).map((x) => `${x.value}(${x.count})`).join(", ") ?? "—")}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </GlassPanel>
              ) : null}

              {dataTab === "anomalies" ? (
                <GlassPanel className="p-5 flex flex-col gap-3">
                  <div>Baris duplikat: <strong className="font-mono-num">{sheet.duplicateRows}</strong></div>
                  {sheet.columns
                    .filter((c) => (c.numeric?.outliers.length ?? 0) > 0)
                    .map((c) => (
                      <div key={c.name}>
                        <div className="font-semibold mb-1">{c.name} (Pencilan IQR 1.5×)</div>
                        <ul className="m-0 pl-5 text-[13px] font-mono-num">
                          {c.numeric!.outliers.map((o, idx) => (
                            <li key={idx}>
                              Baris #{o.rowIndex}: {o.value} ({o.bound})
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                </GlassPanel>
              ) : null}
            </div>
          ))}
        </>
      ) : null}

      {activeResult.inputType === "meeting" ? (
        <GlassPanel className="p-5 flex flex-col gap-6">
          <div>
            <h2 className="text-[16px] font-semibold mt-0 mb-3">Notulen & Ringkasan</h2>
            {renderPoints(
              activeResult.summary?.length ? activeResult.summary : activeResult.extractive ?? []
            )}
          </div>
          <div>
            <h2 className="text-[16px] font-semibold mt-0 mb-3">Daftar Tugas</h2>
            <TaskTable
              tasks={activeResult.tasks ?? []}
              onToggle={(id, done) => void handleToggleTask(id, done)}
              onSelectSource={setSelectedSource}
            />
          </div>
          <div>
            <h2 className="text-[16px] font-semibold mt-0 mb-3">Keputusan</h2>
            {renderPoints(activeResult.decisions ?? [])}
          </div>
          <div>
            <h2 className="text-[16px] font-semibold mt-0 mb-3">Transkrip</h2>
            <ul className="list-none p-0 m-0 flex flex-col gap-2 text-[14px]">
              {(activeResult.transcript ?? []).map((seg, idx) => (
                <li key={idx} className="flex items-start gap-3 py-1.5 border-b" style={{ borderColor: "var(--border)" }}>
                  <SourceChip
                    sourceRef={{ kind: "time", startSec: seg.startSec, endSec: seg.endSec, quote: seg.text }}
                    onSelect={setSelectedSource}
                  />
                  <span>{seg.text}</span>
                </li>
              ))}
            </ul>
          </div>
        </GlassPanel>
      ) : null}

      {activeResult.inputType === "chat" && activeResult.chatStats ? (
        <>
          <NeuSegmented
            ariaLabel="Tab hasil chat"
            value={chatTab}
            onChange={setChatTab}
            options={[
              { value: "stats", label: t.tabStats },
              { value: "tasks", label: t.tabTasksDecisions },
              { value: "unanswered", label: t.tabUnanswered }
            ]}
          />

          {chatTab === "stats" ? (
            <div className="flex flex-col gap-4">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <StatCard label="Total pesan" value={activeResult.chatStats.totalMessages} />
                <StatCard
                  label="Jam tersibuk"
                  value={
                    activeResult.chatStats.busiestHour !== null
                      ? `${String(activeResult.chatStats.busiestHour).padStart(2, "0")}:00`
                      : "—"
                  }
                />
                <StatCard label="Hari tersibuk" value={activeResult.chatStats.busiestDay ?? "—"} />
                <StatCard
                  label="Belum terjawab"
                  value={activeResult.chatStats.unansweredQuestions.length}
                />
              </div>

              <GlassPanel className="p-5">
                <h2 className="text-[15px] font-semibold mt-0 mb-3">Pesan per peserta</h2>
                <ul className="list-none p-0 m-0 flex flex-col gap-2">
                  {activeResult.chatStats.messagesByAuthor.map((a) => (
                    <li key={a.author} className="flex justify-between py-1.5 border-b" style={{ borderColor: "var(--border)" }}>
                      <span>{a.author}</span>
                      <span className="font-mono-num font-semibold">{a.count}</span>
                    </li>
                  ))}
                </ul>
              </GlassPanel>
            </div>
          ) : null}

          {chatTab === "tasks" ? (
            <GlassPanel className="p-5 flex flex-col gap-6">
              <div>
                <h2 className="text-[16px] font-semibold mt-0 mb-3">Kandidat Tugas</h2>
                <TaskTable
                  tasks={activeResult.tasks ?? []}
                  onToggle={(id, done) => void handleToggleTask(id, done)}
                  onSelectSource={setSelectedSource}
                />
              </div>
              <div>
                <h2 className="text-[16px] font-semibold mt-0 mb-3">Keputusan</h2>
                {renderPoints(activeResult.decisions ?? [])}
              </div>
            </GlassPanel>
          ) : null}

          {chatTab === "unanswered" ? (
            <GlassPanel className="p-5">
              {activeResult.chatStats.unansweredQuestions.length === 0 ? (
                <p className="m-0 text-[14px]" style={{ color: "var(--text-3)" }}>
                  Tidak ada pertanyaan belum terjawab.
                </p>
              ) : (
                <ul className="list-none p-0 m-0 flex flex-col gap-3">
                  {activeResult.chatStats.unansweredQuestions.map((q) => (
                    <li key={q.line} className="p-3.5 rounded-[14px] border" style={{ background: "var(--bg)", borderColor: "var(--border)" }}>
                      <div className="flex items-center justify-between mb-1">
                        <strong>{q.author}</strong>
                        <SourceChip
                          sourceRef={{ kind: "chat", line: q.line, author: q.author, at: q.at, quote: q.text }}
                          onSelect={setSelectedSource}
                        />
                      </div>
                      <div>{q.text}</div>
                    </li>
                  ))}
                </ul>
              )}
            </GlassPanel>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
