# Panduan Penguji SIMUK-PPLG

## Login & Penugasan

1. Buka `http://IP-SERVER:3000` dari browser HP/laptop (atau `http://localhost:3000` di komputer server).
2. Login dengan username/password yang diberikan admin.
3. Beranda **Penugasan Saya** hanya menampilkan siswa yang ditugaskan kepada Anda. Jika kosong, hubungi admin.

## Sebelum Menilai

1. Buka penugasan, lalu **Buka Penilaian**.
2. Jika admin mengaktifkan QR/card peserta, minta siswa menunjukkan QR.
   - Tempel token QR pada kolom **Check-in Peserta** dan klik **Verifikasi**.
   - Check-in yang valid mencatat waktu mulai dan hanya dapat dilakukan oleh penguji atas penugasan yang sama.
3. Klik tombol tahapan ujian (**Mulai / Selesai**) sesuai instruksi (misalnya Pembukaan, Presentasi, Tanya Jawab, Ujian Teknis, Penutup). Waktu tercatat di server.
4. Gunakan **Layar Penuh (IFP)** untuk tampilan presentasi tanpa gangguan; tekan `Esc` atau tombol **Keluar Layar Penuh** untuk kembali.

## Mengisi Penilaian

1. Isi skor setiap indikator pada skala **1–4**:
   - **1**: Belum Kompeten
   - **2**: Mulai Berkembang
   - **3**: Kompeten
   - **4**: Sangat Kompeten
2. Tambahkan catatan per indikator bila perlu. Estimasi nilai di bagian atas dihitung otomatis dari bobot indikator.
3. Untuk AAS/PKL/UKK dengan soal teknis, buka bagian **Wawancara Teknis / Bank Soal**:
   - Catat jawaban siswa pada setiap soal.
   - Beri skor 1–4 per jawaban jika diminta.
   - Klik **Simpan Jawaban**; jawaban juga autosave setelah 2 detik.
4. Isi **Catatan Umum Penguji** dan **Rekomendasi Pengembangan**.
5. Gunakan **Catatan Penguji Lain** untuk koordinasi pada sesi multi-penguji. Catatan Anda juga terlihat oleh penguji lain pada penugasan yang sama.
6. Klik **Simpan Draft** kapan saja. Perubahan disimpan otomatis setelah 2 detik; status di bawah form menunjukkan **Menunggu autosave...**, **Menyimpan...**, atau **Semua perubahan tersimpan di server**.

## Submit

- Pastikan seluruh indikator terisi (tombol submit aktif jika lengkap).
- Klik **Submit ke Admin** dan konfirmasi. Status berubah menjadi `SUBMITTED`; nilai tidak dapat diedit sendiri kembali.
- Admin akan meninjau, menyetujui, lalu mempublikasikan. Nilai `APPROVED`/`PUBLISHED` terkunci; perubahan hanya melalui prosedur unlock admin.

## Koneksi & Keamanan

- Indikator **Online/Offline** di header menunjukkan koneksi ke server lokal.
- Jika koneksi terputus, draft tetap disimpan di browser (localStorage) dan akan dikirim ulang otomatis saat server kembali. Jangan menghapus riwayat browser sebelum ada konfirmasi tersimpan.
- Jangan menilai siswa di luar penugasan Anda; sistem membatasi akses dan mencatatnya di audit log.
- Untuk PKL/UKK, catat hasil live coding, tanya jawab, dan perubahan kebutuhan pada kolom catatan.
- Hubungi admin jika token QR tidak dikenal, tombol submit tidak aktif, atau status nilai sudah terkunci.
