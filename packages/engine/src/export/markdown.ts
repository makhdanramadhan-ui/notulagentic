import type { JobRecord, Result, SourceRef } from "@notulagentic/shared";

export function formatSourceRef(ref: SourceRef): string {
  switch (ref.kind) {
    case "page":
      return `p${ref.page}`;
    case "slide":
      return ref.part === "notes" ? `s${ref.slide}-notes` : `s${ref.slide}`;
    case "time": {
      const m = Math.floor(ref.startSec / 60);
      const s = Math.floor(ref.startSec % 60);
      return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
    }
    case "chat":
      return `#${ref.line} (${ref.author})`;
    case "metric":
      return ref.metricId;
  }
}

export function exportResultToMarkdown(job: JobRecord, result: Result): string {
  const lines: string[] = [];
  const modeLabel =
    result.mode.kind === "deterministic"
      ? "Tanpa LLM (Deterministik)"
      : `LLM: ${result.mode.provider} · ${result.mode.model}`;

  lines.push(`# ${job.fileName}`);
  lines.push("");
  lines.push(`- **Jenis:** ${result.inputType}`);
  lines.push(`- **Mode:** ${modeLabel}`);
  lines.push(`- **Waktu proses:** ${(result.durationMs / 1000).toFixed(2)} dtk`);
  lines.push(`- **Dibuat:** ${result.createdAt}`);
  lines.push("");

  if (result.summary && result.summary.length > 0) {
    lines.push("## Ringkasan");
    lines.push("");
    for (const p of result.summary) {
      const cites = p.refs.map(formatSourceRef).join(", ");
      lines.push(`- ${p.text}${cites ? ` \`[${cites}]\`` : ""}`);
    }
    lines.push("");
  }

  if (result.extractive && result.extractive.length > 0) {
    lines.push("## Ringkasan Ekstraktif");
    lines.push("");
    for (const p of result.extractive) {
      const cites = p.refs.map(formatSourceRef).join(", ");
      lines.push(`- ${p.text}${cites ? ` \`[${cites}]\`` : ""}`);
    }
    lines.push("");
  }

  if (result.outline && result.outline.length > 0) {
    lines.push("## Kerangka");
    lines.push("");
    for (const item of result.outline) {
      lines.push(`- ${item.title} \`[${formatSourceRef(item.ref)}]\``);
    }
    lines.push("");
  }

  if (result.decisions && result.decisions.length > 0) {
    lines.push("## Keputusan");
    lines.push("");
    for (const d of result.decisions) {
      const cites = d.refs.map(formatSourceRef).join(", ");
      lines.push(`- ${d.text}${cites ? ` \`[${cites}]\`` : ""}`);
    }
    lines.push("");
  }

  if (result.tasks && result.tasks.length > 0) {
    lines.push("## Daftar Tugas");
    lines.push("");
    lines.push("| Status | Uraian | PIC | Tenggat | Sumber |");
    lines.push("|---|---|---|---|---|");
    for (const t of result.tasks) {
      const cites = t.refs.map(formatSourceRef).join(", ");
      lines.push(
        `| ${t.done ? "[x]" : "[ ]"} | ${t.what.replace(/\|/g, "\\|")} | ${t.who ?? "—"} | ${t.due ?? "—"} | ${cites || "—"} |`
      );
    }
    lines.push("");
  }

  if (result.entities && result.entities.length > 0) {
    lines.push("## Entitas Terdeteksi");
    lines.push("");
    for (const e of result.entities) {
      lines.push(`- **${e.type}**: ${e.value} \`[${formatSourceRef(e.ref)}]\``);
    }
    lines.push("");
  }

  if (result.data) {
    lines.push("## Profil Data");
    lines.push("");
    for (const sheet of result.data.sheets) {
      lines.push(`### Sheet: ${sheet.name}`);
      lines.push(
        `- Baris: ${sheet.rowCount} · Kolom: ${sheet.columnCount} · Duplikat: ${sheet.duplicateRows}`
      );
      lines.push("");
      lines.push("| Kolom | Tipe | Isi | Kosong | Unik | Ringkasan |");
      lines.push("|---|---|---|---|---|---|");
      for (const col of sheet.columns) {
        const detail = col.numeric
          ? `total=${col.numeric.sum}, rata=${col.numeric.mean}, min=${col.numeric.min}, maks=${col.numeric.max}, pencilan=${col.numeric.outliers.length}`
          : col.dateRange
            ? `${col.dateRange.min} .. ${col.dateRange.max}`
            : (col.categories?.slice(0, 3).map((c) => `${c.value} (${c.count})`).join(", ") ?? "—");
        lines.push(
          `| ${col.name} | ${col.inferredType} | ${col.count} | ${col.missing} | ${col.unique} | ${detail} |`
        );
      }
      lines.push("");
    }
  }

  if (result.chatStats) {
    const cs = result.chatStats;
    lines.push("## Statistik Chat");
    lines.push("");
    lines.push(`- Total pesan: ${cs.totalMessages} (pesan sistem diabaikan: ${cs.systemMessagesIgnored})`);
    if (cs.dateRange) lines.push(`- Rentang: ${cs.dateRange.start} .. ${cs.dateRange.end}`);
    if (cs.busiestHour !== null) lines.push(`- Jam paling aktif: ${String(cs.busiestHour).padStart(2, "0")}:00`);
    if (cs.busiestDay) lines.push(`- Hari paling aktif: ${cs.busiestDay}`);
    lines.push("");
    if (cs.unansweredQuestions.length > 0) {
      lines.push("### Pertanyaan Belum Terjawab");
      lines.push("");
      for (const q of cs.unansweredQuestions) {
        lines.push(`- **${q.author}** (\`#${q.line}\`): ${q.text}`);
      }
      lines.push("");
    }
  }

  if (result.keywords && result.keywords.length > 0) {
    lines.push("## Kata Kunci");
    lines.push("");
    lines.push(result.keywords.join(", "));
    lines.push("");
  }

  return lines.join("\n").trim() + "\n";
}
