import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildDeterministicResult } from "../packages/engine/dist/analyze/index.js";
import { parseFile } from "../packages/engine/dist/parsers/index.js";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const fixturesDir = path.join(rootDir, "fixtures");
const reportsDir = path.join(rootDir, "eval", "reports");
mkdirSync(reportsDir, { recursive: true });

const CASES = [
  { name: "sample-report.pdf", expectedType: "document" },
  { name: "sample-doc.docx", expectedType: "document" },
  { name: "sample-slides.pptx", expectedType: "document" },
  { name: "sample-report.md", expectedType: "document" },
  { name: "sample-sales.xlsx", expectedType: "data", expectedSum: 1590 },
  { name: "sample-sales.csv", expectedType: "data", expectedDuplicates: 1 },
  { name: "whatsapp-android-id.txt", expectedType: "chat", expectedMessages: 5 },
  { name: "whatsapp-ios-en.txt", expectedType: "chat", expectedMessages: 4 },
  { name: "whatsapp-export.zip", expectedType: "chat", expectedMessages: 5 }
];

async function main() {
  const rows = [];
  let totalValidCitations = 0;
  let totalPoints = 0;
  let dataExactPass = 0;
  let dataTotal = 0;

  for (const item of CASES) {
    const filePath = path.join(fixturesDir, item.name);
    const t0 = Date.now();
    const { parsed } = await parseFile(filePath);
    const result = buildDeterministicResult({
      jobId: `eval-${item.name}`,
      parsed,
      mode: { kind: "deterministic" },
      durationMs: Math.max(1, Date.now() - t0)
    });
    const elapsedMs = Date.now() - t0;

    const points = [...(result.extractive ?? []), ...(result.decisions ?? [])];
    const validCites = points.filter((p) => p.refs.length > 0 && p.status === "ok").length;
    totalPoints += points.length;
    totalValidCitations += validCites;

    let numericCheck = "—";
    if (item.expectedType === "data") {
      dataTotal++;
      const sheet = result.data?.sheets[0];
      if (item.expectedSum !== undefined) {
        const sum = sheet?.columns.find((c) => c.name === "Total")?.numeric?.sum;
        const ok = sum === item.expectedSum;
        if (ok) dataExactPass++;
        numericCheck = ok ? `100% (sum=${sum})` : `FAIL (got ${sum})`;
      } else if (item.expectedDuplicates !== undefined) {
        const ok = sheet?.duplicateRows === item.expectedDuplicates;
        if (ok) dataExactPass++;
        numericCheck = ok ? `100% (dup=${sheet?.duplicateRows})` : "FAIL";
      }
    }

    rows.push({
      file: item.name,
      type: result.inputType,
      elapsedMs,
      points: points.length,
      tasks: result.tasks?.length ?? 0,
      numericCheck
    });
  }

  const citationPct = totalPoints > 0 ? ((totalValidCitations / totalPoints) * 100).toFixed(1) : "100.0";
  const dataPct = dataTotal > 0 ? ((dataExactPass / dataTotal) * 100).toFixed(1) : "100.0";
  const dateStr = new Date().toISOString().slice(0, 10);
  const reportPath = path.join(reportsDir, `${dateStr}-fixtures-deterministic.md`);

  const md = [
    `# Evaluation Report — Deterministic Mode (${dateStr})`,
    "",
    `- Mode: \`deterministic\` (offline, zero LLM cost)`,
    `- Valid citations: **${citationPct}%** (${totalValidCitations}/${totalPoints})`,
    `- Data numeric accuracy: **${dataPct}%** (${dataExactPass}/${dataTotal})`,
    "",
    "| File | Type | Time (ms) | Points | Candidate Tasks | Numeric Accuracy |",
    "|---|---|---:|---:|---:|---|",
    ...rows.map(
      (r) => `| ${r.file} | ${r.type} | ${r.elapsedMs} | ${r.points} | ${r.tasks} | ${r.numericCheck} |`
    ),
    ""
  ].join("\n");

  writeFileSync(reportPath, md, "utf8");
  console.log(`Eval report written to ${reportPath}`);
  console.log(md);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
