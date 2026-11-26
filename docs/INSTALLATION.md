# Instalasi SIMUK-PPLG

## Prasyarat

- Windows 10/11 sebagai komputer server (OS lain yang mendukung Node.js juga dapat digunakan).
- Node.js LTS 20+ dan npm.
- Jaringan LAN/Wi-Fi lokal agar penguji dan siswa dapat mengakses dari perangkat lain.
- Tidak memerlukan internet setelah dependency terpasang.

## Instalasi Cepat (Windows)

1. Copy/ekstrak folder proyek ke komputer server, misalnya `C:\SIMUK-PPLG`.
2. Double-click **`START_SERVER.bat`**.
   - Menginstall dependency bila belum ada.
   - Membangun `client/dist` dan `server/dist`.
   - Membuat `server/.env` dari `.env.example` bila belum ada, lalu mengganti `SESSION_SECRET` bawaan dengan string acak.
   - Menjalankan migrasi `001_init.sql`, `002_assessment_extensions.sql`, `003_backfill_qr.sql`, lalu seed rubrik/standar kompetensi/soal/template proyek/pengaturan.
   - Menjalankan server produksi di `http://localhost:3000`.
3. Buka `http://localhost:3000`.
4. Jika belum ada admin, isi **Setup Admin Awal** (username, password minimal 8 karakter, nama lengkap). Simpan kredensial dengan aman.
5. Buat akun siswa/penguji, sesi ujian, dan penugasan dari dashboard admin.

> Jendela command prompt harus tetap terbuka selama server berjalan. Tekan `Ctrl+C` atau jalankan `STOP_SERVER.bat` untuk menghentikan.

## Instalasi Manual (Development)

```bash
# Terminal 1 - backend
cd server
copy .env.example .env
npm install
npm run migrate
npm run seed
npm run dev

# Terminal 2 - frontend
cd client
npm install
npm run dev
```

- Frontend dev: `http://localhost:5173` (proxy `/api`, `/uploads`, `/socket.io` ke backend).
- Backend/API: `http://localhost:3000`.

## Instalasi Produksi Manual

```bash
cd client && npm install && npm run build
cd ../server && npm install && npm run build
# edit server/.env: NODE_ENV=production, HOST=0.0.0.0, SESSION_SECRET=<acak panjang>
cd server && npm run migrate && npm run seed && npm start
```

Server melayani file statis dari `client/dist`; cukup satu port `3000`.

## Konfigurasi `server/.env`

| Variabel | Default | Catatan |
|---|---|---|
| `PORT` | `3000` | Port HTTP/API/Socket.IO. |
| `HOST` | `0.0.0.0` | Wajib untuk akses LAN. |
| `NODE_ENV` | `development` | Set `production` untuk operasional. |
| `DB_PATH` | `./data/simuk.db` | Database SQLite relatif terhadap folder `server/`. |
| `BACKUP_DIR` | `./backups` | Folder file backup. |
| `UPLOAD_DIR` | `../uploads` | Folder lampiran. |
| `SESSION_SECRET` | `change-this...` | **Wajib diganti**; `START_SERVER.bat` otomatis menggantinya saat first-run. |
| `SESSION_TTL_HOURS` | `12` | Masa berlaku sesi login. |
| `CORS_ORIGINS` | kosong | Kosong = izinkan origin LAN; isi daftar origin jika diperlukan. |
| `SETUP_TOKEN` | kosong | Opsional; token tambahan untuk wizard setup pertama. |

## Verifikasi Instalasi

- `GET http://localhost:3000/api/health` → `{ "ok": true, "data": { "status": "ok" } }`.
- Log server menampilkan `server listening on http://0.0.0.0:3000` dan path database.
- Dari perangkat lain, buka `http://IP-LOKAL-SERVER:3000` (lihat [NETWORK_SETUP.md](NETWORK_SETUP.md)).
- Jalankan `cd server && npm test` untuk memastikan 18 pengujian end-to-end lulus.
