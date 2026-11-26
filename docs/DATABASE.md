# Database SIMUK-PPLG

## Engine

- SQLite via `better-sqlite3`.
- Pragmas: `journal_mode=WAL`, `foreign_keys=ON`, `busy_timeout=5000`, `synchronous=NORMAL`.
- Lokasi default: `server/data/simuk.db` (dapat diubah lewat `DB_PATH`).
- Semua transaksi penting memakai `withTransaction()` sehingga penulisan nilai bersifat atomik.

## Migrasi

| File | Isi |
|---|---|
| `001_init.sql` | Skema awal: peran, pengguna, sesi login, siswa, penguji, akademik, ujian, rubrik, nilai, soal, kompetensi, remedial, lampiran, audit, pengaturan, backup. |
| `002_assessment_extensions.sql` | Pembimbing proyek, unlock nilai, QR token + batas waktu penugasan, instruksi/mode presentasi sesi, jalur soal, tahapan ujian, kunci jawaban. |
| `003_backfill_qr.sql` | Mengisi token QR untuk penugasan lama yang belum memilikinya. |

Runner: `server/src/db/migrate.ts`, mencatat migrasi di tabel `_migrations`. Idempotent dan dijalankan otomatis oleh `START_SERVER.bat` / `index.ts`.

```bash
cd server
npm run migrate
npm run seed       # aman diulang (INSERT OR IGNORE / cek eksistensi)
```

## Tabel Utama

- `roles`, `users`, `sessions`, `student_users` — autentikasi, session cookie, RBAC.
- `students`, `examiners`, `mentors` — master data orang.
- `academic_years`, `semesters` — master akademik.
- `examination_types`, `examination_sessions`, `projects`, `project_requirements`, `examination_assignments`, `assignment_questions` — struktur ujian dan penugasan.
- `assessment_rubrics`, `rubric_criteria`, `rubric_indicators` — rubrik bobot 100%.
- `assessment_records`, `assessment_scores`, `examiner_comments`, `student_answers`, `assessment_stage_timings` — nilai aktual, catatan, jawaban, waktu tahapan.
- `technical_questions`, `competency_standards`, `competency_indicators` — bank soal dan peta kompetensi.
- `remediation_records`, `attachments`, `audit_logs`, `system_settings`, `backup_logs` — pendukung.

## Aturan Integritas Nilai

- Skor per indikator disimpan di `assessment_scores` dengan nilai 1–4 atau `NULL`.
- Nilai tertimbang indikator = `(skor / 4) × bobot_indikator`.
- `assessment_records.total_score` dihitung dari rincian indikator, bukan input bebas; `predikat` dan `competency_status` mengikuti KKM dan aturan kompetensi kritis.
- Agregasi multi-penguji memakai metode yang ditetapkan sesi: rata-rata, bobot penguji, atau per-kompetensi (`server/src/utils/scoring.ts`).
- Status: `DRAFT`, `SUBMITTED`, `REVIEWED`, `APPROVED`, `PUBLISHED`. Transisi divalidasi backend.
- Nilai `APPROVED`/`PUBLISHED` terkunci; unlock admin mencatat `unlocked_at`, `unlocked_by`, `unlock_reason`.
- Setiap perubahan penting ditulis ke `audit_logs` beserta actor, IP, before/after JSON.

## Backup/Restore

- Backup memakai SQLite backup API (`db.backup()`), aman saat WAL aktif.
- Restore: safety backup → hentikan server → ganti file DB (hapus `-wal`/`-shm`) → jalankan ulang `START_SERVER.bat` → verifikasi login dan nilai.
- Detail: [BACKUP_RESTORE.md](BACKUP_RESTORE.md).
