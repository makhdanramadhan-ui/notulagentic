import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import Fastify, { type FastifyInstance } from "fastify";
import { afterEach, describe, expect, it } from "vitest";
import { computeFileSha256, verifyFileSha256 } from "./models.js";
import { parseWhisperStdout, transcribeAudioFile } from "./transcriber.js";

const servers: FastifyInstance[] = [];

afterEach(async () => {
  while (servers.length > 0) {
    await servers.pop()?.close();
  }
});

describe("transcription module (M4)", () => {
  it("parses whisper.cpp timestamped stdout into TranscriptSegment[]", () => {
    const sample = `[00:00:00.000 --> 00:00:04.500]  Selamat pagi tim, kita mulai rapat Q1.
[00:00:04.500 --> 00:00:10.250]  Tolong Rina kirim laporan besok.`;
    const segs = parseWhisperStdout(sample);
    expect(segs).toHaveLength(2);
    expect(segs[0]).toMatchObject({ startSec: 0, endSec: 4.5 });
    expect(segs[1]?.text).toContain("Tolong Rina");
  });

  it("verifies SHA-256 checksums for downloaded models", async () => {
    const tmp = mkdtempSync(path.join(os.tmpdir(), "na-sha-"));
    try {
      const f = path.join(tmp, "model.bin");
      writeFileSync(f, "notulagentic-model-test", "utf8");
      const sha = await computeFileSha256(f);
      expect(await verifyFileSha256(f, sha)).toBe(true);
      expect(await verifyFileSha256(f, "0".repeat(64))).toBe(false);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  it("transcribes via OpenAI-compatible provider endpoint and rejects when off", async () => {
    const tmp = mkdtempSync(path.join(os.tmpdir(), "na-aud-"));
    const audioPath = path.join(tmp, "meeting.wav");
    writeFileSync(audioPath, Buffer.from("RIFF0000WAVE"));

    try {
      await expect(transcribeAudioFile(audioPath, { mode: "off" })).rejects.toThrow(
        /Atur transkripsi dulu/i
      );

      const mock = Fastify();
      servers.push(mock);
      mock.addContentTypeParser("multipart/form-data", (_req, payload, done) => {
        const chunks: Buffer[] = [];
        payload.on("data", (c: Buffer) => chunks.push(c));
        payload.on("end", () => done(null, Buffer.concat(chunks)));
      });
      mock.post("/v1/audio/transcriptions", async () => ({
        segments: [
          { start: 0, end: 5.2, text: "Diputuskan rilis v1 dilakukan bulan depan." },
          { start: 5.2, end: 11.0, text: "Tolong Dimas siapkan dokumen evaluasi paling lambat Jumat." }
        ]
      }));

      const baseUrl = `${await mock.listen({ host: "127.0.0.1", port: 0 })}/v1`;
      const segs = await transcribeAudioFile(audioPath, {
        mode: "provider",
        providerBaseUrl: baseUrl,
        providerModel: "whisper-1",
        providerApiKey: "sk-test"
      });
      expect(segs).toHaveLength(2);
      expect(segs[0]?.text).toContain("Diputuskan");
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });
});
