import { describe, expect, it } from "vitest";
import {
  CreateJobRequestSchema,
  EngineHealthSchema,
  ProviderProfileSchema,
  ResultSchema,
  RuntimeStatusSchema,
  SpikeHelloResponseSchema,
  ToolHelloRequestSchema
} from "./index.js";

describe("shared schemas", () => {
  it("validates EngineHealth", () => {
    const parsed = EngineHealthSchema.parse({
      ok: true,
      service: "notulagentic-engine",
      version: "0.1.0",
      pid: 1234,
      uptimeSec: 1.5
    });
    expect(parsed.pid).toBe(1234);
  });

  it("defaults source on ToolHelloRequest", () => {
    const parsed = ToolHelloRequestSchema.parse({ message: "halo" });
    expect(parsed.source).toBe("n8n");
  });

  it("validates SpikeHelloResponse", () => {
    const parsed = SpikeHelloResponseSchema.parse({
      ok: true,
      enginePid: 100,
      workflowId: "na-hello-v1",
      n8nReply: {
        ok: true,
        echoed: "halo",
        source: "n8n",
        handledBy: "engine",
        pid: 100,
        timestamp: "2026-11-28T00:00:00.000Z"
      },
      roundTripMs: 42
    });
    expect(parsed.workflowId).toBe("na-hello-v1");
  });

  it("validates RuntimeStatus", () => {
    const parsed = RuntimeStatusSchema.parse({
      engine: "ready",
      n8n: "starting",
      workflow: "pending"
    });
    expect(parsed.engine).toBe("ready");
  });

  it("validates Result with citations and tasks", () => {
    const parsed = ResultSchema.parse({
      jobId: "job-1",
      inputType: "document",
      mode: { kind: "deterministic" },
      createdAt: "2026-11-28T10:00:00.000Z",
      durationMs: 120,
      extractive: [
        {
          id: "p1",
          text: "Rapat menyepakati anggaran Q1 sebesar Rp 50 juta.",
          refs: [{ kind: "page", page: 1, quote: "anggaran Q1 sebesar Rp 50 juta" }],
          status: "ok"
        }
      ],
      tasks: [
        {
          id: "t1",
          what: "Kirim laporan final",
          who: "Rina",
          due: "besok",
          refs: [{ kind: "page", page: 2, quote: "Rina tolong kirim laporan final besok" }],
          status: "ok"
        }
      ],
      warnings: []
    });
    expect(parsed.extractive).toHaveLength(1);
    expect(parsed.tasks?.[0]?.who).toBe("Rina");
  });

  it("defaults CreateJobRequest mode to deterministic and validates ProviderProfile", () => {
    const jobReq = CreateJobRequestSchema.parse({ filePath: "E:/doc.pdf" });
    expect(jobReq.mode.kind).toBe("deterministic");

    const profile = ProviderProfileSchema.parse({
      id: "prov-1",
      preset: "ollama",
      label: "Ollama Lokal",
      baseUrl: "http://127.0.0.1:11434/v1",
      defaultModel: "qwen2.5:7b"
    });
    expect(profile.preset).toBe("ollama");
  });
});
