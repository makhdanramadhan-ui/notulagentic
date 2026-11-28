# Progress — NotulAgentic

Sumber kebenaran: [docs/PRD.md](docs/PRD.md).

## Status saat ini

- Milestone aktif: **M0 — Repo + spike embedded n8n**
- Ringkasan: `pnpm` v12.23.0 dan GitHub CLI (`gh`) v2.106.0 sudah terpasang. File awal repo siap (`README.md`, `LICENSE`, `docs/PRD.md`, `PROGRESS.md`, `.gitignore`). Menunggu pemilik menjalankan `gh auth login` sebagai `makhdanramadhan-ui`.

## Selesai

- [x] Membaca seluruh `PRD.md` (§0–§21).
- [x] Memasang `pnpm` v12.23.0 (`npm install -g pnpm`, exit 0) dan GitHub CLI v2.106.0 (`winget install --id GitHub.cli`, exit 0).
- [x] Menyiapkan `LICENSE`, `.gitignore`, `README.md` (sesuai §21), `PROGRESS.md`, dan memindahkan `PRD.md` ke `docs/PRD.md`.

## Riwayat commit dan verifikasi

| Tanggal | Tugas | Commit | Perintah cek & hasil |
|---|---|---|---|
| 2026-11-28 | Pasang prasyarat & kerangka awal repo | (belum di-commit) | `pnpm -v` -> `12.23.0` (exit 0); `gh --version` -> `2.106.0` (exit 0); `gh auth status` -> belum login (exit 1); cek kata terlarang README §21.5 -> PASS (0 temuan, exit 0) |

## Langkah berikutnya

1. Pastikan `pnpm` dan `gh` terpasang; verifikasi `gh auth status` sebagai `makhdanramadhan-ui` (jika belum login, minta pemilik menjalankan `gh auth login`).
2. Buat repositori publik `makhdanramadhan-ui/notulagentic` dengan deskripsi, lisensi MIT, dan topics sesuai §21.1, lalu push commit pertama.
3. Mulai spike M0 embedded n8n:
   - Setup pnpm workspace (`apps/desktop`, `packages/engine`, `packages/shared`, `workflows/`).
   - Verifikasi semua butir `[VERIFIKASI]` di §9 (env var n8n, owner setup, `import:workflow` + `publish:workflow`) dan catat di `docs/DECISIONS.md`.
   - Bangun Electron + bundled Node 24 + n8n + Engine "hello" + 1 workflow webhook ber-secret + shutdown bersih.
