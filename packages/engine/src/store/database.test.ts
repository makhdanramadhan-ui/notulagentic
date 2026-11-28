import { afterEach, describe, expect, it } from "vitest";
import { EngineStore } from "./database.js";

const stores: EngineStore[] = [];

afterEach(() => {
  while (stores.length > 0) {
    stores.pop()?.close();
  }
});

describe("EngineStore (SQLite)", () => {
  it("runs migrations and handles job + result lifecycle", () => {
    const store = new EngineStore(":memory:");
    stores.push(store);

    const job = store.createJob({
      id: "job-001",
      inputType: "document",
      fileName: "laporan-q1.pdf",
      filePath: "E:/laporan-q1.pdf",
      fileHash: "abc123",
      sizeBytes: 2048,
      mode: { kind: "deterministic" },
      template: null,
      status: "queued",
      stage: "queued",
      message: null,
      error: null,
      createdAt: "2026-11-28T10:00:00.000Z",
      finishedAt: null
    });
    expect(store.getJob(job.id)?.fileName).toBe("laporan-q1.pdf");

    const updated = store.updateJobStage(job.id, {
      status: "completed",
      stage: "completed",
      finishedAt: "2026-11-28T10:00:02.000Z"
    });
    expect(updated?.status).toBe("completed");

    store.saveResult({
      jobId: job.id,
      inputType: "document",
      mode: { kind: "deterministic" },
      createdAt: "2026-11-28T10:00:02.000Z",
      durationMs: 2000,
      warnings: []
    });
    expect(store.getResult(job.id)?.durationMs).toBe(2000);

    expect(store.listJobs({ search: "q1", inputType: "document", modeKind: "deterministic" })).toHaveLength(1);
    expect(store.deleteJob(job.id)).toBe(true);
    expect(store.getResult(job.id)).toBeNull();
  });

  it("persists providers and settings", () => {
    const store = new EngineStore(":memory:");
    stores.push(store);

    store.upsertProvider({
      id: "p1",
      preset: "ollama",
      label: "Ollama",
      baseUrl: "http://127.0.0.1:11434/v1",
      defaultModel: "qwen2.5:7b"
    });
    expect(store.listProviders()).toHaveLength(1);
    expect(store.deleteProvider("p1")).toBe(true);

    store.setSetting("language", "id");
    expect(store.getSetting<string>("language")).toBe("id");
  });
});
