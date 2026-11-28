import { createHash } from "node:crypto";
import { createReadStream, createWriteStream, existsSync, mkdirSync, unlinkSync } from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

export interface WhisperModelSpec {
  id: "tiny" | "base" | "small" | "medium";
  label: string;
  sizeMb: number;
  fileName: string;
  url: string;
  sha256: string;
}

export const WHISPER_MODELS: WhisperModelSpec[] = [
  {
    id: "tiny",
    label: "Tiny (cepat, ringan)",
    sizeMb: 75,
    fileName: "ggml-tiny.bin",
    url: "https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-tiny.bin",
    sha256: "be07e048e1e599ad46341c8d2a135645097a538221678b7acdd1b1919c6e1b21"
  },
  {
    id: "base",
    label: "Base (seimbang)",
    sizeMb: 142,
    fileName: "ggml-base.bin",
    url: "https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base.bin",
    sha256: "60ed5bc3dd14eea856493d334349b405782ddcaf0028d4b5df4088345fba2efe"
  },
  {
    id: "small",
    label: "Small (akurat untuk ID/EN)",
    sizeMb: 466,
    fileName: "ggml-small.bin",
    url: "https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-small.bin",
    sha256: "1be3a9b2063867b937e64e2ec7483364a79917e157fa98c5d94b5c1fffea987b"
  },
  {
    id: "medium",
    label: "Medium (terbaik, RAM besar)",
    sizeMb: 1530,
    fileName: "ggml-medium.bin",
    url: "https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-medium.bin",
    sha256: "6c14d5adee5f86394037b4e4e8b59f1673b6cee10e3cf0b11bbdbee79c156208"
  }
];

export async function computeFileSha256(filePath: string): Promise<string> {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(filePath)) {
    hash.update(chunk as Buffer);
  }
  return hash.digest("hex");
}

export async function verifyFileSha256(filePath: string, expectedSha256: string): Promise<boolean> {
  const actual = await computeFileSha256(filePath);
  return actual.toLowerCase() === expectedSha256.toLowerCase();
}

export async function downloadWhisperModel(
  modelId: WhisperModelSpec["id"],
  modelsDir: string
): Promise<{ filePath: string; verified: boolean }> {
  const spec = WHISPER_MODELS.find((m) => m.id === modelId);
  if (!spec) throw new Error(`Model whisper tidak dikenal: ${modelId}`);

  mkdirSync(modelsDir, { recursive: true });
  const targetPath = path.join(modelsDir, spec.fileName);
  if (existsSync(targetPath)) {
    const ok = await verifyFileSha256(targetPath, spec.sha256);
    if (ok) return { filePath: targetPath, verified: true };
    unlinkSync(targetPath);
  }

  const res = await fetch(spec.url);
  if (!res.ok || !res.body) {
    throw new Error(`Gagal mengunduh model ${spec.fileName} (HTTP ${res.status})`);
  }

  const tmpPath = `${targetPath}.download`;
  const nodeStream = Readable.fromWeb(res.body as unknown as import("node:stream/web").ReadableStream);
  await pipeline(nodeStream, createWriteStream(tmpPath));

  const valid = await verifyFileSha256(tmpPath, spec.sha256);
  if (!valid) {
    unlinkSync(tmpPath);
    throw new Error(`Checksum SHA-256 tidak cocok untuk ${spec.fileName}. File dihapus.`);
  }

  const { renameSync } = await import("node:fs");
  renameSync(tmpPath, targetPath);
  return { filePath: targetPath, verified: true };
}
