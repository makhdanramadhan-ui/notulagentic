import { describe, expect, it } from "vitest";
import {
  EngineHealthSchema,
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
});
