# Panduan Admin SIMUK-PPLG

## Login & Setup Awal

1. Buka `http://localhost:3000` di komputer server atau `http://IP-SERVER:3000` dari LAN.
2. Jika belum ada admin, halaman **Setup Awal** muncul. Isi username, password (minimal 8 karakter), nama lengkap, dan email opsional.
3. Login sebagai admin. Beranda menampilkan ringkasan siswa, penguji, sesi, dan status penilaian.

## Urutan Penyiapan

### 1. Master Data & Akun
- **Siswa** (`/admin/students`): tambah manual atau impor Excel; buat/ubah akun siswa; lihat kartu QR; arsipkan siswa nonaktif.
- **Penguji** (`/admin/examiners`): daftar penguji internal/eksternal/industri/pembimbing PKL beserta akun login.
- **Pengguna** (`/admin/users`): aktif/nonaktifkan akun, ubah peran/profil, reset password, dan ganti password sendiri.
- **Master Data** (`/admin/master`): standar kompetensi Junior Web Programmer / Junior Programmer, bank soal wawancara, bank proyek UKK, dan pembimbing PKL.
- **Tahun Pelajaran & Semester**: tersedia melalui menu akademik.

### 2. Rubrik Penilaian
- Buka `/admin/rubrics`.
- Setiap rubrik memiliki kriteria dengan bobot; total bobot kriteria harus **100%**.
- Tiap kriteria memiliki indikator dengan bobot yang jumlahnya sama dengan bobot kriteria.
- Skor indikator memakai skala **1–4**: 1 Belum Kompeten, 2 Mulai Berkembang, 3 Kompeten, 4 Sangat Kompeten.
- Hubungkan kriteria ke standar kompetensi agar heatmap/rekomendasi remedial berfungsi.

### 3. Sesi Ujian
- Buka `/admin/sessions`, buat sesi AAS, Seminar PKL, atau Latihan UKK.
- Isi nama, tahun pelajaran, semester, jenis ujian, tanggal, jam mulai/selesai, durasi, KKM, instruksi, metode agregasi multi-penguji, dan mode presentasi/IFP.
- Metode agregasi: rata-rata, bobot penguji, atau per-kompetensi. Tentukan **sebelum** ujian berlangsung.
- Untuk PKL/UKK, tugaskan template proyek atau proyek siswa pada halaman detail sesi.

### 4. Penugasan & QR
- Detail sesi (`/admin/sessions/:id`): tambah penugasan siswa–penguji satu per satu atau **penugasan massal** (beberapa siswa × beberapa penguji).
- Sistem menolak duplikat penugasan (HTTP 409).
- Setiap penugasan otomatis mendapat token QR. Buka **QR** pada detail sesi atau menu **Siswa → QR** untuk kartu peserta; token lama otomatis di-backfill oleh migrasi `003_backfill_qr.sql`.
- Tugaskan soal wawancara pada penugasan melalui tombol **Atur Soal**. Penguji hanya melihat penugasan miliknya.

### 5. Monitoring Penilaian
- Status nilai: `DRAFT` → `SUBMITTED` → `REVIEWED` → `APPROVED` → `PUBLISHED`.
- Dashboard diperbarui real-time via Socket.IO saat penguji menyimpan/mensubmit nilai.
- Periksa nilai per indikator, catatan penguji, jawaban teknis, dan waktu tiap tahapan ujian di detail penilaian.
- Beri status **REVIEWED**, lalu **APPROVED**. Nilai APPROVED/PUBLISHED terkunci; semua perubahan tercatat di audit log.
- Jika diperlukan, gunakan **Buka Kunci** (unlock) dengan alasan; status kembali `DRAFT` dan tercatat di audit.
- **PUBLISHED** membuat hasil terlihat di modul siswa.

### 6. Analitik & Remedial
- `/admin/analytics`: ringkasan distribusi nilai, heatmap kompetensi per siswa/kelas, dan rekomendasi remedial otomatis.
- `/admin/remediation`: buat, pantau, dan selesaikan tugas remedial (`planned → in_progress → completed → reassessed`), lengkap dengan nilai sebelum/sesudah.

### 7. Laporan
- `/admin/reports`: ekspor rekap sesi ke Excel (termasuk detail indikator dan rekomendasi), PDF rekap sesi, PDF kompetensi siswa, data siswa Excel, analitik Excel, dan log audit Excel.
- Tombol **Cetak Halaman** memakai dialog print browser.
- Identitas sekolah dan tanda tangan diatur di `/admin/settings`.

### 8. Pengaturan & Backup
- `/admin/settings`: nama/alamat sekolah, kepala sekolah, nama penandatangan, KKM, label nilai, dan tahapan ujian.
- `/admin/backups`: jalankan backup SQLite online; unduh/arsipkan file backup.
- Jalankan **`BACKUP_DATABASE.bat`** harian selama masa ujian. Lihat [BACKUP_RESTORE.md](BACKUP_RESTORE.md).

## Tips Operasional

- Simpan backup sebelum mengubah rubrik yang sudah dipakai.
- Nonaktifkan akun, jangan hapus siswa/penguji yang memiliki riwayat nilai.
- Pastikan penguji dan siswa login dengan akun masing-masing agar audit log akurat.
- Cek indikator koneksi di header; jika offline, periksa kabel/Wi-Fi dan firewall server.
