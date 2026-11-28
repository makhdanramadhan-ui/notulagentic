# Progress — NotulAgentic

Sumber kebenaran: [docs/PRD.md](docs/PRD.md). Keputusan teknis & hasil `[VERIFIKASI]`: [docs/DECISIONS.md](docs/DECISIONS.md).

## Status saat ini

- Milestone selesai: **M0 — Repo + spike embedded n8n** (terverifikasi penuh di Windows 11 x64) dan **M1 — Engine dasar** (semua parser, analisis deterministik, SQLite, API job + SSE, dan fixture uji hijau).
- Milestone berikutnya: **M2 — Workflow tanpa LLM + UI inti** (4 workflow n8n deterministik, design system Glassmorphism + Neumorphism §12, layar S0/S2–S5/S7, ekspor DOCX/MD, E2E Playwright + axe).

## Selesai

- [x] **M0**: Prasyarat, repo publik `makhdanramadhan-ui/notulagentic`, monorepo pnpm, spike embedded `n8n@2.49.8` + Electron + Node 24 bawaan (`7f9fb5a`, `ad872ec`, `fd06672`).
- [x] **M1**:
  - Skema zod penuh di `packages/shared` (`SourceRef`, `Point`, `Task`, `Entity`, `OutlineItem`, `DataProfile`, `ChatStats`, `Result`, `JobRecord`, `JobEvent`, `ProviderProfile`).
  - Penyimpanan SQLite (`node:sqlite` `DatabaseSync`) + migrasi bernomor (`001_init`) di `packages/engine/src/store/` untuk tabel `jobs`, `results`, `providers`, `settings`, `workflows`, `eval_runs`.
  - Parser lengkap di `packages/engine/src/parsers/`: magic-bytes + batas ukuran (`detect.ts`), PDF per halaman + deteksi PDF scan (`pdf.ts`), DOCX dengan heading (`docx.ts`), PPTX slide + catatan pembicara (`pptx.ts`), TXT/MD (`txt.ts`), CSV delimiter `,`/`;`/`\t` (`csv.ts`), XLSX multi-sheet (`xlsx.ts`), dan WhatsApp `.txt`/`.zip` Android & iOS ID/EN (`whatsapp.ts`).
  - Analisis deterministik di `packages/engine/src/analyze/`: TextRank + Sastrawi stemmer + stopword ID/EN + tie-break deterministik (`textrank.ts`), deteksi entitas (`entities.ts`), kandidat tugas & keputusan (`tasks.ts`), statistik data + IQR + tren harian/bulanan + `metricId` stabil (`dataStats.ts`), statistik chat + pertanyaan belum terjawab (`chatStats.ts`).
  - API Job & Tool Engine (`POST /jobs`, `GET /jobs`, `GET /jobs/:id`, `DELETE /jobs`, `POST /jobs/:id/cancel`, `GET /jobs/:id/events` SSE, `/tools/parse`, `/tools/analyze`, `/tools/finalize`, `/tools/fail` dengan 409 saat dibatalkan).
  - Fixture sintetis lengkap di `fixtures/` (generated oleh `packages/engine/scripts/generate-fixtures.mjs`) dan unit test Vitest untuk semua format & analisis.

## Riwayat commit dan verifikasi

| Tanggal | Tugas | Commit | Perintah cek & hasil |
|---|---|---|---|
| 2026-11-28 | Kerangka awal repo & README | `7f9fb5a` | Cek kata terlarang README §21.5 -> PASS (exit 0); `gh repo create` + topics -> exit 0 |
| 2026-11-28 | Spike M0 embedded n8n + Electron + DECISIONS | `ad872ec`, `fd06672` | `pnpm build` -> exit 0; `pnpm typecheck` -> exit 0; `pnpm lint` -> exit 0; `pnpm test` -> 7 passed (exit 0); `verify-m0-spike.mjs` -> exit 0; `verify-m0-electron.mjs` -> exit 0 (round-trip 78 ms, 0 yatim) |
| 2026-11-28 | M1 Engine dasar (parser, analisis, SQLite, API job + SSE) | (commit berikutnya) | `pnpm build` -> exit 0; `pnpm typecheck` -> exit 0; `pnpm lint` -> exit 0; `pnpm test` -> 24 passed (exit 0) |

## Risiko & catatan tersisa

- Uji M0 pada **macOS** berstatus `UNTESTED` di lokal (mesin Windows 11 x64); akan diuji di GitHub Actions CI.
- `apps/desktop` memakai `electron@44.9.3` (cache lokal) sementara.

## Langkah berikutnya (M2 — Workflow tanpa LLM + UI inti)

1. Buat 4 workflow n8n deterministik di `workflows/` (`na-document-v1.json`, `na-data-v1.json`, `na-chat-v1.json`, `na-error-v1.json`) dan perbarui `RuntimeSupervisor` untuk mengimpor & memublikasikan semua workflow bawaan.
2. Tambahkan ekspor DOCX (`docx`) dan Markdown di `packages/engine/src/export/` + endpoint `GET /jobs/:id/export?format=docx|md`.
3. Bangun design system Glassmorphism + Neumorphism (§12.2–§12.6) di `apps/desktop/src/renderer/` (Tailwind v4, tokens.css terang/gelap, reduced-transparency, reduced-motion, font Plus Jakarta Sans & JetBrains Mono, komponen inti, i18n `id`/`en`).
4. Bangun layar inti M2: S0 (Splash), S2 (Beranda + dropzone), S3 (Siap diproses + panel data §6.9.2), S4 (Sedang diproses + SSE), S5 (Hasil + tab + panel sumber kanan + ekspor), S7 (Riwayat).
5. Uji integrasi Engine + n8n nyata dan E2E + aksesibilitas axe.
