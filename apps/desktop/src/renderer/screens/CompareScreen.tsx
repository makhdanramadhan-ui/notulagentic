import { useEffect, useState } from "react";
import type { JobRecord, Result } from "@notulagentic/shared";
import { GlassPanel, ModeBadge } from "../components/ui/Primitives";
import { Select } from "../components/ui/Select";
import { useText } from "../i18n/useText";

export function CompareScreen() {
  const tr = useText();
  const [jobs, setJobs] = useState<JobRecord[]>([]);
  const [leftId, setLeftId] = useState("");
  const [rightId, setRightId] = useState("");
  const [leftData, setLeftData] = useState<{ job: JobRecord; result: Result | null } | null>(null);
  const [rightData, setRightData] = useState<{ job: JobRecord; result: Result | null } | null>(null);

  useEffect(() => {
    void window.notulagentic.listJobs({ status: "completed" }).then((list) => {
      setJobs(list);
      if (list[0]) setLeftId(list[0].id);
      if (list[1]) setRightId(list[1].id);
    });
  }, []);

  useEffect(() => {
    if (!leftId) {
      setLeftData(null);
      return;
    }
    void window.notulagentic.getJob(leftId).then(setLeftData);
  }, [leftId]);

  useEffect(() => {
    if (!rightId) {
      setRightData(null);
      return;
    }
    void window.notulagentic.getJob(rightId).then(setRightData);
  }, [rightId]);

  const getPoints = (res: Result | null) =>
    (res?.summary?.length ? res.summary : res?.extractive ?? []).map((p) => p.text);

  const leftPoints = getPoints(leftData?.result ?? null);
  const rightPoints = getPoints(rightData?.result ?? null);
  const leftSet = new Set(leftPoints);
  const rightSet = new Set(rightPoints);

  const renderColumn = (
    label: string,
    selectedId: string,
    onChange: (id: string) => void,
    data: { job: JobRecord; result: Result | null } | null,
    points: string[],
    otherSet: Set<string>
  ) => (
    <GlassPanel className="p-5 flex flex-col gap-4">
      <label className="flex flex-col gap-1 text-[12px]" style={{ color: "var(--text-3)" }}>
        {label}
        <Select
          value={selectedId || undefined}
          onChange={onChange}
          searchable
          disabled={jobs.length === 0}
          placeholder={
            jobs.length === 0
              ? tr("Belum ada hasil. Proses file dulu di Beranda.", "No results yet. Process a file on Home first.")
              : tr("Pilih hasil", "Choose a result")
          }
          options={jobs.map((j) => ({
            value: j.id,
            label: j.fileName,
            hint: j.mode.kind === "deterministic" ? tr("Tanpa LLM", "Without LLM") : j.mode.model
          }))}
        />
      </label>

      {data?.result ? (
        <>
          <div className="flex items-center justify-between gap-2">
            <ModeBadge mode={data.result.mode} />
            <span className="font-mono-num text-[12px]" style={{ color: "var(--text-3)" }}>
              {(data.result.durationMs / 1000).toFixed(2)}s
            </span>
          </div>

          <ul className="list-none p-0 m-0 flex flex-col gap-2 text-[14px]">
            {points.map((txt, idx) => {
              const uniqueHere = !otherSet.has(txt);
              return (
                <li
                  key={idx}
                  className="p-3 rounded-[12px] border"
                  style={{
                    background: uniqueHere ? "var(--warn-bg)" : "var(--bg)",
                    borderColor: uniqueHere ? "var(--warn)" : "var(--border)"
                  }}
                >
                  {txt}
                </li>
              );
            })}
          </ul>
        </>
      ) : (
        <p className="text-[13px] m-0" style={{ color: "var(--text-3)" }}>
          {tr(
            "Pilih hasil yang sudah selesai untuk dibandingkan.",
            "Choose a finished result to compare."
          )}
        </p>
      )}
    </GlassPanel>
  );

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-[22px] font-bold m-0">{tr("Bandingkan hasil", "Compare results")}</h1>
        <p className="text-[14px] m-0 mt-1" style={{ color: "var(--text-2)" }}>
          {tr(
            "Bandingkan dua hasil berdampingan (mis. Tanpa LLM vs LLM). Baris yang hanya muncul di satu sisi ditandai kuning.",
            "Compare two results side by side (e.g. Without LLM vs LLM). Lines that appear on only one side are highlighted yellow."
          )}
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {renderColumn(
          tr("Hasil kiri", "Left result"),
          leftId,
          setLeftId,
          leftData,
          leftPoints,
          rightSet
        )}
        {renderColumn(
          tr("Hasil kanan", "Right result"),
          rightId,
          setRightId,
          rightData,
          rightPoints,
          leftSet
        )}
      </div>
    </div>
  );
}
