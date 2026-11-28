# Progress — NotulAgentic

Sumber kebenaran: [docs/PRD.md](docs/PRD.md). Keputusan teknis & hasil `[VERIFIKASI]`: [docs/DECISIONS.md](docs/DECISIONS.md).

## Status saat ini

- Milestone selesai (inti aplikasi lengkap & bisa dijalankan via `pnpm dev:desktop`): **M0**, **M1**, **M2**, **M3**, **M4**, **M5** (baseline deterministik + Compare S6 + Workflow S9 + `models.json`), serta fondasi **M6** (CI multi-OS, `electron-builder.yml`, `CONTRIBUTING.md`).
- Sisa untuk rilis publik `v1.0.0`: build installer 3 OS + tag rilis, benchmark 2 model lokal + 2 model cloud di `eval/reports/`, uji biner fisik `whisper.cpp` + `ffmpeg`, uji kegunaan 1 orang non-teknis (`docs/usability-test.md`), dan video demo 2 menit.

## Selesai

- [x] **M0**: Prasyarat, repo publik `makhdanramadhan-ui/notulagentic`, spike embedded `n8n@2.49.8` + Electron + Node 24 bawaan (`7f9fb5a`, `ad872ec`, `fd06672`).
- [x] **M1**: Skema zod penuh (`packages/shared`), SQLite `node:sqlite`, parser semua format + 11 fixture uji, analisis deterministik, API Job & SSE (`15a3789`, `3be7ca7`).
- [x] **M2**: 4 workflow n8n deterministik, ekspor DOCX & Markdown, design system Glassmorphism + Neumorphism, layar inti `S0`/`S2`–`S5`/`S7`, E2E nyata + `axe-core` 0 pelanggaran serius/kritis (`10ec3a3`, `e4cf377`).
- [x] **M3**: Klien OpenAI-compatible, 10 preset provider, `safeStorage` API key, prompt `resources/prompts/`, chunking + validasi rujukan/angka, cabang LLM workflow, FR-JOB-07, Wizard S1 & Pengaturan S8 (`efa9d1d`, `8e1b6cb`).
- [x] **M4**: Katalog model `whisper.cpp` + verifikasi SHA-256, transkripsi lokal (`ffmpeg` + `whisper.cpp`) & provider (`/audio/transcriptions`), workflow `na-meeting-v1.json`, tampilan Notulen & Transkrip di `ResultScreen` (`b9f72b6`).
- [x] **M5 + M6 (fondasi)**:
  - Layar Bandingkan (`CompareScreen` S6) dengan sorotan perbedaan antar hasil.
  - Harness evaluasi `pnpm eval` (`eval/run-eval.mjs`) + laporan nyata `eval/reports/2026-11-28-fixtures-deterministic.md` (100% rujukan valid 23/23, 100% akurasi angka 2/2).
  - Rekomendasi model lokal berbasis RAM (`resources/models.json`).
  - Perbaikan bug `pdf-parse` Node 24 pada PDF kecil (`new Uint8Array(readFileSync(...))`) dan `.gitattributes` untuk menjaga file biner.
  - GitHub Actions CI multi-OS (`.github/workflows/ci.yml`), konfigurasi installer (`apps/desktop/electron-builder.yml`), dan `CONTRIBUTING.md`.

## Riwayat commit dan verifikasi

| Tanggal | Tugas | Commit | Perintah cek & hasil |
|---|---|---|---|
| 2026-11-28 | Kerangka awal repo & README | `7f9fb5a` | Cek kata terlarang README §21.5 -> PASS (exit 0) |
| 2026-11-28 | Spike M0 embedded n8n + Electron | `ad872ec`, `fd06672` | `verify-m0-spike.mjs` & `verify-m0-electron.mjs` -> exit 0 |
| 2026-11-28 | M1 Engine dasar | `15a3789`, `3be7ca7` | `pnpm build/typecheck/lint/test` -> 24 passed (exit 0) |
| 2026-11-28 | M2 Workflow tanpa LLM + UI inti | `10ec3a3`, `e4cf377` | `pnpm test` -> 26 passed; `verify-m2-e2e.mjs` & `verify-axe-ui.mjs` -> exit 0 |
| 2026-11-28 | M3 LLM gateway, validasi, S1 & S8 | `efa9d1d`, `8e1b6cb` | `pnpm test` -> 30 passed; `verify-axe-ui.mjs` -> exit 0 |
| 2026-11-28 | M4 Transkripsi rapat & workflow | `b9f72b6` | `pnpm build/typecheck/lint/test` -> 33 passed (exit 0) |
| 2026-11-28 | M5 Evaluasi, S6 Bandingkan, M6 CI & packaging | (commit berikutnya) | `pnpm build/typecheck/lint` -> exit 0; `pnpm test` -> 33 passed; `pnpm eval` -> exit 0 (100% rujukan, 100% angka); `verify-axe-ui.mjs` -> exit 0 |

## Sisa pekerjaan untuk rilis publik v1.0.0

1. Jalankan benchmark multi-model (2 model lokal Ollama + 2 model cloud) pada set evaluasi penuh (`docs-20`, `data-10`, `meetings-10`, `chats-10`) dan lengkapi tabel perbandingan di `README.md`.
2. Unduh/bundel biner `ffmpeg` (build LGPL) dan `whisper.cpp` di `resources/bin/<os>-<arch>/` lalu uji transkripsi rekaman 10 menit lokal.
3. Jalankan `electron-builder` pada Windows/macOS/Linux via GitHub Actions tag rilis `v1.0.0`, catat `docs/usability-test.md`, dan buat video demo 2 menit.
