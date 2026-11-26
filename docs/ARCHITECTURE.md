# SIMUK-PPLG - Arsitektur Sistem

## 1. Gambaran

SIMUK-PPLG adalah sistem asesmen kompetensi PPLG berbasis **client-server LAN**. Satu komputer sekolah menjalankan server Node.js + SQLite. Admin, penguji, dan siswa mengakses lewat browser pada perangkat di jaringan yang sama. Operasi utama tidak memerlukan internet/cloud.

## 2. Stack

| Layer | Teknologi |
|---|---|
| Frontend | React 18 + TypeScript + Vite + Tailwind CSS |
| Grafik | Recharts |
| State/Data | TanStack Query (cache & invalidasi), Zustand (auth) |
| Backend | Node.js + Express + TypeScript |
| Database | SQLite (`better-sqlite3`) + WAL + transaksi |
| Realtime | Socket.IO pada path `/socket.io` (origin & cookie sesi yang sama) |
| Auth | Session server-side, cookie httpOnly `simuk_session`, bcryptjs, RBAC |
| Validasi | Zod di seluruh endpoint mutasi |
| Export | ExcelJS, PDFKit |
| PWA | `vite-plugin-pwa` (manifest + service worker) |

## 3. Topologi Jaringan

```
[Admin PC / Server] Windows 10/11
  - Node.js Express :3000 (0.0.0.0)
  - REST API /api, Socket.IO /socket.io
  - SQLite file: server/data/simuk.db
  - Static client: client/dist
         |
    Wi-Fi/LAN Router/Switch
    /        |        \
 [HP Penguji] [Laptop] [Chromebook] -> http://IP-SERVER:3000
```

## 4. Struktur Direktori

```
server/
  src/
    index.ts              # bootstrap, migrasi, listen 0.0.0.0:3000
    app.ts                # Express app, mount router, static client
    config.ts             # env/config
    db/
      connection.ts       # better-sqlite3, WAL, pragmas, withTransaction
      migrate.ts          # migration runner (_migrations)
      migrations/         # 001_init, 002_assessment_extensions, 003_backfill_qr
      seed.ts             # rubrik, standar kompetensi, soal, proyek, settings
    middleware/           # auth, error
    modules/              # auth, users, students, examiners, academic, exams,
                          # rubrics, assessments, master, analytics, remediation,
                          # reports, backup, settings, student
    realtime/             # socket.ts, auth.ts
    utils/                # scoring, audit, http, password, id
    tests/                # Vitest end-to-end
client/
  src/
    App.tsx               # route map per role
    lib/api.ts            # fetch helper { ok, data }
    components/           # ConnectionStatus, QrImage, dll.
    layouts/              # Admin/Examiner/Student
    pages/                # auth/, admin/, examiner/, student/
    stores/               # auth (Zustand)
docs/
START_SERVER.bat, STOP_SERVER.bat, BACKUP_DATABASE.bat
```

## 5. Database & Integritas

- WAL mode, `foreign_keys=ON`, `busy_timeout=5000`, `synchronous=NORMAL`.
- Mutasi nilai dan penugasan massal memakai transaksi.
- `assessment_scores` menyimpan skor per indikator; nilai akhir dihitung dari rincian.
- Status: `DRAFT → SUBMITTED → REVIEWED → APPROVED → PUBLISHED`; transisi divalidasi backend.
- Nilai `APPROVED`/`PUBLISHED` terkunci; unlock admin mencatat alasan & actor.
- `audit_logs` mencatat actor, action, entity, entity_id, before/after JSON, IP, timestamp.
- Detail: [DATABASE.md](DATABASE.md).

## 6. Autentikasi & Otorisasi

- Wizard setup admin pertama kali; `GET /api/auth/setup-status`.
- Password di-hash bcrypt; session disimpan di tabel `sessions` dengan cookie httpOnly.
- RBAC: `admin`, `examiner`, `student`; `requireRole()` di router.
- Penguji hanya mengakses penugasan miliknya; checker check-in memverifikasi `examiner_id`.
- CORS mengizinkan origin LAN saat `CORS_ORIGINS` kosong; Helmet aktif.

## 7. Realtime & Autosave

- Socket.IO memakai room `user:{userId}`, `role:{role}`, `session:{sessionId}`.
- Event: `assessment:updated`, `assessment:submitted`, `assessment:status`, `assessment:unlocked`.
- Klien menampilkan indikator Online/Offline dan menginvalidasi query saat event diterima.
- AssessmentPage mengirim autosave setelah 2 detik tidak ada perubahan, menunggu konfirmasi server, menyimpan draft lokal di `localStorage`, dan mencoba ulang jika gagal.

## 8. Penilaian & Analitik

- Skala indikator 1–4; nilai tertimbang = `(skor / 4) × bobot_indikator`.
- Total bobot kriteria 100%; bobot indikator dalam kriteria sama dengan bobot kriteria.
- Nilai asli per penguji, komentar, jawaban teknis, dan waktu tahapan tetap tersimpan.
- Agregasi multi-penguji: rata-rata, bobot, atau per-kompetensi (dipilih per sesi).
- `competencyMatrix()` dan `recommendationFor()` menghasilkan heatmap serta remedial otomatis.

## 9. Export & Backup

- Excel: ExcelJS (rekap sesi, detail indikator, analitik, audit, data siswa).
- PDF: PDFKit (rekap sesi, laporan kompetensi siswa).
- Backup: SQLite backup API + log `backup_logs`; tersedia script, API admin, dan UI.
- Restore: safety backup, stop server, replace DB, hapus WAL/SHM, jalankan migrasi ulang.

## 10. Strategi Implementasi

Fase 1–7: Foundation → Master Data → Examination Engine → Assessment Engine → Competency Analytics → Reporting → Production. Setiap fase diverifikasi dengan build + `npm test` + smoke test endpoint sebelum dinyatakan selesai.
