import {
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType
} from "docx";
import type { JobRecord, Result } from "@notulagentic/shared";
import { formatSourceRef } from "./markdown.js";

function heading(text: string, level: (typeof HeadingLevel)[keyof typeof HeadingLevel]): Paragraph {
  return new Paragraph({ text, heading: level, spacing: { before: 200, after: 100 } });
}

function bullet(text: string, citation?: string): Paragraph {
  const runs = [new TextRun({ text })];
  if (citation) {
    runs.push(new TextRun({ text: ` [${citation}]`, italics: true, color: "475569" }));
  }
  return new Paragraph({
    bullet: { level: 0 },
    children: runs,
    spacing: { after: 60 }
  });
}

export async function exportResultToDocx(job: JobRecord, result: Result): Promise<Buffer> {
  const modeLabel =
    result.mode.kind === "deterministic"
      ? "Tanpa LLM (Deterministik)"
      : `LLM: ${result.mode.provider} · ${result.mode.model}`;

  const children: Array<Paragraph | Table> = [
    heading(`NotulAgentic — ${job.fileName}`, HeadingLevel.HEADING_1),
    new Paragraph({
      children: [
        new TextRun({ text: "Jenis: ", bold: true }),
        new TextRun({ text: `${result.inputType}   |   ` }),
        new TextRun({ text: "Mode: ", bold: true }),
        new TextRun({ text: `${modeLabel}   |   ` }),
        new TextRun({ text: "Durasi: ", bold: true }),
        new TextRun({ text: `${(result.durationMs / 1000).toFixed(2)} dtk` })
      ],
      spacing: { after: 200 }
    })
  ];

  const mainPoints = result.summary?.length ? result.summary : result.extractive ?? [];
  if (mainPoints.length > 0) {
    children.push(heading("Ringkasan", HeadingLevel.HEADING_2));
    for (const p of mainPoints) {
      children.push(bullet(p.text, p.refs.map(formatSourceRef).join(", ")));
    }
  }

  if (result.decisions && result.decisions.length > 0) {
    children.push(heading("Keputusan", HeadingLevel.HEADING_2));
    for (const d of result.decisions) {
      children.push(bullet(d.text, d.refs.map(formatSourceRef).join(", ")));
    }
  }

  if (result.tasks && result.tasks.length > 0) {
    children.push(heading("Daftar Tugas", HeadingLevel.HEADING_2));
    const headerRow = new TableRow({
      children: ["Uraian", "PIC", "Tenggat", "Sumber"].map(
        (label) =>
          new TableCell({
            children: [new Paragraph({ children: [new TextRun({ text: label, bold: true })] })]
          })
      )
    });
    const bodyRows = result.tasks.map(
      (t) =>
        new TableRow({
          children: [
            t.what,
            t.who ?? "—",
            t.due ?? "—",
            t.refs.map(formatSourceRef).join(", ") || "—"
          ].map((val) => new TableCell({ children: [new Paragraph({ text: val })] }))
        })
    );
    children.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [headerRow, ...bodyRows]
      })
    );
  }

  if (result.data) {
    children.push(heading("Profil Data", HeadingLevel.HEADING_2));
    for (const sheet of result.data.sheets) {
      children.push(heading(`Sheet: ${sheet.name}`, HeadingLevel.HEADING_3));
      children.push(
        new Paragraph({
          text: `Baris: ${sheet.rowCount}, Kolom: ${sheet.columnCount}, Duplikat: ${sheet.duplicateRows}`
        })
      );
      for (const m of sheet.metrics.slice(0, 20)) {
        children.push(bullet(`${m.label}: ${m.value}`, m.metricId));
      }
    }
  }

  if (result.chatStats) {
    const cs = result.chatStats;
    children.push(heading("Statistik Chat", HeadingLevel.HEADING_2));
    children.push(
      bullet(`Total pesan: ${cs.totalMessages} (pesan sistem diabaikan: ${cs.systemMessagesIgnored})`)
    );
    for (const q of cs.unansweredQuestions) {
      children.push(bullet(`Pertanyaan belum terjawab (${q.author}): ${q.text}`, `#${q.line}`));
    }
  }

  const doc = new Document({ sections: [{ children }] });
  return Packer.toBuffer(doc);
}
