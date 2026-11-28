import { createServer } from "node:http";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createEngineServer } from "../server.js";
import { WHATSAPP_UNSUPPORTED_MESSAGE } from "./builder.js";

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) rmSync(dir, { recursive: true, force: true });
  }
});

describe("R2 & R4: Routines API, folder execution, Telegram mock, and LLM builder", () => {
  it("runs a folder routine dry-run, real run, dedupe, and saves output to History", async () => {
    const tmp = mkdtempSync(path.join(os.tmpdir(), "na-rt-int-"));
    tempDirs.push(tmp);
    const docsDir = path.join(tmp, "docs");
    const outDir = path.join(tmp, "out");
    const dataDir = path.join(tmp, "data");
    const { mkdirSync } = await import("node:fs");
    mkdirSync(docsDir, { recursive: true });
    mkdirSync(outDir, { recursive: true });
    writeFileSync(
      path.join(docsDir, "rapat-q4.txt"),
      "Rapat Q4 memutuskan anggaran Rp15.000.000. Tolong Budi kirim laporan besok.",
      "utf8"
    );

    const token = "test-token-r2";
    const app = createEngineServer({ sessionToken: token, dataDir });
    const headers = { "x-na-token": token, "content-type": "application/json" };

    try {
      const c1 = await app.inject({
        method: "POST",
        url: "/connections",
        headers,
        payload: { kind: "folder", label: "Folder Rapat", config: { path: docsDir } }
      });
      const folderConnId = (c1.json() as { connection: { id: string } }).connection.id;

      const c2 = await app.inject({
        method: "POST",
        url: "/connections",
        headers,
        payload: { kind: "folder", label: "Folder Keluaran", config: { path: outDir } }
      });
      const outConnId = (c2.json() as { connection: { id: string } }).connection.id;

      const plan = {
        schemaVersion: 1,
        name: "Rangkum folder rapat",
        description: "Rangkum file teks dari folder rapat",
        timezone: "Asia/Jakarta",
        trigger: { id: "t1", block: "trigger.manual", params: {} },
        steps: [
          {
            id: "s1",
            block: "source.folder",
            params: {
              connectionId: folderConnId,
              recursive: false,
              fileTypes: ["txt"],
              range: { kind: "last_n_hours", hours: 24 },
              maxItems: 20
            }
          },
          { id: "s2", block: "filter.dedupe", params: { scope: "this_routine" } },
          { id: "s3", block: "logic.skip_if_empty", params: {} },
          { id: "s4", block: "process.summarize", params: { template: "default", mode: "deterministic" } },
          { id: "s5", block: "output.file", params: { connectionId: outConnId, format: "md", fileNameTemplate: "rekap-{date}" } },
          { id: "s6", block: "output.history", params: {} }
        ],
        missedRunPolicy: "ask"
      };

      const created = await app.inject({
        method: "POST",
        url: "/routines",
        headers,
        payload: { plan }
      });
      expect(created.statusCode).toBe(200);
      const rtId = (created.json() as { routine: { id: string } }).routine.id;

      // Dry-run: previews output without marking item processed
      const dry = await app.inject({
        method: "POST",
        url: `/routines/${rtId}/dry-run`,
        headers,
        payload: {}
      });
      expect(dry.statusCode).toBe(200);
      const dryRun = (dry.json() as { run: { status: string; itemsCount: number; outputs: Array<{ preview?: string }> } }).run;
      expect(dryRun.status).toBe("success");
      expect(dryRun.itemsCount).toBe(1);
      expect(dryRun.outputs.some((o) => String(o.preview ?? "").includes("Akan menulis file"))).toBe(true);

      // Real run: processes item, writes file, saves to History, marks processed
      const real = await app.inject({
        method: "POST",
        url: `/routines/${rtId}/run-now`,
        headers,
        payload: { triggerKind: "manual" }
      });
      const realRun = (real.json() as { run: { status: string; itemsCount: number; jobIds: string[] } }).run;
      expect(realRun.status).toBe("success");
      expect(realRun.itemsCount).toBe(1);
      expect(realRun.jobIds).toHaveLength(1);

      // Second run: dedupe + skip_if_empty -> skipped_empty
      const second = await app.inject({
        method: "POST",
        url: `/routines/${rtId}/run-now`,
        headers,
        payload: { triggerKind: "manual" }
      });
      expect((second.json() as { run: { status: string } }).run.status).toBe("skipped_empty");
    } finally {
      await app.close();
    }
  });

  it("enforces WhatsApp policy and auto-repairs invalid LLM builder plan", async () => {
    const tmp = mkdtempSync(path.join(os.tmpdir(), "na-rt-llm-"));
    tempDirs.push(tmp);
    let llmCalls = 0;

    const mockLlm = createServer((req, res) => {
      if (req.url === "/v1/chat/completions") {
        llmCalls += 1;
        res.writeHead(200, { "content-type": "application/json" });
        const content =
          llmCalls === 1
            ? JSON.stringify({
                type: "plan",
                explanation: "Draft awal tanpa output.history",
                plan: {
                  schemaVersion: 1,
                  name: "Digest mingguan",
                  description: "Gabungkan riwayat",
                  timezone: "Asia/Jakarta",
                  trigger: { id: "t1", block: "trigger.manual", params: {} },
                  steps: [{ id: "s1", block: "source.history", params: { inputTypes: [], range: { kind: "previous_week", weekStartsOn: "monday" } } }],
                  missedRunPolicy: "ask"
                }
              })
            : JSON.stringify({
                type: "plan",
                explanation: "Sudah diperbaiki dengan output.history.",
                plan: {
                  schemaVersion: 1,
                  name: "Digest mingguan",
                  description: "Gabungkan riwayat",
                  timezone: "Asia/Jakarta",
                  trigger: { id: "t1", block: "trigger.manual", params: {} },
                  steps: [
                    { id: "s1", block: "source.history", params: { inputTypes: [], range: { kind: "previous_week", weekStartsOn: "monday" } } },
                    { id: "s2", block: "process.summarize", params: { template: "default", mode: "deterministic" } },
                    { id: "s3", block: "output.history", params: {} }
                  ],
                  missedRunPolicy: "ask"
                }
              });
        res.end(
          JSON.stringify({
            choices: [{ message: { content } }]
          })
        );
        return;
      }
      res.writeHead(404);
      res.end();
    });

    await new Promise<void>((resolve) => mockLlm.listen(0, "127.0.0.1", resolve));
    const addr = mockLlm.address();
    const port = typeof addr === "object" && addr ? addr.port : 0;

    const token = "test-token-r4";
    const app = createEngineServer({ sessionToken: token, dataDir: path.join(tmp, "data") });
    const headers = { "x-na-token": token, "content-type": "application/json" };

    try {
      await app.inject({
        method: "POST",
        url: "/providers",
        headers,
        payload: {
          id: "prov-mock",
          preset: "custom",
          label: "Mock LLM",
          baseUrl: `http://127.0.0.1:${port}/v1`,
          defaultModel: "mock-model",
          supportsJsonMode: true,
          supportsTranscription: false
        }
      });

      const waRes = await app.inject({
        method: "POST",
        url: "/routines/builder",
        headers,
        payload: { message: "Tolong baca grup WhatsApp Tim Proyek otomatis tiap malam", profileId: "prov-mock" }
      });
      const waBody = waRes.json() as { response: { type: string; reason: string } };
      expect(waBody.response.type).toBe("unsupported");
      expect(waBody.response.reason).toBe(WHATSAPP_UNSUPPORTED_MESSAGE);

      const planRes = await app.inject({
        method: "POST",
        url: "/routines/builder",
        headers,
        payload: { message: "Buat digest mingguan dari Riwayat", profileId: "prov-mock" }
      });
      const planBody = planRes.json() as { response: { type: string; plan?: { name: string } }; attempts: number };
      expect(planBody.response.type).toBe("plan");
      expect(planBody.attempts).toBe(2);
      expect(planBody.response.plan?.name).toBe("Digest mingguan");
    } finally {
      await app.close();
      await new Promise<void>((resolve) => mockLlm.close(() => resolve()));
    }
  });
});
