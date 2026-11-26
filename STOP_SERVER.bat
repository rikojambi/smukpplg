@echo off
echo Menghentikan proses Node.js SIMUK-PPLG (port 3000)...
for /f "tokens=5" %%a in ('netstat -aon ^| findstr :3000 ^| findstr LISTENING') do (
  echo Killing PID %%a
  taskkill /F /PID %%a >nul 2>nul
)
echo Selesai.
pause
