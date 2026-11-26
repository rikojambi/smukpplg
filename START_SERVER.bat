@echo off
setlocal
cd /d "%~dp0"

echo ==========================================
echo   SIMUK-PPLG - Starting Server
echo ==========================================

where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js tidak ditemukan. Install Node.js LTS terlebih dahulu.
  pause
  exit /b 1
)

if not exist "server\node_modules" (
  echo [INFO] Menginstall dependency server...
  pushd server
  call npm install
  if errorlevel 1 (echo [ERROR] npm install server gagal.& popd & pause & exit /b 1)
  popd
)

if not exist "client\node_modules" (
  echo [INFO] Menginstall dependency client...
  pushd client
  call npm install
  if errorlevel 1 (echo [ERROR] npm install client gagal.& popd & pause & exit /b 1)
  popd
)

echo [INFO] Memeriksa konfigurasi server\.env...
node "server\scripts\setup-env.mjs"
if errorlevel 1 (echo [ERROR] Gagal menyiapkan server\.env.& pause & exit /b 1)

echo [INFO] Membangun aplikasi client...
pushd client
call npm run build
if errorlevel 1 (echo [ERROR] Build client gagal.& popd & pause & exit /b 1)
popd

echo [INFO] Membangun aplikasi server...
pushd server
call npm run build
if errorlevel 1 (echo [ERROR] Build server gagal.& popd & pause & exit /b 1)

echo [INFO] Menjalankan migrasi database...
call npm run migrate
if errorlevel 1 (echo [ERROR] Migrasi gagal.& popd & pause & exit /b 1)
call npm run seed
if errorlevel 1 (echo [ERROR] Seed gagal.& popd & pause & exit /b 1)

set NODE_ENV=production
echo.
echo [INFO] Server siap di http://localhost:3000
echo [INFO] Akses LAN: http://IP-KOMPUTER-INI:3000
echo [INFO] Tekan Ctrl+C untuk menghentikan.
echo.
call npm start
popd

pause
