# Konfigurasi Jaringan LAN SIMUK-PPLG

## Tujuan

Server berjalan di satu komputer (admin). Penguji dan siswa mengakses lewat browser di perangkat lain pada jaringan Wi-Fi/LAN yang sama, tanpa internet/cloud.

## 1. Pastikan Server Listen di `0.0.0.0`

Di `server/.env`:

```env
HOST=0.0.0.0
PORT=3000
```

Keduanya sudah menjadi default. `START_SERVER.bat` menjalankan server produksi dengan konfigurasi ini.

## 2. Cari IP Lokal Server (Windows)

Buka Command Prompt:

```bat
ipconfig
```

Cari adapter aktif (Wi-Fi/Ethernet), catat **IPv4 Address**, misalnya `192.168.1.10`.

## 3. Buka Firewall Windows

Jalankan CMD/PowerShell sebagai Administrator:

```bat
netsh advfirewall firewall add rule name="SIMUK-PPLG TCP 3000" dir=in action=allow protocol=TCP localport=3000
```

Menghapus aturan:

```bat
netsh advfirewall firewall delete rule name="SIMUK-PPLG TCP 3000"
```

Alternatif GUI: Windows Security → Firewall & network protection → Advanced settings → Inbound Rules → New Rule → Port → TCP 3000 → Allow.

## 4. Akses dari Perangkat Lain

```
http://IP-LOKAL-SERVER:3000
```

Contoh: `http://192.168.1.10:3000`.

- Komputer server sendiri juga bisa memakai `http://localhost:3000`.
- PWA dapat diinstall dari menu browser setelah akses pertama, lalu dibuka seperti aplikasi.
- Socket.IO memakai jalur `/socket.io` pada host/port yang sama, sehingga tidak perlu port tambahan.

## 5. Troubleshooting

| Masalah | Penanganan |
|---|---|
| Tidak bisa dibuka dari perangkat lain | Pastikan SSID/LAN sama, server masih berjalan, firewall mengizinkan TCP 3000, dan IP benar. Coba `ping IP-SERVER`. |
| IP server berubah | Set static IP atau DHCP reservation di router. |
| Port bentrok | Ubah `PORT` di `.env`, buka firewall untuk port baru, lalu sesuaikan URL akses. |
| Indikator koneksi Offline | Periksa Wi-Fi/LAN, restart server, lalu muat ulang halaman. Draft penguji tetap tersimpan lokal. |
| HTTPS lokal | Tidak wajib untuk LAN. Jika diperlukan, gunakan reverse proxy lokal dengan sertifikat internal. |

## 6. Mode Offline

Aplikasi tidak bergantung pada internet setelah dependency dan build tersedia. Pastikan `client/dist` ada sebelum menyalakan server. PWA menyimpan aset statis agar halaman tetap dapat dibuka saat koneksi ke server sempat terputus; data tetap disinkronisasi ke SQLite server ketika koneksi kembali.
