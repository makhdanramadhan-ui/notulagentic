import { describe, expect, it } from "vitest";
import type { JobRecord, Result } from "@notulagentic/shared";
import { exportResultToDocx } from "./docx.js";
import { exportResultToMarkdown } from "./markdown.js";

const sampleJob: JobRecord = {
  id: "job-exp-1",
  inputType: "document",
  fileName: "laporan.pdf",
  filePath: "E:/laporan.pdf",
  fileHash: "hash",
  sizeBytes: 1024,
  mode: { kind: "deterministic" },
  template: null,
  status: "completed",
  stage: "completed",
  message: "Selesai",
  error: null,
  createdAt: "2026-11-28T10:00:00.000Z",
  finishedAt: "2026-11-28T10:00:01.000Z"
};

const sampleResult: Result = {
  jobId: "job-exp-1",
  inputType: "document",
  mode: { kind: "deterministic" },
  createdAt: "2026-11-28T10:00:01.000Z",
  durationMs: 850,
  extractive: [
    {
      id: "ext-1",
      text: "Anggaran Q1 sebesar Rp 50 juta telah disetujui.",
      refs: [{ kind: "page", page: 1, quote: "Rp 50 juta" }],
      status: "ok"
    }
  ],
  tasks: [
    {
      id: "task-1",
      what: "Kirim laporan final",
      who: "Rina",
      due: "besok",
      refs: [{ kind: "page", page: 2, quote: "Kirim laporan final" }],
      status: "ok"
    }
  ],
  warnings: []
};

describe("export module", () => {
  it("exports Markdown with mode badge, citations, and task table", () => {
    const md = exportResultToMarkdown(sampleJob, sampleResult);
    expect(md).toContain("# laporan.pdf");
    expect(md).toContain("Tanpa LLM");
    expect(md).toContain("`[p1]`");
    expect(md).toContain("| [ ] | Kirim laporan final | Rina | besok | p2 |");
  });

  it("exports valid DOCX ZIP buffer", async () => {
    const buf = await exportResultToDocx(sampleJob, sampleResult);
    expect(buf.length).toBeGreaterThan(1000);
    expect(buf[0]).toBe(0x50);
    expect(buf[1]).toBe(0x4b);
  });
});
