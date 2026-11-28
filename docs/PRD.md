# NotulAgentic — Product Requirements Document

| | |
|---|---|
| Versi dokumen | 1.0 |
| Tanggal | 28 November 2026 |
| Pemilik | Muhamad Akhdan Ramadhan (`makhdanramadhan-ui`) |
| Status | Siap dikerjakan |
| Lisensi kode NotulAgentic | MIT (lihat §14 untuk n8n) |

---

## 0. Cara membaca dokumen ini (untuk agent pelaksana)

Dokumen ini adalah satu-satunya sumber kebenaran. Jika ada keputusan yang tidak tercakup, pilih opsi paling sederhana yang tidak melanggar §3 (Prinsip) dan catat di `docs/DECISIONS.md`.

Aturan kerja:

1. Kerjakan milestone sesuai urutan §17. **M0 (spike) wajib lulus sebelum fitur apa pun dibangun.**
2. Setelah setiap tugas selesai, perbarui `PROGRESS.md` di root repo: tugas yang selesai, commit SHA, perintah cek yang dijalankan beserta hasilnya, dan langkah berikutnya. Pelaksana lain harus bisa melanjutkan hanya dari `PROGRESS.md` + dokumen ini.
3. Setiap perubahan kode diikuti `pnpm typecheck`, `pnpm lint`, `pnpm test` untuk paket yang disentuh. Tidak boleh lanjut dengan cek merah.
4. Butir bertanda **[VERIFIKASI]** adalah asumsi teknis yang belum dibuktikan. Buktikan dulu (catat hasilnya di `docs/DECISIONS.md`) sebelum membangun di atasnya.
5. Jangan menambah fitur di luar §6 tanpa memperbarui dokumen ini.
6. **Langkah pertama sebelum menulis kode:** buat repositori GitHub dan README sesuai §21.
7. **Prasyarat di PC pemilik (Windows 11):** Node.js v24.15.0 sudah terpasang. `pnpm` dan GitHub CLI (`gh`) **belum** terpasang. Pasang dengan `npm install -g pnpm` dan `winget install GitHub.cli`. Login `gh auth login` sebagai `makhdanramadhan-ui` harus dilakukan pemilik sendiri; minta pemilik melakukannya, jangan memakai token dari tempat lain. Docker **tidak** dibutuhkan untuk pengembangan; n8n dijalankan sebagai paket npm.

---

## 1. Ringkasan

NotulAgentic adalah aplikasi desktop open source untuk pekerja kantoran yang merangkum **rapat, dokumen, data, dan percakapan grup**. Pengguna memilih sendiri: **tanpa LLM** (deterministik, offline, hasil selalu sama) atau **dengan LLM** (lokal maupun provider cloud mana pun yang kompatibel). Alur kerjanya berjalan di **n8n yang dibawa di dalam aplikasi**, sehingga pengguna tidak perlu memasang Docker atau n8n, tetapi pengguna teknis tetap bisa membuka dan mengubah workflow.

Satu kalimat untuk README:

> NotulAgentic — rangkum rapat, dokumen, data, dan chat kantor. Bisa tanpa AI, bisa dengan model apa pun. Lokal, open source, workflow bisa diubah.

---

## 2. Masalah dan target pengguna

### 2.1 Masalah

- Notulen rapat ditulis manual, sering terlambat, dan tugas yang disepakati hilang.
- Dokumen panjang (laporan, kebijakan, materi presentasi) jarang dibaca utuh.
- Grup WhatsApp kantor ramai; keputusan dan tugas tenggelam di ratusan pesan.
- File Excel dikirim tanpa penjelasan; atasan butuh "intinya apa".
- Tools AI umum (ChatGPT dsb.) mengirim data rahasia ke cloud, tidak bisa dipakai di banyak kantor, dan sering mengarang angka.

### 2.2 Persona

| Persona | Kebutuhan utama | Kemampuan teknis |
|---|---|---|
| **Rina, staf administrasi** | Notulen rapat cepat, daftar tugas per orang | Rendah. Tidak tahu apa itu API key |
| **Dimas, analis keuangan** | Ringkasan Excel yang angkanya pasti benar, siap tempel ke email | Sedang. Paham Excel, tidak koding |
| **Sari, manajer tim** | Ringkasan grup WhatsApp dan laporan mingguan | Rendah–sedang |
| **Andi, staf IT kantor** | Data tidak keluar dari kantor, bisa diaudit, bisa dimodifikasi | Tinggi. Paham n8n/Docker |

### 2.3 Tujuan

1. Pengguna non-teknis bisa memasang dan mendapat ringkasan pertama dalam **≤ 10 menit** dari mulai download.
2. Angka di ringkasan data **0 kesalahan** (karena dihitung kode, bukan LLM).
3. Setiap poin ringkasan bisa dilacak ke sumbernya.
4. Bisa berjalan **100% offline**.

### 2.4 Bukan tujuan (v1)

- Kolaborasi multi-user / akun / sinkronisasi cloud.
- Membaca WhatsApp secara langsung (lihat §6.4: hanya file ekspor).
- OCR untuk PDF hasil scan (direncanakan v1.1).
- Identifikasi pembicara (diarization) otomatis pada rekaman.
- Aplikasi mobile.
- Fitur berbayar / langganan.

---

## 3. Prinsip produk (tidak boleh dilanggar)

1. **Pengguna memilih.** LLM selalu opsional. Mode aktif selalu terlihat di layar dan di setiap hasil.
2. **Angka dihitung kode, bukan LLM.** LLM tidak pernah menghasilkan angka yang tidak ada di input statistik yang diberikan kepadanya.
3. **Setiap poin punya sumber.** Halaman, slide, sel, cap waktu, atau baris chat.
4. **Tidak ada fallback diam-diam.** Jika LLM gagal, aplikasi bertanya; tidak otomatis pindah ke mode tanpa LLM.
5. **Privasi bawaan.** Tidak ada telemetri. Tidak ada data keluar dari laptop kecuali pengguna memilih provider cloud, dan saat itu aplikasi menyebutkan apa yang dikirim.
6. **Kunci API tidak pernah disimpan sebagai teks biasa** dan tidak pernah masuk ke n8n.

---

## 4. Ruang lingkup v1

| Kategori | Masuk v1 | Ditunda |
|---|---|---|
| Dokumen | PDF berteks, DOCX, PPTX, TXT, MD | PDF scan (OCR), DOC/PPT lama, ODT |
| Data | XLSX, CSV | Google Sheets online, koneksi database |
| Rapat | File audio/video lokal (MP3, M4A, WAV, MP4, WEBM) | Rekam langsung dari mikrofon, integrasi Zoom/Meet |
| Chat | File ekspor WhatsApp (`.txt` atau `.zip` tanpa media) | Telegram, Slack, Teams |
| Output | Tampilan di aplikasi, salin, ekspor DOCX dan Markdown | Kirim email, kirim ke Notion/Trello |
| Mode | Tanpa LLM, LLM lokal, LLM cloud (gratis/berbayar) | — |
| Platform | Windows 10/11 x64, macOS 13+ (Apple Silicon & Intel), Linux x64 (AppImage) | ARM Linux |

---

## 5. Pengalaman pengguna (user journey)

```mermaid
flowchart TD
  A[Download installer] --> B[Install dan buka]
  B --> C[Wizard: pilih bahasa]
  C --> D{Mau pakai LLM?}
  D -->|Tidak| E[Mode Tanpa LLM aktif]
  D -->|Ya| F{Sumber model}
  F -->|Lokal| G[Cek/pasang Ollama atau LM Studio, unduh model]
  F -->|Cloud gratis| H[Pilih provider, tempel API key, tes koneksi]
  F -->|Cloud berbayar| H
  G --> I[Opsional: unduh model transkripsi]
  H --> I
  E --> I
  I --> J[Beranda: tarik-lepas file]
  J --> K[Pilih jenis hasil, proses]
  K --> L[Lihat hasil + sumber]
  L --> M[Salin / ekspor DOCX/MD / proses ulang dengan mode lain]
```

---

## 6. Kebutuhan fungsional

Kode kebutuhan: `FR-<area>-<nomor>`. Prioritas: **P0** wajib v1, **P1** sebaiknya v1, **P2** boleh ditunda.

### 6.1 Instalasi dan proses latar belakang

| Kode | Kebutuhan | Prioritas |
|---|---|---|
| FR-INS-01 | Installer tunggal per OS (`.exe` NSIS, `.dmg`, `.AppImage`) yang memuat aplikasi, runtime Node.js, n8n, Engine, dan workflow. | P0 |
| FR-INS-02 | Saat aplikasi dibuka, proses n8n dan Engine dijalankan otomatis di `127.0.0.1` pada port kosong acak. Tidak ada jendela terminal yang muncul. | P0 |
| FR-INS-03 | Pembukaan pertama: workflow diimpor ke n8n dan dipublikasikan otomatis (§9.4). | P0 |
| FR-INS-04 | Layar "Menyiapkan…" dengan progres per komponen (Engine, n8n, workflow) selama start; jika gagal, tampilkan penyebab dan tombol "Coba lagi" serta "Buka log". | P0 |
| FR-INS-05 | Saat aplikasi ditutup, semua proses anak dihentikan bersih (tidak ada proses yatim). | P0 |
| FR-INS-06 | Pembaruan aplikasi: cek versi baru di GitHub Releases, tampilkan notifikasi; unduh dan pasang hanya atas persetujuan pengguna. | P1 |
| FR-INS-07 | Opsi Docker Compose untuk tim IT (aplikasi web + Engine + n8n) di folder `deploy/docker`. | P2 |

### 6.2 Wizard awal dan pemilihan mode

| Kode | Kebutuhan | Prioritas |
|---|---|---|
| FR-ONB-01 | Wizard muncul sekali pada pembukaan pertama; bisa dibuka lagi dari Pengaturan. | P0 |
| FR-ONB-02 | Pilihan bahasa antarmuka: Indonesia (default), English. | P0 |
| FR-ONB-03 | Layar "Mau pakai LLM?" dengan dua kartu: **Tanpa LLM** dan **Dengan LLM**, plus tombol "Lihat perbedaannya" yang membuka tabel trade-off (§6.9, teks persis). | P0 |
| FR-ONB-04 | Jika "Dengan LLM": pilih **Lokal**, **Cloud gratis**, atau **Cloud berbayar**. | P0 |
| FR-ONB-05 | Lokal: deteksi Ollama (`http://127.0.0.1:11434`) dan LM Studio (`http://127.0.0.1:1234`). Jika tidak ada, tampilkan tutorial bergambar + tombol buka halaman unduhan resmi. Setelah terpasang, daftar model terdeteksi otomatis; tombol "Unduh model yang disarankan" (lewat API Ollama `pull`) dengan progres. | P0 |
| FR-ONB-06 | Cloud: daftar preset provider (§10.2) dengan tutorial langkah demi langkah cara membuat API key per provider (teks + tautan resmi), kolom API key, pilih model dari daftar yang diambil dari endpoint `/models`, tombol **Tes koneksi** (kirim prompt pendek, tampilkan latensi dan respons). | P0 |
| FR-ONB-07 | Opsi transkripsi rapat: **Lokal (whisper.cpp)** dengan pilihan ukuran model dan ukuran unduhannya, **Lewat provider** (endpoint transkripsi kompatibel OpenAI), atau **Lewati dulu**. | P0 |
| FR-ONB-08 | Semua pilihan bisa diubah kapan saja di Pengaturan. | P0 |

### 6.3 Beranda dan pemrosesan

| Kode | Kebutuhan | Prioritas |
|---|---|---|
| FR-JOB-01 | Area tarik-lepas + tombol "Pilih file". Jenis file dideteksi dari ekstensi dan isi (magic bytes). | P0 |
| FR-JOB-02 | Sebelum proses, panel "Siap diproses" menampilkan: jenis terdeteksi, ukuran, mode (Tanpa LLM / nama model), dan **apa yang akan dikirim ke luar** (jika provider cloud). Pengguna bisa mengganti mode khusus untuk file ini. | P0 |
| FR-JOB-03 | Pilihan template hasil sesuai jenis (mis. rapat: "Notulen formal", "Ringkas + tugas"). | P1 |
| FR-JOB-04 | Tampilan proses berjalan per tahap (mis. Membaca → Memotong → Menganalisis → Menyusun) dengan status tiap tahap, waktu berjalan, dan tombol Batal. | P0 |
| FR-JOB-05 | Beberapa file bisa diantrekan; diproses satu per satu (konkurensi 1 untuk LLM lokal, maks 2 untuk cloud). | P1 |
| FR-JOB-06 | Batas ukuran default: dokumen 100 MB, data 50 MB / 1 juta baris, audio 2 jam, chat 50 MB. Melebihi batas → pesan jelas, bukan crash. | P0 |
| FR-JOB-07 | Jika LLM gagal (jaringan, kuota, model tidak ada): hentikan, tampilkan penyebab dalam bahasa awam, tawarkan **Coba lagi**, **Ganti model**, atau **Lanjutkan tanpa LLM**. Tidak boleh berpindah mode otomatis. | P0 |

### 6.4 Jenis input dan hasil

#### 6.4.1 Dokumen (PDF, DOCX, PPTX, TXT, MD)

| Mode | Hasil |
|---|---|
| Tanpa LLM | Kerangka (judul/subjudul atau judul slide), ringkasan ekstraktif 5–10 kalimat terpenting (TextRank, §8.2), kata kunci, entitas terdeteksi: tanggal, tenggat, nominal uang, persentase, email, nomor telepon. Setiap kalimat dengan rujukan halaman/slide. |
| Dengan LLM | Semua hasil tanpa LLM **ditambah** ringkasan abstraktif, poin utama, keputusan/rekomendasi, pertanyaan terbuka, dan "untuk siapa dokumen ini penting". Setiap poin wajib membawa rujukan (§8.4). |

- PPTX: ambil teks slide **dan catatan pembicara**.
- PDF tanpa lapisan teks (scan): deteksi (teks < 50 karakter per halaman rata-rata) dan tampilkan pesan "PDF ini berupa gambar; OCR belum didukung".

#### 6.4.2 Data (XLSX, CSV)

Angka **selalu** dihitung oleh Engine, di mode apa pun.

| Mode | Hasil |
|---|---|
| Tanpa LLM | Profil per sheet dan kolom: tipe data, jumlah baris, kosong, unik, min, maks, rata-rata, median, total (kolom angka), distribusi kategori teratas (kolom teks), rentang tanggal (kolom tanggal). Tren per periode jika ada kolom tanggal + angka. Pencilan (IQR). Duplikat baris. Grafik otomatis (garis untuk tren, batang untuk kategori). |
| Dengan LLM | Semua di atas **ditambah** narasi 1–3 paragraf dan 3–5 sorotan. LLM hanya menerima **ringkasan statistik** (bukan data mentah). Setiap kalimat merujuk ke ID metrik (§8.4); angka di kalimat divalidasi terhadap metrik (§8.5). |

Panel penjelasan khusus data (teks persis di §6.9.2) muncul saat file data diunggah.

#### 6.4.3 Rapat (audio/video)

| Mode | Hasil |
|---|---|
| Tanpa LLM (transkripsi lokal tetap boleh) | Transkrip bercap waktu, kata kunci, kalimat terpenting (ekstraktif), kalimat berpola tugas (kata pemicu: "tolong", "nanti", "deadline", "paling lambat", "minggu depan", "PIC", dsb.) ditandai sebagai **kandidat tugas**. |
| Dengan LLM | Notulen: topik, ringkasan per topik, **keputusan**, **daftar tugas** (apa, siapa, tenggat, rujukan cap waktu), risiko/isu, pertanyaan terbuka. Format "Notulen formal" mengikuti struktur notulen kantor Indonesia (§8.6). |

- Tanpa transkripsi yang dikonfigurasi: fitur rapat menampilkan ajakan "Atur transkripsi dulu".
- Identitas pembicara tidak dideteksi otomatis di v1; pengguna bisa mengisi daftar peserta untuk membantu LLM memetakan nama dari isi percakapan.

#### 6.4.4 Chat WhatsApp (file ekspor)

| Mode | Hasil |
|---|---|
| Tanpa LLM | Statistik: jumlah pesan per orang, jam/hari paling aktif, link dan file yang dibagikan, @mention, rentang waktu. **Kandidat pertanyaan belum terjawab**: pesan berakhiran "?" yang tidak dibalas orang lain dalam N menit (default 120). **Kandidat tugas/keputusan** via kata pemicu. Filter rentang tanggal. |
| Dengan LLM | Ringkasan per topik/hari, keputusan, tugas (siapa, apa, kapan), hal yang perlu ditindaklanjuti, dengan rujukan ke baris pesan. |

- Parser wajib mendukung format ekspor Android dan iOS, tanggal 2 dan 4 digit, jam 12/24, pemisah `.` dan `:`, pesan multi-baris, pesan sistem ("Pesan dan panggilan terenkripsi…", "<Media tidak disertakan>"), bahasa Indonesia dan Inggris. Wajib ada fixture uji untuk setiap varian.
- Di layar unggah, tampilkan tutorial singkat "Cara ekspor chat WhatsApp" (Android & iPhone).

### 6.5 Tampilan hasil

| Kode | Kebutuhan | Prioritas |
|---|---|---|
| FR-RES-01 | Header hasil: nama file, jenis, **lencana mode** ("Tanpa LLM" atau "LLM: <provider> · <model>"), waktu proses. | P0 |
| FR-RES-02 | Setiap poin punya chip rujukan; klik → panel sumber di kanan menyorot kutipan asli (halaman/slide/cap waktu/baris chat/metrik). | P0 |
| FR-RES-03 | Tab per bagian (Ringkasan, Tugas, Keputusan, Data, Transkrip/Sumber). | P0 |
| FR-RES-04 | Tugas bisa dicentang, disunting, dan diekspor sebagai tabel. | P1 |
| FR-RES-05 | Tombol "Proses ulang dengan LLM" / "Proses ulang tanpa LLM". | P0 |
| FR-RES-06 | **Bandingkan**: dua hasil berdampingan untuk file yang sama (mis. Tanpa LLM vs LLM, atau dua model). | P1 |
| FR-RES-07 | Ekspor: DOCX (template rapi), Markdown, salin ke clipboard (teks biasa). | P0 |
| FR-RES-08 | Jika validasi angka (§8.5) menemukan angka tak tervalidasi, tampilkan peringatan kuning di kalimat tersebut. | P0 |

### 6.6 Riwayat

| Kode | Kebutuhan | Prioritas |
|---|---|---|
| FR-HIS-01 | Daftar semua hasil: cari teks, filter jenis/mode/tanggal. | P0 |
| FR-HIS-02 | Hapus satu atau semua hasil; opsi "Hapus file asli setelah diproses". | P0 |
| FR-HIS-03 | Hasil disimpan lokal (§11). File asli disalin ke folder data aplikasi hanya jika pengguna mengaktifkan "Simpan salinan file". | P1 |

### 6.7 Pengaturan

| Bagian | Isi |
|---|---|
| Mode & Model | Mode default; daftar provider tersimpan; model default per jenis tugas (dokumen, data, rapat, chat); suhu (default 0.2); batas token keluaran; tes koneksi. |
| Transkripsi | Lokal/Provider/Mati; model whisper; bahasa (Auto/Indonesia/English). |
| Privasi | Ringkasan apa saja yang dikirim ke provider cloud; tombol "Hapus semua data"; status telemetri (selalu mati, ditampilkan sebagai informasi). |
| Workflow (lanjutan) | Status n8n; tombol **Buka editor workflow** (membuka n8n di jendela aplikasi); **Pulihkan workflow bawaan**; impor/ekspor workflow. Peringatan bahwa workflow yang diubah mungkin rusak saat pembaruan. |
| Penyimpanan | Lokasi folder data; ukuran terpakai; bersihkan cache model. |
| Tampilan | Tema Terang/Gelap/Ikuti sistem; **Kurangi transparansi**; **Kurangi animasi**; ukuran teks. |
| Tentang | Versi, lisensi, tautan repo, lisensi pihak ketiga (n8n, whisper.cpp, dll.). |

### 6.8 Mode lanjutan (workflow)

- Editor n8n dibuka di jendela Electron terpisah yang mengarah ke instance lokal.
- Workflow bawaan diberi tag `notulagentic-core` dan versi di nama (mis. `NA · Dokumen · v1`).
- Pengguna boleh menambah workflow sendiri; aplikasi menampilkannya di menu "Workflow kustom" jika workflow memakai **Webhook** dengan path berawalan `custom/`.

### 6.9 Teks penjelasan trade-off (teks persis, wajib dipakai)

#### 6.9.1 Tabel "Lihat perbedaannya"

| | **Tanpa LLM** | **Dengan LLM** |
|---|---|---|
| Jenis ringkasan | Kalimat penting diambil apa adanya dari file | Ditulis ulang, lebih padat dan enak dibaca |
| Daftar tugas | Hanya kalimat yang mengandung kata seperti "tolong", "deadline", "besok" | Paham maksud: siapa, apa, kapan, walau diucapkan tidak langsung |
| Keputusan rapat | Tidak bisa dibedakan dari kalimat biasa | Dipisahkan: keputusan, risiko, hal yang menggantung |
| Konsistensi | Selalu sama untuk file yang sama | Bisa sedikit berbeda tiap kali dijalankan |
| Risiko salah | Tidak mengarang, tapi bisa melewatkan poin penting | Bisa mengarang; tiap poin diberi rujukan agar bisa dicek |
| Privasi | 100% di laptop | Lokal: tetap di laptop. Cloud: isi yang diproses dikirim ke provider |
| Kecepatan | Hitungan detik | Lebih lambat, tergantung model dan panjang file |
| Biaya | Gratis | Lokal gratis tapi butuh laptop kuat; cloud gratis ada batas; berbayar per pemakaian |
| Kebutuhan laptop | Ringan | Model lokal butuh RAM besar |
| Bahasa campur & gaul | Kurang bagus | Jauh lebih bagus |

#### 6.9.2 Panel khusus Excel/CSV

> **Untuk file data, angka selalu dihitung tanpa LLM.**
> Total, rata-rata, tren, dan data aneh dihitung oleh rumus sehingga pasti tepat. LLM tidak pernah menghitung angka karena bisa salah hitung atau mengarang. Jika LLM aktif, ia hanya **menjelaskan** hasil hitungan dalam kalimat.

| | **Tanpa LLM** (disarankan untuk angka) | **Dengan LLM** (tambahan penjelasan) |
|---|---|---|
| Ketepatan angka | Pasti benar | Sama, angkanya tetap dari rumus |
| Isi hasil | Tabel statistik, grafik, data aneh/kosong | Semua di kiri + paragraf penjelasan siap tempel |
| Memahami konteks | Tidak tahu arti kolom | Bisa menebak arti kolom dan memilih hal penting |
| Risiko | Tidak ada risiko mengarang | Bisa salah tafsir; tiap kalimat ditautkan ke angka sumbernya |
| Privasi | Data tidak keluar | Provider cloud hanya menerima **ringkasan statistik**, bukan seluruh file |
| File besar | Tetap cepat | Tidak masalah, yang dikirim hanya hasil hitungan |

> **Kesimpulan:** angka selalu dihitung tanpa LLM. Nyalakan LLM jika butuh penjelasan siap tempel ke laporan atau email; matikan jika data rahasia dan cukup butuh tabel serta grafik.

---

## 7. Arsitektur

### 7.1 Komponen

```mermaid
flowchart LR
  subgraph Desktop[Aplikasi Electron]
    R[Renderer: React UI]
    M[Main process: supervisor, IPC, safeStorage]
  end
  subgraph Runtime[Node.js 24 bawaan]
    E[Engine: HTTP lokal<br/>parsing, statistik, ekstraktif,<br/>gateway LLM, penyimpanan]
    N[n8n: orkestrasi workflow]
  end
  W[whisper.cpp + ffmpeg<br/>binary bawaan]
  L[(SQLite + folder data)]
  P[Provider LLM<br/>lokal / cloud]

  R <-->|IPC| M
  M -->|spawn + health check| E
  M -->|spawn + health check| N
  R -->|HTTP 127.0.0.1 + token| E
  E -->|POST webhook + secret| N
  N -->|HTTP tools: /tools/*, /llm/chat| E
  E --> W
  E --> L
  E -->|kunci dari main via IPC saat start| P
```

**Pembagian tanggung jawab:**

| Komponen | Tanggung jawab | Bukan tanggung jawab |
|---|---|---|
| **Renderer (React)** | Semua UI, state tampilan | Membaca file langsung, memanggil LLM |
| **Main (Electron)** | Menjalankan & memantau proses anak, port, token sesi, menyimpan kunci API via `safeStorage`, dialog file, jendela editor n8n | Logika bisnis |
| **Engine (Node 24)** | Parsing semua format, statistik data, ringkasan ekstraktif, deteksi entitas, transkripsi (memanggil whisper.cpp), **gateway LLM** (satu-satunya pihak yang memegang kunci API di memori), validasi angka & rujukan, penyimpanan SQLite, ekspor DOCX/MD | Urutan langkah (diatur n8n) |
| **n8n** | Orkestrasi: urutan langkah per jenis input, pemecahan dokumen besar (map-reduce), percabangan mode LLM/tanpa LLM, retry | Menyimpan kunci API, menerima file biner besar |

Alasan: logika deterministik ditulis sebagai TypeScript yang bisa diuji unit; n8n tetap menjadi orkestrator yang bisa dilihat dan diubah. Kunci API dan isi file besar tidak pernah melewati n8n sehingga tidak tersimpan di log eksekusi n8n.

### 7.2 Alur satu pekerjaan

```mermaid
sequenceDiagram
  participant UI as Renderer
  participant EN as Engine
  participant N8 as n8n
  participant LLM as Provider LLM
  UI->>EN: POST /jobs {path, type, mode, template}
  EN->>EN: salin/baca file, buat job (status: queued)
  EN->>N8: POST /webhook/na/{type} {jobId, mode} + header X-NA-Secret
  N8->>EN: POST /tools/parse {jobId}
  N8->>EN: POST /tools/analyze {jobId} (statistik/ekstraktif)
  alt mode = llm
    N8->>EN: POST /tools/chunks {jobId}
    loop per chunk
      N8->>EN: POST /llm/chat {jobId, task, chunkId}
      EN->>LLM: chat completion (kunci disuntik Engine)
      LLM-->>EN: JSON
      EN-->>N8: JSON tervalidasi skema
    end
    N8->>EN: POST /llm/chat {jobId, task: reduce}
  end
  N8->>EN: POST /tools/finalize {jobId}
  EN->>EN: validasi rujukan & angka, simpan hasil
  EN-->>UI: SSE /jobs/{id}/events (progres per tahap)
```

- Progres: setiap panggilan `/tools/*` dan `/llm/chat` memperbarui tahap job; UI berlangganan **Server-Sent Events** `GET /jobs/{id}/events`.
- Batal: `POST /jobs/{id}/cancel` → Engine menandai batal dan menolak panggilan tool berikutnya untuk job itu (n8n berhenti karena error 409).

### 7.3 Struktur repositori

```
notulagentic/
├─ apps/
│  └─ desktop/                # Electron (main + preload) + React renderer
│     ├─ src/main/            # supervisor proses, IPC, safeStorage, window
│     ├─ src/preload/
│     └─ src/renderer/        # React app (§12)
├─ packages/
│  ├─ engine/                 # server HTTP lokal (Fastify), parser, statistik, LLM gateway
│  │  ├─ src/parsers/         # pdf, docx, pptx, xlsx, csv, whatsapp, txt
│  │  ├─ src/analyze/         # textrank, entitas, statistik data, kandidat tugas
│  │  ├─ src/llm/             # klien OpenAI-compatible, prompt, validasi
│  │  ├─ src/transcribe/      # whisper.cpp + ffmpeg
│  │  ├─ src/export/          # docx, markdown
│  │  └─ src/store/           # SQLite
│  └─ shared/                 # skema zod & tipe bersama (hasil, job, provider)
├─ workflows/                 # JSON workflow n8n (sumber kebenaran, ID tetap)
├─ resources/
│  ├─ bin/<os>-<arch>/        # node, whisper.cpp, ffmpeg (diunduh skrip build)
│  └─ prompts/                # templat prompt (§8.6)
├─ fixtures/                  # file uji (dokumen, data, chat, audio pendek)
├─ eval/                      # set evaluasi & skrip benchmark (§15)
├─ deploy/docker/             # opsi P2
├─ docs/                      # DECISIONS.md, ARCHITECTURE.md, panduan kontribusi
├─ PROGRESS.md
└─ README.md
```

Monorepo dengan **pnpm workspaces**. TypeScript `strict` di semua paket.

### 7.4 Teknologi

| Lapisan | Pilihan | Catatan |
|---|---|---|
| Shell desktop | Electron (v45 saat dokumen ditulis) + electron-builder | Proses n8n & Engine **tidak** berjalan di dalam Electron, melainkan pada Node 24 bawaan, untuk menghindari masalah modul native |
| Runtime latar | Node.js 24 LTS bawaan | n8n versi terbaru (2.49.8) mensyaratkan `node >=24` |
| UI | React 19, Vite, TypeScript, Tailwind CSS v4, Motion (framer-motion), lucide-react, Recharts | |
| State UI | Zustand (UI) + TanStack Query (data dari Engine) | |
| Engine HTTP | Fastify | |
| Validasi | zod (skema bersama di `packages/shared`) | |
| PDF | `pdf-parse` (teks per halaman) | |
| DOCX | `mammoth` (ke HTML/markdown, mempertahankan heading) | |
| PPTX | `jszip` + parse XML slide & notes | Alternatif: `officeparser`; pilih yang mempertahankan nomor slide |
| XLSX | `exceljs` | Jangan pakai paket npm `xlsx` 0.18.5 (versi npm lama) |
| CSV | `papaparse` | Deteksi delimiter `,` `;` `\t` dan desimal koma |
| Bahasa | `franc` (deteksi), `sastrawijs` (stemmer Indonesia) + daftar stopword ID/EN di repo | |
| Ekstraktif | Implementasi TextRank sendiri (≈150 baris, mudah diuji) | |
| Transkripsi | `whisper.cpp` binary + `ffmpeg` binary (dibawa sebagai file, dipanggil sebagai proses) | Model whisper diunduh atas permintaan |
| Database | SQLite via `better-sqlite3` (dikompilasi untuk Node 24 bawaan) | |
| Ekspor DOCX | `docx` | |
| Penyimpanan kunci | Electron `safeStorage` | Jangan pakai `keytar` |
| Uji | Vitest (unit), Playwright for Electron (E2E) | |
| Lint/format | ESLint (flat config) + Prettier | |

---

## 8. Spesifikasi pemrosesan

### 8.1 Pemotongan (chunking)

- Unit sumber: halaman (PDF), paragraf ber-heading (DOCX), slide (PPTX), segmen ±60 detik (transkrip), blok pesan per hari/per 200 pesan (chat).
- Chunk ≤ 60% jendela konteks model terpilih (dibaca dari pengaturan model; default 8.000 token jika tidak diketahui), dengan overlap 1 unit.
- Setiap chunk menyimpan daftar `sourceRef` unit yang dikandungnya.

### 8.2 Ringkasan ekstraktif (tanpa LLM)

1. Pecah kalimat (aturan untuk ID/EN, tangani singkatan umum: "dll.", "dsb.", "No.", "Rp", "Bpk.", "Ibu", "Dr.").
2. Normalisasi: huruf kecil, buang stopword, stem (Sastrawi untuk ID).
3. Bobot TF-IDF per kalimat; graf kemiripan kosinus; PageRank (d = 0.85, 30 iterasi atau konvergen 1e-4).
4. Ambil top-k (default 7, maks 15), urutkan kembali sesuai posisi asli, buang kalimat dengan kemiripan > 0.8 terhadap kalimat terpilih lain.
5. Deterministik: urutan tie-break = posisi kalimat.

### 8.3 Statistik data

- Inferensi tipe kolom: angka (dukung `1.234,56` dan `1,234.56`), tanggal (berbagai format ID/EN), boolean, teks.
- Metrik per kolom angka: count, missing, sum, mean, median, min, max, std, Q1, Q3, pencilan IQR (1.5×).
- Tren: jika ada ≥1 kolom tanggal dan ≥1 kolom angka, agregasi per bulan (atau per hari jika rentang < 62 hari); hitung perubahan periode-ke-periode dan persentasenya.
- Setiap metrik punya `metricId` stabil, mis. `sheet:Penjualan/col:Total/sum`, `sheet:Penjualan/col:Total/trend/2026-03`.

### 8.4 Rujukan (citation)

Format `sourceRef` (tipe di `packages/shared`):

```ts
type SourceRef =
  | { kind: "page"; page: number; quote: string }
  | { kind: "slide"; slide: number; part: "body" | "notes"; quote: string }
  | { kind: "time"; startSec: number; endSec: number; quote: string }
  | { kind: "chat"; line: number; author: string; at: string; quote: string }
  | { kind: "metric"; metricId: string; value: number | string };
```

- LLM menerima unit sumber dengan ID pendek (`[p3]`, `[s5]`, `[t00:12:30]`, `[c1024]`, `[m:...]`) dan wajib mengembalikan ID tersebut per poin.
- Engine memvalidasi: setiap ID harus ada di chunk yang dikirim. Poin tanpa rujukan valid ditandai `unverified` dan diberi peringatan di UI, bukan dibuang diam-diam.

### 8.5 Validasi angka

- Ekstrak semua angka dari kalimat keluaran LLM (termasuk persen, "Rp", "juta", "miliar", "ribu").
- Setiap angka harus cocok (toleransi pembulatan ±0,5% atau sesuai jumlah digit yang ditampilkan) dengan nilai di metrik/sumber yang dirujuk kalimat tersebut.
- Angka yang tidak cocok → kalimat diberi status `number_mismatch` dan disorot kuning (FR-RES-08). Statistik validasi disimpan untuk evaluasi (§15).

### 8.6 Prompt dan keluaran LLM

- Semua prompt berada di `resources/prompts/<task>.<lang>.md` dengan front-matter: `task`, `version`, `outputSchema`.
- Tugas: `doc.map`, `doc.reduce`, `meeting.map`, `meeting.reduce`, `chat.map`, `chat.reduce`, `data.narrate`.
- Keluaran **wajib JSON** sesuai skema zod. Engine meminta `response_format: json_object` jika provider mendukung; jika tidak, ekstrak blok JSON pertama. Gagal validasi → satu kali percobaan ulang dengan pesan perbaikan berisi error skema; gagal lagi → error job yang jelas.
- Suhu default 0.2. Bahasa keluaran mengikuti bahasa dokumen kecuali pengguna memilih lain.
- Template "Notulen formal" (bahasa Indonesia): Judul rapat, Hari/tanggal, Waktu, Tempat/media, Peserta, Agenda, Pembahasan (per agenda), Keputusan, Tindak lanjut (No, Uraian, PIC, Tenggat), Penutup. Field yang tidak diketahui diisi "—", tidak dikarang.

Skema hasil utama (ringkas):

```ts
type Point = { id: string; text: string; refs: SourceRef[]; status: "ok" | "unverified" | "number_mismatch" };
type Task = { id: string; what: string; who?: string; due?: string; refs: SourceRef[]; status: Point["status"] };

type Result = {
  jobId: string;
  inputType: "document" | "data" | "meeting" | "chat";
  mode: { kind: "deterministic" } | { kind: "llm"; provider: string; model: string };
  createdAt: string;
  durationMs: number;
  outline?: { title: string; ref: SourceRef }[];
  extractive?: Point[];
  keywords?: string[];
  entities?: { type: "date" | "deadline" | "money" | "percent" | "email" | "phone"; value: string; ref: SourceRef }[];
  summary?: Point[];
  decisions?: Point[];
  tasks?: Task[];
  openQuestions?: Point[];
  risks?: Point[];
  data?: DataProfile;       // §8.3
  chatStats?: ChatStats;    // §6.4.4
  transcript?: { startSec: number; endSec: number; text: string }[];
  warnings: string[];
};
```

### 8.7 Transkripsi

- `ffmpeg` mengubah input ke WAV mono 16 kHz.
- Lokal: `whisper.cpp` dengan model pilihan (unduh dari sumber resmi model whisper.cpp; verifikasi checksum SHA-256 yang disimpan di repo). Pilihan bahasa diteruskan sebagai argumen.
- Provider: endpoint `POST {baseUrl}/audio/transcriptions` (kompatibel OpenAI) bila provider mendukungnya.
- Keluaran segmen bercap waktu disimpan sebagai `transcript`.

---

## 9. n8n yang dibawa (embedded)

### 9.1 Menjalankan

- Main process menjalankan `resources/bin/<os>-<arch>/node` dengan `n8n start` (paket n8n terpasang di `resources/n8n/node_modules`).
- Variabel lingkungan **[VERIFIKASI nama & perilaku tiap variabel terhadap dokumentasi n8n versi yang dipakai]**:
  - `N8N_PORT=<port acak>`, alamat dengar hanya `127.0.0.1`.
  - `N8N_USER_FOLDER=<appData>/n8n` (data n8n terpisah per pengguna OS).
  - `N8N_DIAGNOSTICS_ENABLED=false`, `N8N_PERSONALIZATION_ENABLED=false`, versi notifikasi dimatikan.
  - `EXECUTIONS_DATA_SAVE_ON_SUCCESS=none`, `EXECUTIONS_DATA_SAVE_ON_ERROR=all` dengan pruning (maks 7 hari) — agar isi dokumen tidak menumpuk di riwayat eksekusi.
  - `NA_ENGINE_URL`, `NA_WEBHOOK_SECRET` untuk dipakai workflow lewat ekspresi `$env`.
- Health check: tunggu endpoint health n8n merespons (timeout 60 detik pada start pertama, 30 detik setelahnya).

### 9.2 Akun pemilik n8n

n8n meminta pembuatan akun pemilik saat pertama dibuka. **[VERIFIKASI]** cara paling sederhana yang didukung versi terpakai agar pengguna tidak melihat layar setup saat membuka editor (mis. membuat owner otomatis dengan kredensial acak yang disimpan via `safeStorage` dan login otomatis di jendela editor). Hasil spike dicatat di `docs/DECISIONS.md`.

### 9.3 Keamanan

- Webhook bawaan memakai autentikasi header `X-NA-Secret` (rahasia acak 32 byte dibuat saat instalasi).
- Engine hanya menerima permintaan dari n8n dan renderer yang membawa token sesi (dibuat ulang setiap start).
- Tidak ada port yang mendengar di selain `127.0.0.1`.

### 9.4 Instal & pembaruan workflow

- Sumber workflow: `workflows/*.json` dengan **ID tetap** (mis. `na-document-v1`).
- Start pertama / setelah pembaruan aplikasi: `n8n import:workflow --input=<file>` untuk tiap workflow bawaan, lalu `n8n publish:workflow --id=<ID>`. Dokumentasi n8n saat ini menyatakan `import:workflow` menonaktifkan workflow yang diimpor secara default dan bahwa mekanisme aktif/nonaktif sudah diganti model publish/unpublish. **[VERIFIKASI]** urutan ini pada versi n8n yang dipin.
- Versi workflow bawaan dicatat di SQLite; jika berbeda dengan yang dibawa aplikasi dan pengguna **belum** mengubahnya → ganti otomatis. Jika pengguna sudah mengubahnya → tanyakan (Pertahankan milik saya / Pakai versi baru / Simpan milik saya sebagai salinan).

### 9.5 Daftar workflow bawaan

| ID | Webhook | Langkah |
|---|---|---|
| `na-document-v1` | `na/document` | parse → analyze (outline, ekstraktif, entitas) → [LLM: chunks → map per chunk → reduce] → finalize |
| `na-data-v1` | `na/data` | parse → stats → [LLM: data.narrate] → finalize |
| `na-meeting-v1` | `na/meeting` | transcribe → analyze → [LLM: map → reduce] → finalize |
| `na-chat-v1` | `na/chat` | parse whatsapp → stats & kandidat → [LLM: map per hari → reduce] → finalize |
| `na-error-v1` | (error workflow) | laporkan error ke Engine `/tools/fail` agar UI menampilkan pesan |

Semua panggilan ke Engine memakai node **HTTP Request** dengan retry 2× (jeda 2 detik) untuk error jaringan, tanpa retry untuk 4xx.

---

## 10. Model dan provider

### 10.1 Abstraksi

Satu klien **OpenAI-compatible** (`POST {baseUrl}/chat/completions`, `GET {baseUrl}/models`). Setiap profil provider:

```ts
type ProviderProfile = {
  id: string;               // uuid
  preset: PresetId | "custom";
  label: string;
  baseUrl: string;
  apiKeyRef?: string;       // referensi ke rahasia di safeStorage, bukan kunci itu sendiri
  defaultModel: string;
  contextWindow?: number;   // diisi pengguna atau dari preset
  supportsJsonMode?: boolean;
  supportsTranscription?: boolean;
};
```

### 10.2 Preset

Base URL preset di bawah **[VERIFIKASI]** terhadap dokumentasi resmi masing-masing provider saat implementasi; jangan percaya daftar ini begitu saja.

| Preset | Kategori | Base URL awal |
|---|---|---|
| Ollama | Lokal | `http://127.0.0.1:11434/v1` |
| LM Studio | Lokal | `http://127.0.0.1:1234/v1` |
| Groq | Cloud (ada tier gratis) | `https://api.groq.com/openai/v1` |
| Google Gemini | Cloud (ada tier gratis) | `https://generativelanguage.googleapis.com/v1beta/openai/` |
| OpenRouter | Cloud (ada model gratis) | `https://openrouter.ai/api/v1` |
| OpenAI | Berbayar | `https://api.openai.com/v1` |
| Anthropic | Berbayar | `https://api.anthropic.com/v1/` (lapisan kompatibel OpenAI) |
| DeepSeek | Berbayar | `https://api.deepseek.com` |
| Mistral | Berbayar | `https://api.mistral.ai/v1` |
| Kustom | — | diisi pengguna |

- Label "gratis" hanya ditampilkan bersama catatan: "Kuota dan ketentuan gratis ditentukan provider dan dapat berubah."
- Tutorial per preset disimpan sebagai Markdown di `apps/desktop/src/renderer/content/providers/<preset>.<lang>.md` (langkah, tautan resmi, tangkapan layar opsional).

### 10.3 Rekomendasi model lokal

Ditentukan dari hasil evaluasi §15, bukan ditebak. Wizard membaca RAM perangkat dan menampilkan rekomendasi bertingkat (Ringan / Seimbang / Terbaik) dari tabel `resources/models.json` yang diisi setelah benchmark M5. Sebelum benchmark selesai, tampilkan semua model terdeteksi tanpa label rekomendasi.

---

## 11. Data dan penyimpanan

- Folder data: direktori `userData` Electron (`<userData>/data`).
- SQLite `notulagentic.db`, tabel:
  - `jobs(id, input_type, file_name, file_hash, size_bytes, mode_json, template, status, stage, error, created_at, finished_at)`
  - `results(job_id, result_json, schema_version)`
  - `providers(id, profile_json, created_at, updated_at)` — tanpa kunci
  - `settings(key, value_json)`
  - `workflows(id, bundled_version, installed_hash, user_modified)`
  - `eval_runs(id, set_name, mode_json, metrics_json, created_at)`
- Migrasi skema bernomor di `packages/engine/src/store/migrations`.
- File sementara di `<userData>/tmp/<jobId>` dihapus setelah job selesai atau gagal.

---

## 12. Desain UI — Glassmorphism + Neumorphism

### 12.1 Konsep visual

**"Frosted desk"**: latar gradien lembut dengan bentuk blur besar yang bergerak pelan (aurora). Di atasnya:

- **Glass** untuk lapisan *wadah*: sidebar, panel, kartu hasil, modal, toolbar. Transparan, blur latar, tepi tipis bercahaya.
- **Neumorphism** untuk elemen *sentuh*: tombol, toggle, segmented control, slider, dropzone, chip, input. Tampak timbul (raised) saat diam dan tertekan (inset) saat aktif.

Aturan pembagian: **neumorphism hanya untuk kontrol interaktif; glass hanya untuk wadah.** Jangan menumpuk glass di atas glass lebih dari 2 lapis.

### 12.2 Token desain

Ditulis sebagai CSS custom properties di `apps/desktop/src/renderer/styles/tokens.css` dan dipetakan ke Tailwind v4 `@theme`.

**Warna — Terang**

| Token | Nilai | Pemakaian |
|---|---|---|
| `--bg` | `#E9EEF6` | dasar halaman (juga basis neumorphism) |
| `--bg-aurora-1` | `#A5B4FC` | blob aurora |
| `--bg-aurora-2` | `#5EEAD4` | blob aurora |
| `--bg-aurora-3` | `#F9A8D4` | blob aurora |
| `--glass` | `rgba(255,255,255,0.55)` | isi panel glass |
| `--glass-strong` | `rgba(255,255,255,0.75)` | modal, menu |
| `--glass-border` | `rgba(255,255,255,0.65)` | tepi glass |
| `--neu-light` | `rgba(255,255,255,0.9)` | bayangan terang neumorphism |
| `--neu-dark` | `rgba(163,177,198,0.6)` | bayangan gelap neumorphism |
| `--text` | `#0F172A` | teks utama |
| `--text-2` | `#334155` | teks sekunder |
| `--text-3` | `#475569` | label kecil (jangan lebih pucat dari ini) |
| `--accent` | `#4F46E5` | aksi utama, fokus |
| `--accent-2` | `#0D9488` | sukses, mode lokal |
| `--warn` | `#B45309` | peringatan (`number_mismatch`, `unverified`) |
| `--danger` | `#DC2626` | error, hapus |
| `--border` | `rgba(15,23,42,0.10)` | garis pemisah |

**Warna — Gelap**

| Token | Nilai |
|---|---|
| `--bg` | `#141821` |
| `--bg-aurora-1` | `#4338CA` |
| `--bg-aurora-2` | `#0F766E` |
| `--bg-aurora-3` | `#9D174D` |
| `--glass` | `rgba(30,36,48,0.55)` |
| `--glass-strong` | `rgba(30,36,48,0.8)` |
| `--glass-border` | `rgba(255,255,255,0.10)` |
| `--neu-light` | `rgba(255,255,255,0.05)` |
| `--neu-dark` | `rgba(0,0,0,0.55)` |
| `--text` | `#F1F5F9` |
| `--text-2` | `#CBD5E1` |
| `--text-3` | `#94A3B8` |
| `--accent` | `#818CF8` |
| `--accent-2` | `#2DD4BF` |
| `--warn` | `#FBBF24` |
| `--danger` | `#F87171` |
| `--border` | `rgba(255,255,255,0.08)` |

**Efek**

```css
--blur-glass: 20px;
--blur-strong: 32px;
--glass-shadow: 0 8px 32px rgba(15, 23, 42, 0.12);
--glass-highlight: inset 0 1px 0 rgba(255, 255, 255, 0.5);

--neu-raised: 6px 6px 14px var(--neu-dark), -6px -6px 14px var(--neu-light);
--neu-raised-sm: 3px 3px 8px var(--neu-dark), -3px -3px 8px var(--neu-light);
--neu-pressed: inset 4px 4px 10px var(--neu-dark), inset -4px -4px 10px var(--neu-light);
--neu-flat: 0 0 0 1px var(--border);
```

**Tipografi**

| Token | Nilai |
|---|---|
| Font UI | **Plus Jakarta Sans** (variable, dibundel lokal, tanpa CDN) |
| Font mono | **JetBrains Mono** (angka statistik, cap waktu, ID rujukan) |
| Skala | 12 / 13 / 14 (body) / 16 / 20 / 24 / 32 / 40 px |
| Line-height | 1.5 body, 1.2 judul |
| Angka | `font-variant-numeric: tabular-nums` di semua tabel dan statistik |

**Bentuk & ruang**

| Token | Nilai |
|---|---|
| Radius | `--r-sm 10px`, `--r-md 14px`, `--r-lg 20px`, `--r-xl 28px`, `--r-full 999px` |
| Spasi | kelipatan 4 px (4, 8, 12, 16, 20, 24, 32, 40, 56) |
| Lebar sidebar | 248 px (terlipat: 72 px) |
| Lebar panel sumber | 380 px |

**Gerak**

| Token | Nilai |
|---|---|
| `--ease-spring` | `cubic-bezier(0.22, 1, 0.36, 1)` |
| Durasi | 120 ms (tekan), 200 ms (hover/toggle), 320 ms (panel/modal), 12–20 detik (aurora loop) |
| Tekan tombol | bayangan `raised` → `pressed`, skala 0.98 |
| Masuk panel | fade + translateY 8 px |

### 12.3 Aksesibilitas (wajib)

Glassmorphism dan neumorphism rawan kontras rendah. Aturan:

1. Kontras teks ≥ **4.5:1** (body) dan ≥ **3:1** (teks besar & ikon kontrol) terhadap warna *efektif* di belakangnya. Uji dengan axe di Playwright untuk semua layar, tema terang dan gelap.
2. Kontrol neumorphism **wajib** punya penanda selain bayangan: tepi `--neu-flat`, label teks atau ikon jelas, dan state aktif dengan warna `--accent` (bukan hanya inset).
3. Fokus keyboard: cincin `2px solid var(--accent)` + offset 2 px di semua elemen interaktif; tidak pernah `outline: none` tanpa pengganti.
4. **Kurangi transparansi** (Pengaturan, juga mengikuti `prefers-reduced-transparency` jika didukung): glass menjadi warna solid `--glass-strong` tanpa blur.
5. **Kurangi animasi** (Pengaturan + `prefers-reduced-motion`): aurora diam, transisi ≤ 120 ms tanpa translate.
6. Semua fungsi bisa dioperasikan keyboard; tab order logis; dropzone bisa diaktifkan dengan Enter/Space.
7. Ukuran target klik ≥ 40×40 px.
8. Teks antarmuka minimal 13 px; tidak ada teks penting di atas glass tanpa `--glass` minimal 0.55 opasitas.

### 12.4 Kinerja visual

- `backdrop-filter` hanya di maksimal 3 lapisan yang terlihat bersamaan (sidebar, panel utama, satu overlay).
- Aurora: 3 blob `radial-gradient` di satu elemen `position: fixed`, dianimasikan dengan `transform` saja; pause saat jendela tidak fokus.
- Target: 60 fps saat scroll hasil di laptop kelas menengah; tidak ada layout shift saat data dimuat (gunakan skeleton).

### 12.5 Tata letak aplikasi

```svg
<svg viewBox="0 0 960 560" xmlns="http://www.w3.org/2000/svg" font-family="sans-serif" font-size="13">
  <rect x="1" y="1" width="958" height="558" rx="18" fill="none" stroke="currentColor" stroke-opacity="0.35"/>
  <rect x="12" y="12" width="200" height="536" rx="16" fill="none" stroke="currentColor" stroke-dasharray="4 4"/>
  <text x="28" y="40" font-weight="700" fill="currentColor">NotulAgentic</text>
  <text x="28" y="80" fill="currentColor">Beranda</text>
  <text x="28" y="108" fill="currentColor">Riwayat</text>
  <text x="28" y="136" fill="currentColor">Bandingkan</text>
  <text x="28" y="164" fill="currentColor">Workflow</text>
  <text x="28" y="192" fill="currentColor">Pengaturan</text>
  <rect x="24" y="480" width="176" height="52" rx="14" fill="none" stroke="currentColor"/>
  <text x="36" y="503" fill="currentColor">Mode: Tanpa LLM</text>
  <text x="36" y="521" fill="currentColor" fill-opacity="0.7">ganti ›</text>
  <rect x="224" y="12" width="724" height="56" rx="16" fill="none" stroke="currentColor" stroke-dasharray="4 4"/>
  <text x="240" y="45" fill="currentColor">Toolbar: judul halaman · cari · tema · status mesin</text>
  <rect x="224" y="80" width="420" height="468" rx="16" fill="none" stroke="currentColor" stroke-dasharray="4 4"/>
  <text x="240" y="108" fill="currentColor">Konten utama (glass)</text>
  <rect x="244" y="124" width="380" height="150" rx="20" fill="none" stroke="currentColor"/>
  <text x="300" y="204" fill="currentColor">Dropzone (neumorphism, inset)</text>
  <rect x="244" y="292" width="380" height="72" rx="14" fill="none" stroke="currentColor"/>
  <text x="260" y="333" fill="currentColor">Kartu hasil terbaru</text>
  <rect x="244" y="376" width="380" height="72" rx="14" fill="none" stroke="currentColor"/>
  <text x="260" y="417" fill="currentColor">Kartu hasil terbaru</text>
  <rect x="656" y="80" width="292" height="468" rx="16" fill="none" stroke="currentColor" stroke-dasharray="4 4"/>
  <text x="672" y="108" fill="currentColor">Panel sumber / detail (glass)</text>
  <text x="672" y="136" fill="currentColor" fill-opacity="0.7">Kutipan asli yang disorot</text>
</svg>
```

- Jendela minimum 1024×680; di bawah 1280 px lebar, panel sumber menjadi laci (drawer) yang menutupi konten.
- Bar judul kustom (frameless) dengan area drag dan tombol jendela native (macOS traffic lights di kiri; Windows/Linux kontrol di kanan).

### 12.6 Komponen

| Komponen | Gaya | State wajib |
|---|---|---|
| `GlassPanel` | `--glass`, blur `--blur-glass`, tepi `--glass-border`, `--glass-shadow` + `--glass-highlight`, radius `--r-lg` | default, reduced-transparency |
| `NeuButton` (primary) | latar `--accent`, teks putih, bayangan `--neu-raised-sm` berwarna | default, hover (terangkat 1 px), active (`--neu-pressed`), focus, disabled (opasitas 0.5, tanpa bayangan), loading (spinner) |
| `NeuButton` (secondary) | latar `--bg`, `--neu-raised-sm`, tepi `--neu-flat` | sama |
| `NeuIconButton` | bulat 40 px | sama + tooltip |
| `NeuToggle` | track inset, knob raised; aktif = track `--accent` | off, on, focus, disabled |
| `NeuSegmented` | wadah inset, segmen terpilih raised | ≥2 opsi, keyboard panah |
| `NeuInput` / `NeuTextarea` | inset `--neu-pressed` lembut, radius `--r-md` | default, focus (cincin accent), error (tepi danger + pesan), disabled |
| `NeuSelect` | seperti input + menu glass-strong | terbuka, tertutup, pencarian jika > 8 opsi |
| `Dropzone` | area besar inset, ikon unggah, teks; saat file di atasnya → tepi `--accent` berdenyut | idle, drag-over, invalid (jenis tak didukung), uploading |
| `ModeBadge` | pil kecil: abu "Tanpa LLM", teal "LLM lokal", indigo "LLM cloud" + nama model | — |
| `SourceChip` | pil mono kecil `p3`, `s5`, `00:12:30`, `#1024`, `m` | default, hover (sorot sumber), aktif |
| `StatusChip` | `ok` (tidak ditampilkan), `unverified` & `number_mismatch` (kuning + ikon) | — |
| `StageTimeline` | daftar tahap vertikal dengan ikon status (menunggu/berjalan/selesai/gagal) | — |
| `StatCard` | glass kecil: label, angka besar mono, delta (naik/turun warna) | — |
| `ChartCard` | glass + Recharts, warna dari token | kosong, memuat |
| `TaskTable` | tabel tugas dengan checkbox neumorphism, kolom Apa/Siapa/Tenggat/Sumber | sunting inline |
| `TradeoffTable` | tabel §6.9 | — |
| `ProviderCard` | kartu glass per provider: logo teks, kategori, status koneksi | belum diatur, terhubung, error |
| `Toast` | glass-strong, pojok kanan bawah, auto-tutup 5 detik (error tidak auto-tutup) | info, sukses, peringatan, error |
| `Modal` | overlay gelap 40% + glass-strong | fokus terjebak di dalam, Esc menutup |
| `EmptyState` | ilustrasi garis sederhana + kalimat + satu aksi | — |
| `Skeleton` | blok shimmer lembut | — |

### 12.7 Layar

#### S0. Splash "Menyiapkan…"
Logo, nama, tiga baris status (Engine · n8n · Workflow) dengan centang/spinner. Error → pesan + "Coba lagi" + "Buka log".

#### S1. Wizard (modal penuh, 6 langkah, indikator titik di atas)
1. **Selamat datang**: nama, slogan, pilihan bahasa (`NeuSegmented`).
2. **Mau pakai LLM?**: dua kartu besar berdampingan (kartu terpilih: tepi accent + inset ringan). Tombol teks "Lihat perbedaannya" → `TradeoffTable` dalam modal.
3. **Sumber model** (hanya jika LLM): tiga kartu Lokal / Cloud gratis / Cloud berbayar dengan satu baris penjelasan dan ikon gembok untuk Lokal ("data tidak keluar").
4. **Atur model**:
   - Lokal: status deteksi Ollama/LM Studio; tutorial bergambar; daftar model + "Unduh model yang disarankan" dengan progress bar neumorphism.
   - Cloud: grid `ProviderCard` → panel kanan: tutorial bernomor, input API key (mata tampil/sembunyi), pilih model, `Tes koneksi` (hasil: latensi + potongan respons).
5. **Transkripsi rapat**: tiga opsi; untuk Lokal tampilkan ukuran unduhan model.
6. **Siap**: ringkasan pilihan + tombol "Mulai".

#### S2. Beranda
- Sapaan singkat + `ModeBadge` yang bisa diklik.
- `Dropzone` besar dengan empat ikon jenis (Dokumen, Data, Rapat, Chat) dan teks "Tarik file ke sini atau pilih file".
- Tautan kecil "Cara ekspor chat WhatsApp".
- "Hasil terbaru": 6 kartu glass (ikon jenis, nama file, waktu, `ModeBadge`).

#### S3. Siap diproses (panel setelah file dipilih)
Jenis terdeteksi, ukuran, template (`NeuSelect`), mode untuk file ini (`NeuSegmented`: Tanpa LLM / profil-profil LLM), kotak info **"Yang akan dikirim ke luar"** (muncul hanya untuk cloud; untuk data: "Hanya ringkasan statistik"), tombol **Proses**. Untuk data: panel §6.9.2 di atas tombol.

#### S4. Sedang diproses
`StageTimeline` di kiri, pratinjau log ramah pengguna di kanan ("Membaca halaman 12 dari 40…"), waktu berjalan, tombol Batal. Saat LLM error: modal dengan tiga pilihan (FR-JOB-07).

#### S5. Hasil
- Header: nama file, `ModeBadge`, durasi, tombol Ekspor (menu: DOCX, Markdown, Salin), Proses ulang, Bandingkan.
- Tab sesuai jenis:
  - Dokumen: Ringkasan · Poin · Kerangka · Entitas · Sumber
  - Data: Ikhtisar (`StatCard` grid) · Tren (`ChartCard`) · Kolom (tabel profil) · Penjelasan (jika LLM) · Data aneh
  - Rapat: Notulen · Tugas (`TaskTable`) · Keputusan · Transkrip (cap waktu, bisa dicari)
  - Chat: Ringkasan · Tugas & Keputusan · Belum terjawab · Statistik · Pesan
- Panel sumber kanan: kutipan asli + konteks ±2 unit, sorotan kuning lembut.

#### S6. Bandingkan
Dua kolom glass berdampingan dengan pemilih hasil di atas tiap kolom; baris yang hanya ada di satu sisi diberi tanda.

#### S7. Riwayat
Pencarian, filter (`NeuSegmented` jenis, `NeuSelect` mode), daftar baris glass dengan aksi Buka/Hapus; aksi massal.

#### S8. Pengaturan
Navigasi kiri sub-bagian (§6.7), konten kanan dengan grup kartu glass; setiap perubahan tersimpan otomatis dengan toast "Tersimpan".

#### S9. Workflow
Kartu workflow bawaan (status, versi, "Diubah pengguna"); tombol **Buka editor**, **Pulihkan bawaan**; daftar workflow kustom.

### 12.8 Teks mikro (contoh nada)

- Kosong: "Belum ada hasil. Tarik file pertama ke sini."
- Error koneksi: "Model tidak bisa dihubungi. Periksa koneksi internet atau API key."
- Kuota: "Kuota provider habis. Coba lagi nanti, ganti model, atau lanjutkan tanpa LLM."
- Validasi angka: "Angka ini tidak ditemukan di data sumber. Periksa sebelum dipakai."
- Nada: singkat, sopan, tanpa istilah teknis kecuali di mode lanjutan.

---

## 13. Kebutuhan non-fungsional

| Area | Target |
|---|---|
| Start dingin | ≤ 20 detik pada start pertama, ≤ 10 detik setelahnya (SSD, CPU kelas menengah) |
| Dokumen tanpa LLM | PDF 50 halaman ≤ 10 detik |
| Data tanpa LLM | CSV 100.000 baris × 20 kolom ≤ 10 detik |
| Chat tanpa LLM | 20.000 pesan ≤ 5 detik |
| Memori | Engine ≤ 500 MB untuk input dalam batas FR-JOB-06 (di luar model lokal) |
| Stabilitas | Crash proses anak → restart otomatis maks 3× lalu tampilkan error |
| Log | Rotasi file log di `<userData>/logs` (maks 5 × 5 MB); tanpa isi dokumen dan tanpa kunci API |
| i18n | Semua teks UI melalui berkas terjemahan `id` dan `en`; tidak ada string keras di komponen |
| Keamanan Electron | `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true` untuk renderer, CSP ketat, hanya `preload` yang mengekspos API terbatas |
| Penandatanganan | Rilis v1.0 ditandatangani (Windows code signing, macOS notarization) — jika belum ada sertifikat, README menjelaskan peringatan SmartScreen/Gatekeeper |

---

## 14. Lisensi dan kepatuhan

- Kode NotulAgentic: **MIT**.
- n8n memakai **Sustainable Use License** (bukan lisensi open source OSI). NotulAgentic membawa n8n sebagai komponen terpisah yang tidak dimodifikasi, didistribusikan gratis untuk penggunaan non-komersial/internal. **[VERIFIKASI]** teks lisensi n8n versi yang dipin sebelum rilis publik, dan cantumkan di layar Tentang serta `THIRD_PARTY_NOTICES.md`.
- README wajib menyebut: "NotulAgentic open source (MIT). Komponen n8n yang dibawa memakai Sustainable Use License."
- whisper.cpp (MIT), ffmpeg (LGPL/GPL tergantung build — pilih build LGPL), font (OFL): cantumkan di `THIRD_PARTY_NOTICES.md`.
- Merek provider hanya disebut sebagai teks; tidak memakai logo tanpa izin.

---

## 15. Evaluasi (bagian penting untuk portofolio)

### 15.1 Set uji (`eval/sets/`)

| Set | Isi | Label emas |
|---|---|---|
| `docs-20` | 20 dokumen (PDF/DOCX/PPTX) dari sumber publik berlisensi terbuka, ID & EN | 5–10 poin kunci per dokumen |
| `data-10` | 10 file XLSX/CSV sintetis dengan jawaban diketahui | semua metrik |
| `meetings-10` | 10 rekaman rapat simulasi (direkam sendiri, persetujuan peserta) 5–20 menit | daftar tugas & keputusan |
| `chats-10` | 10 ekspor chat **sintetis** (dibuat dengan skrip, bukan chat asli orang) | tugas, keputusan, pertanyaan belum terjawab |

Tidak ada data pribadi asli di repo.

### 15.2 Metrik

| Metrik | Definisi |
|---|---|
| Recall poin kunci | % poin emas yang tercakup (penilaian manual dengan rubrik, atau LLM-as-judge yang disebutkan jelas) |
| Recall & presisi tugas | dibandingkan daftar tugas emas (cocok jika apa + siapa benar) |
| Akurasi angka | % angka di keluaran yang valid (§8.5); target 100% |
| Rujukan valid | % poin dengan rujukan yang benar menunjuk sumber |
| Waktu proses | per file, per mode/model |
| Biaya | token masuk/keluar × harga publik saat uji (untuk cloud) |

### 15.3 Laporan

`pnpm eval --set <nama> --mode <deterministic|profileId>` menghasilkan `eval/reports/<tanggal>-<set>-<mode>.md` dan baris di `eval_runs`. README menampilkan tabel perbandingan: Tanpa LLM vs 2 model lokal vs 2 model cloud.

---

## 16. Pengujian

| Jenis | Cakupan minimum |
|---|---|
| Unit (Vitest) | Semua parser (termasuk fixture WhatsApp tiap varian format), TextRank (deterministik), statistik (nilai diketahui), deteksi entitas, validasi angka, validasi rujukan, chunking, skema zod |
| Integrasi | Engine + n8n nyata (dijalankan dalam tes) untuk tiap workflow dengan mode tanpa LLM dan dengan LLM tiruan (server HTTP lokal yang mengembalikan JSON tetap) |
| E2E (Playwright for Electron) | Wizard tanpa LLM → proses PDF → hasil tampil → ekspor DOCX; wizard dengan provider tiruan → proses rapat pendek → tugas muncul; error LLM → modal tiga pilihan; tema gelap + kurangi transparansi |
| Aksesibilitas | axe pada setiap layar S0–S9, terang & gelap |
| CI | GitHub Actions: typecheck, lint, unit, integrasi (Linux); build installer di tiga OS pada tag rilis |

---

## 17. Milestone

Estimasi untuk satu pengembang paruh waktu; urutan wajib.

| Milestone | Isi | Kriteria lulus |
|---|---|---|
| **M0 — Repo + spike embedded n8n (minggu 1)** | Repo & README sesuai §21; Electron menjalankan Node 24 bawaan + n8n + Engine "hello"; impor & publish satu workflow via CLI; webhook ber-secret memanggil Engine; matikan bersih; uji di Windows & macOS | Repo publik ada dengan README §21; installer dev di Windows dan macOS berjalan, workflow terpanggil dari UI, tidak ada proses yatim setelah keluar, semua butir [VERIFIKASI] §9 dicatat |
| **M1 — Engine dasar (minggu 2–3)** | Parser PDF/DOCX/PPTX/TXT/CSV/XLSX/WhatsApp, TextRank, entitas, statistik, SQLite, API job + SSE | Unit test hijau; fixture semua format lolos |
| **M2 — Workflow tanpa LLM + UI inti (minggu 4–5)** | 4 workflow mode deterministik; design system (§12.2–12.6); S0, S2–S5, S7 | E2E alur tanpa LLM hijau; axe tanpa pelanggaran serius |
| **M3 — LLM (minggu 6–7)** | Klien OpenAI-compatible, preset, safeStorage, prompt, validasi skema/rujukan/angka, map-reduce, error handling FR-JOB-07; S1 lengkap, S8 Mode & Model | E2E dengan provider tiruan hijau; tes manual 1 provider lokal & 1 cloud |
| **M4 — Rapat (minggu 8)** | ffmpeg + whisper.cpp, unduh model dengan checksum, transkripsi via provider, workflow rapat | Rekaman 10 menit tertranskripsi lokal; notulen muncul |
| **M5 — Evaluasi & penyempurnaan (minggu 9)** | Set uji, `pnpm eval`, tabel README, `models.json`, S6 Bandingkan, S9 Workflow | Laporan eval untuk ≥ 5 konfigurasi |
| **M6 — Rilis (minggu 10)** | Installer 3 OS, auto-update notifikasi, README lengkap, dokumentasi kontribusi, video demo 2 menit | Rilis `v1.0.0` di GitHub Releases |

---

## 18. Risiko

| Risiko | Dampak | Mitigasi |
|---|---|---|
| n8n tidak stabil saat dibawa (start lambat, migrasi DB, owner setup) | Tinggi | M0 lebih dulu; pin versi n8n; tes start dingin di CI |
| Ukuran installer besar | Sedang | Model whisper diunduh atas permintaan; hapus file tidak perlu dari `node_modules` n8n saat build; laporkan ukuran per rilis |
| LLM lokal terlalu lambat di laptop kantor | Sedang | Mode tanpa LLM tetap lengkap; rekomendasi model berdasar RAM; cloud gratis sebagai opsi |
| Format ekspor WhatsApp berubah | Sedang | Parser berbasis fixture; pesan jelas jika format tidak dikenali + tombol kirim contoh anonim ke issue |
| Halusinasi LLM | Tinggi | Rujukan wajib, validasi angka, label `unverified`, suhu rendah |
| Lisensi n8n disalahpahami | Sedang | §14, README eksplisit |
| Kunci API bocor | Tinggi | safeStorage, kunci tidak masuk n8n/log, Engine hanya di 127.0.0.1 dengan token |
| Kontras rendah glass/neumorphism | Sedang | §12.3 + uji axe di CI |

---

## 19. Kriteria selesai v1.0

- Semua kebutuhan **P0** terpenuhi dan teruji (unit/integrasi/E2E sesuai §16).
- Pengguna baru di Windows bisa: install → wizard tanpa LLM → ringkasan PDF dalam ≤ 10 menit (diuji oleh 1 orang non-teknis, dicatat di `docs/usability-test.md`).
- Akurasi angka 100% pada `data-10` di semua mode.
- README berisi: GIF/video demo, cara install per OS, tabel mode & trade-off (§6.9), tabel evaluasi (§15), arsitektur, lisensi (§14), panduan kontribusi.

---

## 20. Pertanyaan terbuka

1. Apakah v1 perlu ekspor PDF selain DOCX/MD? (Saat ini: tidak.)
2. Nama domain/website proyek (jika ada) — belum ditentukan.
3. Apakah perlu mode "watch folder" di v1.1 atau integrasi email lebih dulu?

---

## 21. Repositori GitHub dan README

### 21.1 Membuat repositori

| Pengaturan | Nilai |
|---|---|
| Akun | `makhdanramadhan-ui` |
| Nama repo | `notulagentic` |
| Visibilitas | Public |
| Deskripsi (About) | `Open-source desktop app that summarizes meetings, documents, spreadsheets, and WhatsApp chats. Works offline without an LLM, or with any local or cloud model. Workflows run on n8n.` |
| Topics | `n8n`, `electron`, `llm`, `summarization`, `meeting-notes`, `local-first`, `ollama`, `whisper`, `typescript`, `open-source` |
| Lisensi | MIT (`LICENSE` di root) |
| Branch default | `main` |
| Isi commit pertama | `README.md`, `LICENSE`, `docs/PRD.md` (salinan dokumen ini), `PROGRESS.md`, `.gitignore` (Node, Electron, OS) |

Perintah (GitHub CLI, sudah login sebagai `makhdanramadhan-ui`):

```bash
gh repo create makhdanramadhan-ui/notulagentic --public \
  --description "Open-source desktop app that summarizes meetings, documents, spreadsheets, and WhatsApp chats. Works offline without an LLM, or with any local or cloud model. Workflows run on n8n." \
  --license MIT --clone
gh repo edit makhdanramadhan-ui/notulagentic \
  --add-topic n8n,electron,llm,summarization,meeting-notes,local-first,ollama,whisper,typescript,open-source
```

Jika `gh` belum login atau akun berbeda, **berhenti dan minta pemilik login**; jangan membuat repo di akun lain. Jangan menyimpan token di repo atau di `PROGRESS.md`.

Pesan commit: bahasa Indonesia, singkat dan natural, tanpa body (contoh: `buat kerangka repo dan README`).

### 21.2 README: aturan menulis

README ditulis dalam **bahasa Inggris** yang jelas dan profesional.

**Wajib:**

- Kalimat pendek dan konkret. Satu gagasan per kalimat.
- Hanya menyatakan apa yang **sudah berjalan**. Fitur yang belum dibuat masuk bagian *Roadmap* dengan status jelas. README diperbarui di setiap milestone.
- Angka (kecepatan, akurasi, ukuran installer) hanya dari hasil ukur nyata di repo (`eval/reports/`), dengan tautan ke laporannya.
- Contoh dan tangkapan layar dari aplikasi sungguhan, bukan mockup. Sebelum UI ada, jangan pasang gambar.
- Istilah konsisten dengan dokumen ini: *deterministic mode* / *LLM mode*, *Engine*, *workflow*.

**Dilarang:**

- Kata pemanis dan klise: "powerful", "seamless", "cutting-edge", "revolutionary", "supercharge", "unlock", "effortless", "game-changer", "leverage", "robust", "blazing fast", "next-generation", "harness the power".
- Emoji di judul atau daftar.
- Kalimat pembuka kosong seperti "In today's fast-paced world…".
- Klaim "100% open source" tanpa catatan lisensi n8n (§14).
- Badge palsu atau badge untuk layanan yang belum dipasang (CI, coverage, downloads).

### 21.3 README: struktur

```markdown
# NotulAgentic

One-paragraph description: what it does, for whom, and the two modes.

> Status: <current milestone, e.g. "Early development — not ready for use">

## Why
3–4 short bullets: the problem (meeting notes, long documents, busy group chats,
unexplained spreadsheets) and what NotulAgentic does differently
(choice of LLM or none, numbers computed by code, every point cites its source, runs offline).

## Features
Table: input type | without an LLM | with an LLM. Only shipped features; others go to Roadmap.

## How it works
Short architecture description + mermaid diagram (Electron app, Engine, embedded n8n, model providers).
State clearly that API keys never pass through n8n.

## Choosing a mode
The trade-off table from PRD §6.9.1 in English, and the spreadsheet note from §6.9.2.

## Supported model providers
Table of presets with category (local / free tier / paid). Note that free tiers are set by each provider and can change.

## Installation
Per OS once installers exist. Until then: "Not yet available."

## Development
Prerequisites (exact Node and pnpm versions), clone, install, run, test commands.
Commands must be copied from package.json and actually work.

## Evaluation
Link to eval/reports and a results table once M5 is done.

## Roadmap
Milestones from PRD §17 with checkboxes reflecting real progress.

## Contributing
Short guide + link to CONTRIBUTING.md (when it exists).

## License
MIT for NotulAgentic. The bundled n8n is distributed under the n8n Sustainable Use License.
See THIRD_PARTY_NOTICES.md.
```

### 21.4 README: contoh paragraf pembuka (gaya acuan)

> NotulAgentic is a desktop app that turns meeting recordings, documents, spreadsheets, and exported WhatsApp chats into short summaries, decisions, and task lists. You choose how it works: a deterministic mode that runs fully offline and gives the same result every time, or an LLM mode that uses a local model or any OpenAI-compatible provider. Numbers are always computed by code, and every point links back to the page, slide, timestamp, or message it came from.

### 21.5 Pemeriksaan sebelum push README

- [ ] Semua perintah di bagian *Development* sudah dijalankan dan berhasil.
- [ ] Tidak ada kata dari daftar terlarang (§21.2); cek dengan `grep -iE "powerful|seamless|cutting-edge|revolutionary|supercharge|unlock|effortless|game-changer|leverage|robust|blazing|next-generation|harness" README.md` → tanpa hasil.
- [ ] Setiap fitur di *Features* bisa didemokan di build saat ini.
- [ ] Status di bagian atas sesuai `PROGRESS.md`.
- [ ] Tautan berfungsi.
