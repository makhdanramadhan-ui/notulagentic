# Progress — NotulAgentic

Sumber kebenaran: [docs/PRD.md](docs/PRD.md). Keputusan teknis & hasil `[VERIFIKASI]`: [docs/DECISIONS.md](docs/DECISIONS.md).

## Status saat ini

- Milestone selesai: **M0** (spike embedded n8n), **M1** (Engine dasar), dan **M2** (workflow tanpa LLM + UI inti + ekspor DOCX/MD + uji E2E & axe).
- Milestone berikutnya: **M3 — LLM** (klien OpenAI-compatible, preset provider, `safeStorage` API key, prompt `resources/prompts/`, validasi skema/rujukan/angka, map-reduce, error handling FR-JOB-07, Wizard S1 & Pengaturan Mode/Model S8).

## Selesai

- [x] **M0**: Prasyarat, repo publik `makhdanramadhan-ui/notulagentic`, monorepo pnpm, spike embedded `n8n@2.49.8` + Electron + Node 24 bawaan (`7f9fb5a`, `ad872ec`, `fd06672`).
- [x] **M1**: Skema zod penuh (`packages/shared`), SQLite `node:sqlite` + migrasi `001_init`, parser semua format + 11 fixture uji, analisis deterministik (TextRank, entitas, kandidat tugas/keputusan, statistik data + IQR + tren, statistik chat + pertanyaan belum terjawab), API Job & SSE (`15a3789`, `3be7ca7`).
- [x] **M2**:
  - 4 workflow n8n deterministik di `workflows/` (`na-document-v1.json`, `na-data-v1.json`, `na-chat-v1.json`, `na-error-v1.json`); `RuntimeSupervisor` mengimpor batch (`--separate`) dan memublikasikan semua workflow bawaan serta menyimpan SQLite persisten di `<userData>/data/notulagentic.db`.
  - Modul ekspor DOCX (`docx`) dan Markdown (`packages/engine/src/export/`) + endpoint `GET /jobs/:id/export`, `POST /files/detect`, `PATCH /jobs/:id/tasks/:taskId`.
  - Design system Glassmorphism + Neumorphism (§12.2–§12.6) di `apps/desktop/src/renderer/` dengan Tailwind CSS v4, font lokal `Plus Jakarta Sans` & `JetBrains Mono`, tema Terang/Gelap, `Kurangi transparansi`, `Kurangi animasi`, i18n `id`/`en`, dan teks trade-off persis §6.9.
  - Layar inti: S0 (`SplashScreen`), S2 (`HomeScreen` + dropzone + modal panduan WhatsApp & tabel trade-off), S3 (`ReadyScreen` + panel data §6.9.2), S4 (`ProcessingScreen` + SSE), S5 (`ResultScreen` + tab per jenis + `ChartCard` Recharts + `TaskTable` + `SourcePanel` kanan + ekspor DOCX/MD/Salin), S7 (`HistoryScreen`).
  - Verifikasi E2E nyata (`scripts/verify-m2-e2e.mjs`) dan audit aksesibilitas `axe-core` (`scripts/verify-axe-ui.mjs`): 0 pelanggaran serius/kritis di tema Terang, Gelap, dan Gelap + Kurangi Transparansi.

## Riwayat commit dan verifikasi

| Tanggal | Tugas | Commit | Perintah cek & hasil |
|---|---|---|---|
| 2026-11-28 | Kerangka awal repo & README | `7f9fb5a` | Cek kata terlarang README §21.5 -> PASS (exit 0) |
| 2026-11-28 | Spike M0 embedded n8n + Electron + DECISIONS | `ad872ec`, `fd06672` | `pnpm build/typecheck/lint/test` -> exit 0; `verify-m0-spike.mjs` -> exit 0; `verify-m0-electron.mjs` -> exit 0 |
| 2026-11-28 | M1 Engine dasar | `15a3789`, `3be7ca7` | `pnpm build/typecheck/lint` -> exit 0; `pnpm test` -> 24 passed (exit 0) |
| 2026-11-28 | M2 Workflow tanpa LLM + UI inti + ekspor + axe | (commit berikutnya) | `pnpm build/typecheck/lint` -> exit 0; `pnpm test` -> 26 passed (exit 0); `verify-axe-ui.mjs` -> exit 0 (0 serious/critical); `verify-m2-e2e.mjs` -> exit 0 |

## Langkah berikutnya (M3 — LLM)

1. Klien OpenAI-compatible (`packages/engine/src/llm/client.ts`), daftar preset §10.2 (`presets.ts`), dan injeksi API key in-memory dari Electron `safeStorage` via IPC/init (kunci tidak pernah masuk n8n atau SQLite).
2. Prompt di `resources/prompts/` (`doc.map`, `doc.reduce`, `chat.map`, `chat.reduce`, `data.narrate`, `meeting.map`, `meeting.reduce`) dengan front-matter dan keluaran JSON tervalidasi zod (1× retry perbaikan jika skema gagal).
3. Chunking (§8.1), validasi rujukan (`unverified`, §8.4), dan validasi angka (`number_mismatch`, §8.5) beserta unit test.
4. Endpoint Engine `/tools/chunks`, `/llm/chat`, `/llm/test`, `/llm/models`, pembaruan workflow n8n untuk cabang mode LLM, dan error handling FR-JOB-07 (modal 3 pilihan: Coba lagi / Ganti model / Lanjutkan tanpa LLM).
5. Layar S1 (Wizard 6 langkah) dan S8 (Pengaturan Mode & Model) + uji E2E dengan provider tiruan lokal.
