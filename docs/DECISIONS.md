# Architectural & Verification Decisions

Catatan hasil pembuktian butir `[VERIFIKASI]` dan keputusan teknis selama pengembangan NotulAgentic.

---

## M0 — Embedded n8n Spike (`n8n@2.49.8`, Windows 11 x64, Node.js 24.15.0)

### 1. `[VERIFIKASI §9.1]` Variabel lingkungan & kesiapan n8n

Dibuktikan pada `n8n@2.49.8` menggunakan Node.js 24.15.0 bawaan (`resources/bin/win32-x64/node.exe`):

- **Binding lokal:** `N8N_HOST=127.0.0.1`, `N8N_LISTEN_ADDRESS=127.0.0.1`, `N8N_PORT=<port acak>`, `N8N_PROTOCOL=http`. Terbukti n8n hanya mendengar di `127.0.0.1:<port>`.
- **Task Broker port:** n8n 2.49.8 menyalakan JS Task Runner broker di port default `5679`. Untuk mencegah bentrok port antar proses, wajib set `N8N_RUNNERS_BROKER_LISTEN_ADDRESS=127.0.0.1` dan `N8N_RUNNERS_BROKER_PORT=<port acak>`.
- **Data terpisah:** `N8N_USER_FOLDER=<userData>/n8n` membuat direktori `.n8n/` (SQLite + encryption key `config`) di dalam folder tersebut tanpa menyentuh `~/.n8n` milik sistem.
- **Privasi & pruning:** `N8N_DIAGNOSTICS_ENABLED=false`, `N8N_PERSONALIZATION_ENABLED=false`, `N8N_VERSION_NOTIFICATIONS_ENABLED=false`, `N8N_TEMPLATES_ENABLED=false`, `N8N_HIRING_BANNER_ENABLED=false`, `EXECUTIONS_DATA_SAVE_ON_SUCCESS=none`, `EXECUTIONS_DATA_SAVE_ON_ERROR=all`, `EXECUTIONS_DATA_PRUNE=true`, `EXECUTIONS_DATA_MAX_AGE=168`.
- **Akses `$env` di node:** `N8N_BLOCK_ENV_ACCESS_IN_NODE=false` wajib diset agar workflow dapat membaca `$env.NA_ENGINE_URL`, `$env.NA_WEBHOOK_SECRET`, dan `$env.NA_SESSION_TOKEN` tanpa menyimpan rahasia di database n8n.
- **Health check:**
  - `/healthz` merespons `200` terlalu awal (sebelum rute webhook aktif).
  - `/healthz/readiness` merespons `200` setelah server HTTP dan DB siap, namun pada `n8n@2.49.8` aktivasi workflow berjalan lewat `WorkflowPublicationOutboxConsumer` secara asinkron (`void ...init()`).
  - **Keputusan:** Setelah `/healthz/readiness` merespons `200`, `RuntimeSupervisor` menunggu `POST /webhook/na/hello` (tanpa secret) tidak lagi mengembalikan `404` (mengembalikan `401`). Terbukti menghilangkan race condition 100%.

### 2. `[VERIFIKASI §9.2]` Akun pemilik n8n (Owner Setup)

- Pada database baru, `GET /rest/settings` mengembalikan `data.userManagement.showSetupOnFirstLoad: true`.
- `POST /rest/owner/setup` dengan `{ email, firstName, lastName, password }` mengembalikan `HTTP 200` (`Owner was set up successfully`), dan `GET /rest/settings` setelahnya mengembalikan `showSetupOnFirstLoad: false`.
- **Keputusan:** `RuntimeSupervisor` membuat akun pemilik otomatis secara lokal pada start pertama dengan kredensial acak yang disimpan terenkripsi lewat Electron `safeStorage`, sehingga pengguna tidak pernah melihat wizard setup n8n.

### 3. `[VERIFIKASI §9.3]` Autentikasi webhook tanpa credential di DB n8n

- Workflow `workflows/na-hello-v1.json` memverifikasi header `x-na-secret` terhadap `$env.NA_WEBHOOK_SECRET` menggunakan node `If` + `Respond to Webhook` (`401` jika tidak cocok).
- Engine hanya menerima request dengan `X-NA-Token` yang cocok dengan token sesi acak per-start (perbandingan `timingSafeEqual`).
- **Hasil uji live:** panggilan tanpa `X-NA-Secret` -> `HTTP 401`; panggilan dari UI/Engine dengan `X-NA-Secret` -> n8n memanggil `POST /tools/hello` dengan `X-NA-Token` -> `HTTP 200` dalam `342 ms`.

### 4. `[VERIFIKASI §9.4]` Urutan CLI import & publish workflow

- `n8n import:workflow --input=<file>` mengimpor workflow dengan ID tetap (`na-hello-v1`) dalam keadaan tidak aktif (`Successfully imported 1 workflow.`).
- `n8n publish:workflow --id=na-hello-v1` memublikasikan versi terbaru (`Publishing workflow with ID: na-hello-v1 (current version)`). Pada database baru sebelum n8n pernah start, CLI otomatis menyinkronkan role scopes lalu menulis event publikasi ke outbox yang diterapkan saat `n8n start`.
- **Optimasi warm start:** Penanda versi workflow (`.na-workflows-version`) mencegah pemanggilan ulang CLI import/publish pada start berikutnya kecuali versi workflow bawaan berubah.

### 5. `[VERIFIKASI §9.1 / FR-INS-05]` Shutdown bersih di Windows

- Pada Windows, `child.kill()` pada proses Node tidak selalu menghentikan sub-proses anak secara serentak.
- **Keputusan:** `killProcessTree()` menjalankan `taskkill /pid <pid> /T /F` dengan `windowsHide: true` pada Windows, dan `SIGTERM` -> `SIGKILL` (3 detik) pada POSIX.
- **Hasil uji live:** setelah `supervisor.stop()`, kedua PID (`enginePid` dan `n8nPid`) mati bersih (`engineAliveAfterStop: false`, `n8nAliveAfterStop: false`).

### 6. `[VERIFIKASI §14]` Lisensi n8n

- Diperiksa langsung dari `resources/n8n/node_modules/n8n/LICENSE.md` pada `n8n@2.49.8`: **Sustainable Use License Version 1.0** (file `.ee.` berada di bawah n8n Enterprise License dan tidak dimodifikasi).
- Distribusi gratis untuk penggunaan non-komersial/internal diperbolehkan selama pemberitahuan lisensi disertakan (`THIRD_PARTY_NOTICES.md`).

### 7. Versi Electron di pengembangan lokal

- PRD §7.4 menyebut Electron v45 sebagai acuan saat dokumen ditulis. Untuk pengembangan lokal di mesin pemilik, `apps/desktop` memakai `electron@44.9.3` karena arsip Windows x64 (`151.2 MB`) sudah tersedia di cache lokal (`%LOCALAPPDATA%\electron\Cache`) dan koneksi ke GitHub Releases saat setup terbatas ~92 KB/s. Versi dapat dinaikkan ke 45.x saat build rilis CI di M6.

---

## M1 — Engine Dasar

### 8. SQLite bawaan Node 24 (`node:sqlite` `DatabaseSync`) menggantikan `better-sqlite3`

- PRD §7.4 mencantumkan `better-sqlite3`, namun `better-sqlite3@11.10.0` tidak menyediakan prebuilt binary untuk Node 24.15.0 di Windows x64 dan memerlukan Visual Studio C++ Build Tools untuk `node-gyp`.
- Karena Engine berjalan di atas Node.js 24 LTS bawaan yang sudah menyertakan modul `node:sqlite` (`DatabaseSync`) dengan API sinkron yang setara tanpa kompilasi native, `packages/engine/src/store/database.ts` memakai `node:sqlite`.
- Manfaat: 0 kompilasi native/ABI lintas OS (Windows/macOS/Linux), instalasi cepat, tetap SQLite3 penuh dengan WAL mode dan foreign keys.
