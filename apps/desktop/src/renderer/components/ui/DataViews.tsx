import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";
import type { SheetTrend, SourceRef, Task } from "@notulagentic/shared";
import { GlassPanel, SourceChip } from "./Primitives";

export function StatCard({
  label,
  value,
  sub
}: {
  label: string;
  value: string | number;
  sub?: string;
}) {
  return (
    <GlassPanel className="p-4 flex flex-col gap-1">
      <span className="text-[13px]" style={{ color: "var(--text-3)" }}>
        {label}
      </span>
      <span className="font-mono-num text-[24px] font-semibold leading-tight">{value}</span>
      {sub ? (
        <span className="font-mono-num text-[12px]" style={{ color: "var(--text-2)" }}>
          {sub}
        </span>
      ) : null}
    </GlassPanel>
  );
}

export function ChartCard({ trend }: { trend: SheetTrend }) {
  return (
    <GlassPanel className="p-5">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-[16px] font-semibold m-0">
          {trend.valueColumn} ({trend.granularity === "day" ? "Harian" : "Bulanan"})
        </h3>
        <span className="font-mono-num text-[12px]" style={{ color: "var(--text-3)" }}>
          {trend.dateColumn}
        </span>
      </div>
      <div style={{ width: "100%", height: 240 }}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={trend.points}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
            <XAxis dataKey="period" stroke="var(--text-3)" fontSize={12} />
            <YAxis stroke="var(--text-3)" fontSize={12} />
            <Tooltip
              contentStyle={{
                background: "var(--glass-strong)",
                border: "1px solid var(--border)",
                borderRadius: 12,
                color: "var(--text)"
              }}
            />
            <Line
              type="monotone"
              dataKey="value"
              stroke="var(--accent)"
              strokeWidth={2.5}
              dot={{ r: 4, fill: "var(--accent)" }}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </GlassPanel>
  );
}

export function TaskTable({
  tasks,
  onToggle,
  onSelectSource
}: {
  tasks: Task[];
  onToggle: (taskId: string, done: boolean) => void;
  onSelectSource: (ref: SourceRef) => void;
}) {
  if (tasks.length === 0) {
    return (
      <p className="text-[14px]" style={{ color: "var(--text-3)" }}>
        Tidak ada kandidat tugas terdeteksi.
      </p>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-left text-[14px]">
        <thead>
          <tr style={{ borderBottom: "1px solid var(--border)", color: "var(--text-3)" }}>
            <th className="py-2 pr-3 w-10">Selesai</th>
            <th className="py-2 pr-3">Apa</th>
            <th className="py-2 pr-3">Siapa</th>
            <th className="py-2 pr-3">Tenggat</th>
            <th className="py-2">Sumber</th>
          </tr>
        </thead>
        <tbody>
          {tasks.map((t) => (
            <tr key={t.id} style={{ borderBottom: "1px solid var(--border)" }}>
              <td className="py-2.5 pr-3">
                <input
                  type="checkbox"
                  checked={Boolean(t.done)}
                  onChange={(e) => onToggle(t.id, e.target.checked)}
                  aria-label={`Tandai selesai: ${t.what}`}
                  className="w-5 h-5 cursor-pointer accent-indigo-600"
                />
              </td>
              <td
                className="py-2.5 pr-3"
                style={{
                  textDecoration: t.done ? "line-through" : "none",
                  opacity: t.done ? 0.65 : 1
                }}
              >
                {t.what}
              </td>
              <td className="py-2.5 pr-3 whitespace-nowrap">{t.who ?? "—"}</td>
              <td className="py-2.5 pr-3 whitespace-nowrap">{t.due ?? "—"}</td>
              <td className="py-2.5">
                <div className="flex flex-wrap gap-1">
                  {t.refs.map((r, idx) => (
                    <SourceChip key={idx} sourceRef={r} onSelect={onSelectSource} />
                  ))}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function TradeoffTable() {
  const rows: Array<[string, string, string]> = [
    [
      "Jenis ringkasan",
      "Kalimat penting diambil apa adanya dari file",
      "Ditulis ulang, lebih padat dan enak dibaca"
    ],
    [
      "Daftar tugas",
      'Hanya kalimat yang mengandung kata seperti "tolong", "deadline", "besok"',
      "Paham maksud: siapa, apa, kapan, walau diucapkan tidak langsung"
    ],
    [
      "Keputusan rapat",
      "Tidak bisa dibedakan dari kalimat biasa",
      "Dipisahkan: keputusan, risiko, hal yang menggantung"
    ],
    ["Konsistensi", "Selalu sama untuk file yang sama", "Bisa sedikit berbeda tiap kali dijalankan"],
    [
      "Risiko salah",
      "Tidak mengarang, tapi bisa melewatkan poin penting",
      "Bisa mengarang; tiap poin diberi rujukan agar bisa dicek"
    ],
    [
      "Privasi",
      "100% di laptop",
      "Lokal: tetap di laptop. Cloud: isi yang diproses dikirim ke provider"
    ],
    ["Kecepatan", "Hitungan detik", "Lebih lambat, tergantung model dan panjang file"],
    [
      "Biaya",
      "Gratis",
      "Lokal gratis tapi butuh laptop kuat; cloud gratis ada batas; berbayar per pemakaian"
    ],
    ["Kebutuhan laptop", "Ringan", "Model lokal butuh RAM besar"],
    ["Bahasa campur & gaul", "Kurang bagus", "Jauh lebih bagus"]
  ];

  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-left text-[13px]">
        <thead>
          <tr style={{ borderBottom: "1px solid var(--border)" }}>
            <th className="py-2 pr-3 font-semibold">Aspek</th>
            <th className="py-2 pr-3 font-semibold">Tanpa LLM</th>
            <th className="py-2 font-semibold">Dengan LLM</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([aspect, det, llm]) => (
            <tr key={aspect} style={{ borderBottom: "1px solid var(--border)" }}>
              <td className="py-2 pr-3 font-medium">{aspect}</td>
              <td className="py-2 pr-3" style={{ color: "var(--text-2)" }}>
                {det}
              </td>
              <td className="py-2" style={{ color: "var(--text-2)" }}>
                {llm}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
