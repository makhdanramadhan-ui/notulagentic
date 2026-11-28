# Progress — NotulAgentic

Sumber kebenaran: [docs/PRD.md](docs/PRD.md). Keputusan teknis & hasil `[VERIFIKASI]`: [docs/DECISIONS.md](docs/DECISIONS.md).

## Status saat ini

- Milestone selesai: **M0 — Repo + spike embedded n8n** (terverifikasi penuh di Windows 11 x64; macOS belum diuji secara lokal karena mesin pengembangan Windows, akan diuji di CI).
- Milestone berikutnya: **M1 — Engine dasar** (parser PDF/DOCX/PPTX/TXT/MD/CSV/XLSX/WhatsApp, TextRank, entitas, statistik data, SQLite + migrasi, API job + SSE).

## Selesai

- [x] Prasyarat terpasang (`pnpm` v12.23.0, `gh` v2.106.0, login `makhdanramadhan-ui`).
- [x] Repo publik `makhdanramadhan-ui/notulagentic` dibuat dengan deskripsi, lisensi MIT, 10 topics, dan README sesuai §21 (`7f9fb5a`).
- [x] Monorepo pnpm (`packages/shared`, `packages/engine`, `apps/desktop`, `workflows/na-hello-v1.json`) + ESLint flat config + Prettier + TypeScript `strict`.
- [x] Skrip `scripts/setup-runtime.mjs` menyiapkan Node.js 24 bawaan (`resources/bin/<os>-<arch>/`) dan `n8n@2.49.8` (`resources/n8n/`).
- [x] Spike M0 lulus end-to-end baik headless (`scripts/verify-m0-spike.mjs`) maupun langsung di dalam Electron (`scripts/verify-m0-electron.mjs`):
  - Engine & n8n berjalan hanya di `127.0.0.1` pada port acak (+ port acak untuk `N8N_RUNNERS_BROKER_PORT`).
  - `n8n import:workflow` + `n8n publish:workflow --id=na-hello-v1` berhasil.
  - Webhook tanpa `X-NA-Secret` ditolak `HTTP 401`; panggilan Renderer → IPC → Main → Engine → n8n webhook (`X-NA-Secret`) → Engine `/tools/hello` (`X-NA-Token`) → Renderer berhasil (`78 ms` round-trip di Electron).
  - Setup akun pemilik n8n otomatis via `/rest/owner/setup` dengan kredensial terenkripsi Electron `safeStorage`.
  - Shutdown bersih (`taskkill /T /F` di Windows): `engineAliveAfterExit: false`, `n8nAliveAfterExit: false` (0 proses yatim).
- [x] Semua butir `[VERIFIKASI]` §9 dan §14 dicatat di [docs/DECISIONS.md](docs/DECISIONS.md) dan [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## Riwayat commit dan verifikasi

| Tanggal | Tugas | Commit | Perintah cek & hasil |
|---|---|---|---|
| 2026-11-28 | Kerangka awal repo & README | `7f9fb5a` | Cek kata terlarang README §21.5 -> PASS (exit 0); `gh repo create` + topics -> exit 0 |
| 2026-11-28 | Spike M0 embedded n8n + Electron + DECISIONS | (commit berikutnya) | `pnpm build` -> exit 0; `pnpm typecheck` -> exit 0; `pnpm lint` -> exit 0; `pnpm test` -> 7 passed (exit 0); `node scripts/verify-m0-spike.mjs` -> exit 0 (`coldStartMs: 24471`, unauth `401`, round-trip `342 ms`, 0 yatim); `node scripts/verify-m0-electron.mjs` -> exit 0 (round-trip `78 ms`, 0 yatim) |

## Risiko & catatan tersisa

- Uji M0 pada **macOS** berstatus `UNTESTED` karena mesin pengembangan Windows 11 x64; akan diverifikasi lewat runner macOS di GitHub Actions CI.
- `apps/desktop` memakai `electron@44.9.3` (cache lokal) sementara; dapat dinaikkan ke 45.x saat build rilis CI.

## Langkah berikutnya (M1 — Engine dasar)

1. Perluas `packages/shared` dengan skema zod penuh dari PRD §8.4–§8.6 (`SourceRef`, `Point`, `Task`, `DataProfile`, `ChatStats`, `Result`, `Job`, `JobEvent`).
2. Tambahkan penyimpanan SQLite (`better-sqlite3`) + migrasi bernomor di `packages/engine/src/store/` untuk tabel `jobs`, `results`, `providers`, `settings`, `workflows`, `eval_runs` (§11).
3. Implementasikan parser di `packages/engine/src/parsers/`: PDF (`pdf-parse`), DOCX (`mammoth`), PPTX (`jszip` + XML slide & speaker notes), TXT/MD, XLSX (`exceljs`), CSV (`papaparse`), dan WhatsApp (Android/iOS, 2/4 digit tahun, 12/24 jam, `.`/`:`, multi-baris, pesan sistem ID/EN) beserta fixture uji di `fixtures/`.
4. Implementasikan modul analisis deterministik di `packages/engine/src/analyze/`: TextRank (§8.2), deteksi entitas (§6.4.1), statistik data + tren + IQR (§8.3), kandidat tugas/keputusan & pertanyaan belum terjawab (§6.4.3–§6.4.4).
5. Implementasikan API job Engine (`POST /jobs`, `GET /jobs`, `GET /jobs/:id`, `GET /jobs/:id/events` SSE, `POST /jobs/:id/cancel`, `/tools/parse`, `/tools/analyze`, `/tools/finalize`) dan uji unit lengkap via Vitest.
