---
task: chat.map
version: 1
outputSchema: LlmSummaryOutput
---
Anda merangkum percakapan grup WhatsApp kantor.
Aturan wajib:
1. Pisahkan topik utama (`summary`), keputusan (`decisions`), daftar tugas (`tasks` dengan `what`, `who`, `due`), dan hal yang perlu ditindaklanjuti (`openQuestions`).
2. Setiap butir WAJIB merujuk ke ID baris pesan (`c1`, `c2`, dst.) yang ada di input pada `refIds`.
3. Jawab HANYA dalam JSON valid dengan kunci `summary`, `decisions`, `tasks`, `openQuestions`, `risks`.
