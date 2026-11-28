import Fastify, { type FastifyInstance } from "fastify";
import { afterEach, describe, expect, it } from "vitest";
import type { ProviderProfile, Result } from "@notulagentic/shared";
import type { ParsedDocument } from "../parsers/types.js";
import { chunkUnits } from "./chunking.js";
import { enrichResultWithLlm } from "./pipeline.js";
import { validateLlmPoints, validateSentenceNumbers } from "./validation.js";

const servers: FastifyInstance[] = [];

afterEach(async () => {
  while (servers.length > 0) {
    await servers.pop()?.close();
  }
});

describe("LLM gateway, chunking, citation & number validation (M3)", () => {
  it("chunks units with 1-unit overlap", () => {
    const units = Array.from({ length: 5 }, (_, i) => ({
      id: `p${i + 1}`,
      text: "A".repeat(1200),
      ref: { kind: "page" as const, page: i + 1, quote: `Page ${i + 1}` }
    }));
    const chunks = chunkUnits(units, 1000);
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks[1]?.refMap["p2"]).toBeDefined();
  });

  it("flags unverified citations and number mismatches", () => {
    const refMap = {
      "m:sheet:Sales/col:Total/sum": {
        kind: "metric" as const,
        metricId: "sheet:Sales/col:Total/sum",
        value: 1590
      }
    };

    const points = validateLlmPoints(
      [
        { text: "Total penjualan mencapai 1.590 unit.", refIds: ["m:sheet:Sales/col:Total/sum"] },
        { text: "Total penjualan mencapai 9.999 unit.", refIds: ["m:sheet:Sales/col:Total/sum"] },
        { text: "Klaim tanpa sumber.", refIds: ["p999"] }
      ],
      refMap,
      "t",
      true
    );

    expect(points[0]?.status).toBe("ok");
    expect(points[1]?.status).toBe("number_mismatch");
    expect(points[2]?.status).toBe("unverified");
    expect(validateSentenceNumbers("Naik Rp 50 juta", [50_000_000])).toBe(true);
    expect(validateSentenceNumbers("Naik Rp 75 juta", [50_000_000])).toBe(false);
  });

  it("retries schema repair once and enriches document via OpenAI-compatible mock", async () => {
    let calls = 0;
    const mock = Fastify();
    servers.push(mock);

    mock.post("/v1/chat/completions", async (req) => {
      calls++;
      expect(req.headers.authorization).toBe("Bearer test-key-secret");
      if (calls === 1) {
        return {
          choices: [{ message: { content: "not valid json at all" } }]
        };
      }
      return {
        choices: [
          {
            message: {
              content: JSON.stringify({
                summary: [{ text: "Anggaran Q1 Rp 45 juta disetujui.", refIds: ["p1"] }],
                decisions: [{ text: "Lanjut uji ke semua divisi.", refIds: ["p1"] }],
                tasks: [{ what: "Kirim evaluasi", who: "Dimas", due: "22 Maret 2026", refIds: ["p2"] }],
                openQuestions: [],
                risks: []
              })
            }
          }
        ]
      };
    });

    const baseUrl = `${await mock.listen({ host: "127.0.0.1", port: 0 })}/v1`;
    const profile: ProviderProfile = {
      id: "mock-1",
      preset: "custom",
      label: "Mock LLM",
      baseUrl,
      defaultModel: "mock-model",
      supportsJsonMode: true
    };

    const parsed: ParsedDocument = {
      kind: "document",
      format: "pdf",
      outline: [],
      fullText: "Anggaran Q1 Rp 45 juta disetujui.",
      warnings: [],
      units: [
        { id: "p1", text: "Anggaran Q1 Rp 45 juta disetujui.", ref: { kind: "page", page: 1, quote: "Rp 45 juta" } },
        { id: "p2", text: "Tolong Dimas kirim evaluasi 22 Maret 2026.", ref: { kind: "page", page: 2, quote: "Dimas" } }
      ]
    };

    const draft: Result = {
      jobId: "j1",
      inputType: "document",
      mode: { kind: "llm", provider: "Mock LLM", model: "mock-model", profileId: "mock-1" },
      createdAt: "2026-11-28T00:00:00.000Z",
      durationMs: 10,
      warnings: []
    };

    const enriched = await enrichResultWithLlm({
      parsed,
      draftResult: draft,
      profile,
      apiKey: "test-key-secret"
    });

    expect(calls).toBe(2);
    expect(enriched.summary?.[0]?.status).toBe("ok");
    expect(enriched.tasks?.[0]?.who).toBe("Dimas");
  });
});
