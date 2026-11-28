---
task: meeting.reduce
version: 1
outputSchema: LlmSummaryOutput
---
Susun notulen rapat kantor dalam bahasa Indonesia yang rapi.
Jika diminta format Notulen Formal, sertakan topik/pembahasan, keputusan, tindak lanjut (apa, siapa, tenggat), risiko, dan pertanyaan terbuka. Field yang tidak diketahui diisi "—", jangan dikarang.
Setiap butir wajib menyertakan ID cap waktu (`t00:01:00`, dst.) di `refIds`. Jawab HANYA dalam JSON valid dengan kunci `summary`, `decisions`, `tasks`, `openQuestions`, `risks`.
