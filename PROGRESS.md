# Progress — NotulAgentic

Sumber kebenaran: [docs/PRD.md](docs/PRD.md). Keputusan teknis & hasil `[VERIFIKASI]`: [docs/DECISIONS.md](docs/DECISIONS.md).

## Status saat ini

- Milestone selesai: **M0**, **M1**, **M2**, dan **M3 — LLM**.
- Milestone berikutnya: **M4 — Rapat** (transkripsi `ffmpeg` + `whisper.cpp` lokal dengan verifikasi checksum SHA-256, transkripsi via provider OpenAI-compatible, workflow `na-meeting-v1.json`).

## Selesai

- [x] **M0**: Prasyarat, repo publik `makhdanramadhan-ui/notulagentic`, spike embedded `n8n@2.49.8` + Electron + Node 24 bawaan (`7f9fb5a`, `ad872ec`, `fd06672`).
- [x] **M1**: Skema zod penuh (`packages/shared`), SQLite `node:sqlite`, parser semua format + 11 fixture uji, analisis deterministik, API Job & SSE (`15a3789`, `3be7ca7`).
- [x] **M2**: 4 workflow n8n deterministik, ekspor DOCX & Markdown, design system Glassmorphism + Neumorphism, layar inti `S0`/`S2`–`S5`/`S7`, E2E nyata + `axe-core` 0 pelanggaran serius/kritis (`10ec3a3`, `e4cf377`).
- [x] **M3**:
  - Klien OpenAI-compatible (`packages/engine/src/llm/client.ts`), 10 preset provider §10.2 (`presets.ts`), deteksi lokal Ollama & LM Studio, retry perbaikan skema JSON 1×.
  - Chunking dengan overlap 1 unit (`chunking.ts`), validasi rujukan (`unverified`) & validasi angka toleransi ±0,5% (`number_mismatch`, `validation.ts`), prompt di `resources/prompts/`, dan pipeline map-reduce + `data.narrate` (`pipeline.ts`).
  - Penyimpanan API key terenkripsi lewat Electron `safeStorage` (`provider-keys.bin`) yang disuntik ke memori Engine via `/internal/keys` (kunci tidak pernah masuk SQLite maupun n8n).
  - Cabang mode LLM pada workflow `na-document-v1`, `na-data-v1`, `na-chat-v1`, penanganan error FR-JOB-07 tanpa fallback diam-diam (Coba lagi / Ganti model / Lanjutkan tanpa LLM), kotak privasi "Yang akan dikirim ke luar" di S3, Wizard 6 langkah (`WizardScreen` S1), dan Pengaturan lengkap (`SettingsScreen` S8).

## Riwayat commit dan verifikasi

| Tanggal | Tugas | Commit | Perintah cek & hasil |
|---|---|---|---|
| 2026-11-28 | Kerangka awal repo & README | `7f9fb5a` | Cek kata terlarang README §21.5 -> PASS (exit 0) |
| 2026-11-28 | Spike M0 embedded n8n + Electron | `ad872ec`, `fd06672` | `verify-m0-spike.mjs` & `verify-m0-electron.mjs` -> exit 0 |
| 2026-11-28 | M1 Engine dasar | `15a3789`, `3be7ca7` | `pnpm build/typecheck/lint/test` -> 24 passed (exit 0) |
| 2026-11-28 | M2 Workflow tanpa LLM + UI inti | `10ec3a3`, `e4cf377` | `pnpm test` -> 26 passed; `verify-m2-e2e.mjs` & `verify-axe-ui.mjs` -> exit 0 |
| 2026-11-28 | M3 LLM gateway, validasi, S1 Wizard & S8 Settings | (commit berikutnya) | `pnpm build/typecheck/lint` -> exit 0; `pnpm test` -> 30 passed (exit 0); `verify-axe-ui.mjs` -> exit 0 (0 serious/critical) |

## Langkah berikutnya (M4 — Rapat)

1. Modul transkripsi (`packages/engine/src/transcribe/`): konversi audio/video ke WAV mono 16 kHz via `ffmpeg`, transkripsi lokal via `whisper.cpp` (dengan katalog model + verifikasi checksum SHA-256) dan transkripsi via provider OpenAI-compatible (`/audio/transcriptions`).
2. Workflow `workflows/na-meeting-v1.json` + integrasi di `JobCoordinator` (transkrip bercap waktu, analisis ekstraktif/kandidat tugas, atau notulen formal via LLM).
3. Tab Transkrip (cap waktu + pencarian) di `ResultScreen` dan bagian Transkripsi di `SettingsScreen`.
4. Unit test transkripsi (mock provider + parser segmen waktu + checksum verifier).
