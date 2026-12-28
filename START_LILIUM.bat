@echo off
setlocal
cd /d "%~dp0"

where node.exe >nul 2>nul
if errorlevel 1 (
  echo Node.js is required to run Lilium.
  echo Install the current Node.js LTS version, then double-click this file again.
  pause
  exit /b 1
)

where npm.cmd >nul 2>nul
if errorlevel 1 (
  echo npm was not found. Reinstall Node.js with the npm option enabled.
  pause
  exit /b 1
)

if not exist "node_modules\vite" (
  echo Installing project packages. This is only needed on the first launch.
  call npm.cmd install
  if errorlevel 1 (
    echo Package installation failed. Check your internet connection and try again.
    pause
    exit /b 1
  )
)

echo Starting Lilium. Keep this window open while the scene is running.
call npm.cmd run dev -- --host 127.0.0.1 --port 5173 --open
if errorlevel 1 (
  echo Lilium could not start. The message above should show the reason.
  pause
)
