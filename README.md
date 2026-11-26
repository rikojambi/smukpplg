# SIMUK-PPLG

**Sistem Informasi Manajemen Uji Kompetensi Pengembangan Perangkat Lunak dan Gim**

Aplikasi penilaian kompetensi berbasis LAN untuk SMK PPLG: Asesmen Akhir Semester (AAS), Seminar Hasil PKL lima sesi termasuk ujian teknis langsung, Latihan UKK/simulator proyek, serta pemetaan kompetensi **Junior Web Programmer** dan **Junior Programmer**. Berjalan sepenuhnya lokal tanpa cloud.

## Fitur Utama

- Client-server LAN: React + TypeScript + Tailwind + PWA, Express + Socket.IO, SQLite WAL.
- Tiga peran: **Admin**, **Penguji**, **Siswa**; wizard setup admin pertama kali, tanpa password hardcoded.
- Rubrik analitik skala 1–4 dengan bobot persis 100%; nilai akhir dihitung dari detail indikator `(skor/4) × bobot`.
- Multi-penguji: nilai mentah, komentar, dan bobot per penguji disimpan; metode agregasi dipilih sebelum ujian.
- Alur status `DRAFT → SUBMITTED → REVIEWED → APPROVED → PUBLISHED`; nilai approved/published terkunci dan audit log mencatat setiap perubahan.
- Engine ujian: QR check-in, timer, lima tahapan ujian, bank soal, jawaban teknis, catatan penguji, mode layar penuh/IFP, autosave dengan konfirmasi server + draft lokal.
- Dashboard admin, analitik/heatmap kompetensi, rekomendasi remedial, peta kompetensi siswa.
- Laporan PDF/Excel/print, kartu peserta QR, pengelolaan master data, pengaturan sekolah/KKM, backup/restore.
- Keamanan: bcrypt, session cookie, RBAC, validasi backend, pencegahan duplikat, pembatasan akses penguji hanya pada penugasannya.

## Menjalankan Aplikasi (Windows)

1. Pastikan Node.js LTS 20+ terpasang.
2. Double-click **`START_SERVER.bat`**.
   - Script menginstall dependency bila belum ada, membangun client/server, membuat `.env`, mengganti `SESSION_SECRET` defaults, menjalankan migrasi + seed, lalu menyalakan server produksi.
3. Buka `http://localhost:3000` di komputer server.
4. Perangkat lain dalam LAN membuka `http://IP-LOKAL-SERVER:3000`.
5. Halaman pertama adalah **Setup Admin Awal**; buat akun admin lalu login.
6. Hentikan server dengan **`STOP_SERVER.bat`** atau `Ctrl+C` di jendela server.

## Development

```bash
cd server && npm install && npm run dev     # API + Socket.IO :3000
cd client && npm install && npm run dev     # Vite :5173, proxy ke :3000
```

Build produksi manual:

```bash
cd client && npm run build
cd ../server && npm run build
set NODE_ENV=production && npm start
```

Server memanggil `client/dist` secara statis, sehingga cukup satu port **`3000`**.

## Pengujian

```bash
cd server && npm test     # 18 pengujian end-to-end (isolated SQLite DB)
```

## Dokumentasi

- [INSTALLATION.md](docs/INSTALLATION.md)
- [ADMIN_GUIDE.md](docs/ADMIN_GUIDE.md)
- [EXAMINER_GUIDE.md](docs/EXAMINER_GUIDE.md)
- [STUDENT_GUIDE.md](docs/STUDENT_GUIDE.md)
- [DATABASE.md](docs/DATABASE.md)
- [NETWORK_SETUP.md](docs/NETWORK_SETUP.md)
- [BACKUP_RESTORE.md](docs/BACKUP_RESTORE.md)
- [ARCHITECTURE.md](docs/ARCHITECTURE.md)

## Struktur

```
server/                 # Express, REST API, Socket.IO, SQLite
  src/db/migrations/    # 001_init.sql, 002_assessment_extensions.sql, 003_backfill_qr.sql
  src/modules/          # auth, users, students, exams, assessments, reports, ...
  tests/                # Vitest end-to-end
client/                 # React SPA + PWA
  src/pages/admin|examiner|student
docs/                   # Dokumentasi operasional
uploads/                # Lampiran
START_SERVER.bat, STOP_SERVER.bat, BACKUP_DATABASE.bat
```

## Lisensi

Penggunaan internal untuk SMK competency assessment.
