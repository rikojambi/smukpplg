# Backup & Restore SIMUK-PPLG

## Backup

### Manual via script (disarankan)

Double-click **`BACKUP_DATABASE.bat`** dari folder proyek. Script menjalankan `npm run backup` di folder `server`.

### Manual via terminal

```bash
cd server
npm run backup
```

### Dari aplikasi

- Login sebagai admin, buka menu **Backup** (`/admin/backups`), klik **Jalankan Backup**.
- API: `POST /api/backup/run` dengan cookie sesi admin.

Backup memakai SQLite backup API, aman dilakukan saat server berjalan dan WAL aktif. Setiap operasi tercatat di tabel `backup_logs`.

## Lokasi & Nama File

- Default: `server/backups/`.
- Format: `simuk-backup-YYYY-MM-DDTHH-MM-SS-sssZ.db`.
- Dapat diubah lewat `BACKUP_DIR` di `server/.env`.

## Restore

1. Buat **safety backup** terlebih dahulu dari database yang sedang digunakan.
2. Hentikan server: tekan `Ctrl+C` di jendela server atau jalankan **`STOP_SERVER.bat`**.
3. Tutup aplikasi/proses lain yang mungkin mengakses DB (termasuk tools SQLite).
4. Salin file backup yang dipilih ke `server/data/simuk.db`.
5. Hapus file `server/data/simuk.db-wal` dan `server/data/simuk.db-shm` bila ada.
6. Jalankan **`START_SERVER.bat`**. Migrasi idempotent akan memastikan skema terbaru (termasuk backfill QR).
7. Verifikasi: login admin, daftar siswa, penugasan, dan riwayat nilai.

## Jadwal & Rekomendasi

- Backup harian selama periode ujian; backup sebelum perubahan besar (rubrik, migrasi, restore).
- Simpan salinan di media terpisah (flashdisk/NAS/internal drive lain).
- Jangan mengedit file backup secara manual.
- Uji restore secara berkala di komputer cadangan.
- Catat waktu backup/restore dan petugas di log operasional sekolah.
