@echo off
setlocal
cd /d "%~dp0"
echo ==========================================
echo   SIMUK-PPLG - Backup Database
echo ==========================================
if not exist "server\node_modules" (
  echo Jalankan START_SERVER.bat terlebih dahulu untuk install dependencies.
  pause
  exit /b 1
)
pushd server
call npm run backup
popd
pause
