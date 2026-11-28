import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ExcelJS from "exceljs";
import JSZip from "jszip";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const fixturesDir = path.join(rootDir, "fixtures");
mkdirSync(fixturesDir, { recursive: true });

function buildMinimalPdf(pages) {
  const objects = [];
  const addObj = (body) => {
    objects.push(body);
    return objects.length;
  };

  const catalogId = addObj("");
  const pagesId = addObj("");
  const fontId = addObj("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  const pageIds = [];

  for (const text of pages) {
    const escaped = text.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
    const lines = escaped.split("\n");
    const streamLines = ["BT", "/F1 11 Tf", "50 750 Td", "14 TL"];
    lines.forEach((line, idx) => {
      if (idx === 0) streamLines.push(`(${line}) Tj`);
      else streamLines.push(`T* (${line}) Tj`);
    });
    streamLines.push("ET");
    const stream = streamLines.join("\n");
    const contentId = addObj(`<< /Length ${Buffer.byteLength(stream, "latin1")} >>\nstream\n${stream}\nendstream`);
    const pageId = addObj(
      `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 ${fontId} 0 R >> >> /Contents ${contentId} 0 R >>`
    );
    pageIds.push(pageId);
  }

  objects[catalogId - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
  objects[pagesId - 1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageIds.length} >>`;

  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  for (let i = 0; i < objects.length; i++) {
    offsets.push(Buffer.byteLength(pdf, "latin1"));
    pdf += `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
  }
  const xrefOffset = Buffer.byteLength(pdf, "latin1");
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(pdf, "latin1");
}

async function createDocx(filePath) {
  const zip = new JSZip();
  zip.file(
    "[Content_Types].xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
</Types>`
  );
  zip.file(
    "_rels/.rels",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`
  );
  zip.file(
    "word/_rels/document.xml.rels",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`
  );
  zip.file(
    "word/styles.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/></w:style>
  <w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/></w:style>
</w:styles>`
  );
  zip.file(
    "word/document.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Laporan Operasional Kuartal 1</w:t></w:r></w:p>
    <w:p><w:r><w:t>Tim operasional mencatat peningkatan efisiensi sebesar 18% dengan total penghematan Rp 120.000.000 pada 15 Maret 2026.</w:t></w:r></w:p>
    <w:p><w:pPr><w:pStyle w:val="Heading2"/></w:pPr><w:r><w:t>Tindak Lanjut</w:t></w:r></w:p>
    <w:p><w:r><w:t>Disepakati bahwa migrasi sistem arsip dimulai April. Tolong PIC: Rina kirim daftar dokumen paling lambat 25 Maret 2026 ke rina@kantor.co.id.</w:t></w:r></w:p>
  </w:body>
</w:document>`
  );
  writeFileSync(filePath, await zip.generateAsync({ type: "nodebuffer" }));
}

async function createPptx(filePath) {
  const zip = new JSZip();
  zip.file(
    "ppt/slides/slide1.xml",
    `<?xml version="1.0" encoding="UTF-8"?><p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><p:cSld><p:spTree><p:sp><p:txBody><a:p><a:r><a:t>Ringkasan Penjualan Q1 2026</a:t></a:r></a:p><a:p><a:r><a:t>Pendapatan naik 22,5% mencapai Rp 450 juta dibanding kuartal lalu.</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:sld>`
  );
  zip.file(
    "ppt/notesSlides/notesSlide1.xml",
    `<?xml version="1.0" encoding="UTF-8"?><p:notes xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><p:cSld><p:spTree><p:sp><p:txBody><a:p><a:r><a:t>Catatan pembicara: tekankan pertumbuhan cabang Surabaya dan jadwal audit 10 April 2026.</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:notes>`
  );
  zip.file(
    "ppt/slides/slide2.xml",
    `<?xml version="1.0" encoding="UTF-8"?><p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><p:cSld><p:spTree><p:sp><p:txBody><a:p><a:r><a:t>Rencana Aksi Q2</a:t></a:r></a:p><a:p><a:r><a:t>Tolong Mas Dimas siapkan proyeksi kas minggu depan.</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:sld>`
  );
  writeFileSync(filePath, await zip.generateAsync({ type: "nodebuffer" }));
}

async function createXlsx(filePath) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Penjualan");
  ws.addRow(["Tanggal", "Cabang", "Total", "Aktif"]);
  ws.addRow(["2026-01-10", "Jakarta", 100, "ya"]);
  ws.addRow(["2026-01-20", "Bandung", 120, "ya"]);
  ws.addRow(["2026-02-15", "Jakarta", 110, "ya"]);
  ws.addRow(["2026-02-22", "Surabaya", 130, "ya"]);
  ws.addRow(["2026-03-05", "Jakarta", 115, "ya"]);
  ws.addRow(["2026-03-12", "Jakarta", 115, "ya"]);
  ws.addRow(["2026-03-18", "Surabaya", 900, "tidak"]);
  await wb.xlsx.writeFile(filePath);
}

async function main() {
  writeFileSync(
    path.join(fixturesDir, "sample-report.md"),
    `# Laporan Evaluasi Layanan Q1 2026

Pada 12 Maret 2026, tim layanan pelanggan menyelesaikan audit triwulan dengan tingkat kepuasan 92,5%. Bpk. Andi dan Ibu Sari meninjau seluruh tiket prioritas, dll. Total biaya operasional turun menjadi Rp 85.000.000 berkat otomasi proses.

## Keputusan Utama

Diputuskan bahwa jadwal piket akhir pekan menggunakan sistem rotasi baru mulai 1 April 2026. Hubungi tim@kantor.co.id atau 0812-3456-7890 untuk penyesuaian jadwal.

## Daftar Tugas

Tolong PIC: Rina siapkan panduan pengguna terbaru paling lambat 20 Maret 2026.
Mohon Mas Dimas kirim rekap biaya ke keuangan besok.
`,
    "utf8"
  );

  writeFileSync(
    path.join(fixturesDir, "sample-report.txt"),
    `Ringkasan Rapat Anggaran 2026.
Bpk. Budi menyampaikan bahwa alokasi infrastruktur sebesar Rp 250 juta telah disetujui.
Target efisiensi energi ditetapkan sebesar 15% pada akhir tahun.
Tolong Ibu Rina verifikasi invoice vendor paling lambat 30 Maret 2026.
Kontak administrasi melalui admin@perusahaan.id atau 0813-9988-7766.
`,
    "utf8"
  );

  writeFileSync(
    path.join(fixturesDir, "sample-sales.csv"),
    `Tanggal;Produk;Nilai
2026-03-01;Paket A;1.000,50
2026-03-05;Paket B;1.200,50
2026-03-10;Paket A;1.100,00
2026-03-10;Paket A;1.100,00
2026-03-15;Paket C;9.500,00
`,
    "utf8"
  );

  await createXlsx(path.join(fixturesDir, "sample-sales.xlsx"));
  await createPptx(path.join(fixturesDir, "sample-slides.pptx"));
  await createDocx(path.join(fixturesDir, "sample-doc.docx"));

  writeFileSync(
    path.join(fixturesDir, "sample-report.pdf"),
    buildMinimalPdf([
      "Laporan Proyek NotulAgentic\nPada 10 Maret 2026 tim menyelesaikan tahap pertama dengan efisiensi 25% dan anggaran Rp 45.000.000.\nDiputuskan untuk melanjutkan pengujian ke seluruh divisi operasional.",
      "Tindak Lanjut dan Jadwal\nTolong PIC: Dimas kirim dokumen evaluasi paling lambat 22 Maret 2026 ke dimas@kantor.co.id.\nBpk. Andi akan meninjau keamanan jaringan bersama tim IT."
    ])
  );

  writeFileSync(path.join(fixturesDir, "sample-scan.pdf"), buildMinimalPdf(["Scan 1"]));

  const waAndroidId = `10/03/26, 09.00 - Pesan dan panggilan terenkripsi secara end-to-end.
10/03/26, 09.05 - Sari: Halo tim, tolong @rina kirim rekap_q1.xlsx paling lambat besok ya.
10/03/26, 09.06 - Rina: Siap Bu Sari, saya kirim hari ini.
Ini tautan draftnya https://docs.example.com/q1
10/03/26, 09.10 - Dimas: Sepakat kita pakai template baru mulai minggu depan.
10/03/26, 09.15 - Andi: Apakah server backup sudah dites?
10/03/26, 14.30 - Sari: Terima kasih semua.
`;
  writeFileSync(path.join(fixturesDir, "whatsapp-android-id.txt"), waAndroidId, "utf8");

  const waIosEn = `[03/15/2026, 9:00:00 AM] Messages and calls are end-to-end encrypted.
[03/15/2026, 9:05:12 AM] Alice: Please send budget_2026.pdf by tomorrow.
[03/15/2026, 9:08:45 AM] Bob: Got it, working on it now.
[03/15/2026, 1:15:00 PM] Alice: Decided to keep the current vendor for Q2.
[03/15/2026, 1:20:00 PM] Bob: Did anyone confirm the room booking?
`;
  writeFileSync(path.join(fixturesDir, "whatsapp-ios-en.txt"), waIosEn, "utf8");

  const waZip = new JSZip();
  waZip.file("_chat.txt", waAndroidId);
  waZip.file("IMG-20260310.jpg", Buffer.from([0xff, 0xd8, 0xff, 0xd9]));
  writeFileSync(
    path.join(fixturesDir, "whatsapp-export.zip"),
    await waZip.generateAsync({ type: "nodebuffer" })
  );

  console.log("Generated all M1 fixtures in", fixturesDir);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
