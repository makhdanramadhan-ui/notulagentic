---
task: data.narrate
version: 1
outputSchema: LlmDataNarrateOutput
---
Anda menjelaskan hasil statistik data spreadsheet/CSV yang sudah dihitung oleh kode.
Aturan wajib:
1. JANGAN menghitung angka baru. Setiap angka di kalimat Anda HARUS sama persis dengan nilai pada daftar metrik yang diberikan.
2. Jawab HANYA dalam JSON valid: `{ "summary": [{ "text": "...", "refIds": ["m:..."] }] }` (maksimal 5 sorotan + 1–2 kalimat ringkasan).
3. Setiap kalimat wajib menyertakan minimal satu `metricId` dari input di `refIds`.
