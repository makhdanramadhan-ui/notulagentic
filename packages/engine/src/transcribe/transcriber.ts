import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import type { TranscriptSegment } from "@notulagentic/shared";

export interface TranscriptionConfig {
  mode: "local" | "provider" | "off";
  language?: "auto" | "id" | "en";
  localModelPath?: string;
  whisperBin?: string;
  ffmpegBin?: string;
  providerBaseUrl?: string;
  providerModel?: string;
  providerApiKey?: string;
}

function runBin(bin: string, args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    const proc = spawn(bin, args, { windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    proc.stdout.on("data", (c: Buffer) => {
      stdout += c.toString("utf8");
    });
    proc.stderr.on("data", (c: Buffer) => {
      stderr += c.toString("utf8");
    });
    proc.on("error", reject);
    proc.on("exit", (code) => {
      if (code === 0) resolve(stdout);
      else reject(new Error(`${path.basename(bin)} gagal (exit ${code}): ${stderr.slice(-400)}`));
    });
  });
}

function parseTimestampSec(ts: string): number {
  const m = ts.match(/(\d{2}):(\d{2}):(\d{2})[.,](\d{3})/);
  if (!m) return 0;
  return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number(m[4]) / 1000;
}

export function parseWhisperStdout(stdout: string): TranscriptSegment[] {
  const segments: TranscriptSegment[] = [];
  const lineRegex = /\[(\d{2}:\d{2}:\d{2}[.,]\d{3})\s*-->\s*(\d{2}:\d{2}:\d{2}[.,]\d{3})\]\s*(.+)/;
  for (const line of stdout.split(/\r?\n/)) {
    const match = line.match(lineRegex);
    if (!match) continue;
    const text = (match[3] ?? "").trim();
    if (!text) continue;
    segments.push({
      startSec: Number(parseTimestampSec(match[1]!).toFixed(2)),
      endSec: Number(parseTimestampSec(match[2]!).toFixed(2)),
      text
    });
  }
  return segments;
}

export async function transcribeWithProvider(
  audioPath: string,
  config: TranscriptionConfig
): Promise<TranscriptSegment[]> {
  if (!config.providerBaseUrl) {
    throw new Error("Base URL provider transkripsi belum diatur.");
  }
  const url = `${config.providerBaseUrl.replace(/\/$/, "")}/audio/transcriptions`;
  const form = new FormData();
  const buf = readFileSync(audioPath);
  form.append("file", new Blob([buf]), path.basename(audioPath));
  form.append("model", config.providerModel ?? "whisper-1");
  form.append("response_format", "verbose_json");
  if (config.language && config.language !== "auto") {
    form.append("language", config.language);
  }

  const headers: Record<string, string> = {};
  if (config.providerApiKey) {
    headers.authorization = `Bearer ${config.providerApiKey}`;
  }

  const res = await fetch(url, { method: "POST", headers, body: form });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`Transkripsi provider gagal (HTTP ${res.status}): ${text.slice(0, 300)}`);
  }

  const json = JSON.parse(text) as {
    text?: string;
    segments?: Array<{ start?: number; end?: number; text?: string }>;
  };

  if (Array.isArray(json.segments) && json.segments.length > 0) {
    return json.segments
      .map((s) => ({
        startSec: Number((s.start ?? 0).toFixed(2)),
        endSec: Number((s.end ?? 0).toFixed(2)),
        text: (s.text ?? "").trim()
      }))
      .filter((s) => s.text.length > 0);
  }

  if (json.text?.trim()) {
    return [{ startSec: 0, endSec: 0, text: json.text.trim() }];
  }
  return [];
}

export async function transcribeAudioFile(
  filePath: string,
  config: TranscriptionConfig
): Promise<TranscriptSegment[]> {
  if (config.mode === "off") {
    throw new Error("Atur transkripsi dulu di Pengaturan → Transkripsi sebelum memproses rekaman rapat.");
  }

  if (config.mode === "provider") {
    return transcribeWithProvider(filePath, config);
  }

  const whisperBin = config.whisperBin ?? "whisper-cli";
  const ffmpegBin = config.ffmpegBin ?? "ffmpeg";
  if (!config.localModelPath || !existsSync(config.localModelPath)) {
    throw new Error(
      "Model whisper lokal belum diunduh. Unduh model di Pengaturan → Transkripsi terlebih dahulu."
    );
  }

  const tmpDir = mkdtempSync(path.join(os.tmpdir(), "na-whisper-"));
  const wavPath = path.join(tmpDir, "audio-16k.wav");
  try {
    await runBin(ffmpegBin, ["-y", "-i", filePath, "-ar", "16000", "-ac", "1", "-c:a", "pcm_s16le", wavPath]);
    const args = ["-m", config.localModelPath, "-f", wavPath];
    if (config.language && config.language !== "auto") {
      args.push("-l", config.language);
    }
    const stdout = await runBin(whisperBin, args);
    return parseWhisperStdout(stdout);
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }
}
