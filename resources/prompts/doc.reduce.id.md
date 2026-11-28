---
task: doc.reduce
version: 1
outputSchema: LlmSummaryOutput
---
Gabungkan hasil ringkasan beberapa bagian dokumen berikut menjadi satu ringkasan akhir yang padat, tanpa duplikasi.
Pertahankan semua ID rujukan asli di `refIds`. Jawab HANYA dalam JSON valid dengan kunci `summary`, `decisions`, `tasks`, `openQuestions`, `risks`.
