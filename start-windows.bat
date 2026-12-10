@echo off
setlocal
cd /d "%~dp0"
title NetWorth Tracker

where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo [FEHLER] Node.js ist auf diesem Windows-PC noch nicht installiert.
  echo Bitte lade Node.js LTS herunter und installiere es:
  echo   https://nodejs.org/
  echo.
  echo Danach einfach diese Datei erneut per Doppelklick starten.
  echo.
  pause
  exit /b 1
)

if not exist "node_modules\express" (
  echo.
  echo Erster Start: Installiere benoetigte Server-Pakete...
  call npm install --omit=dev --no-audit --no-fund
  if errorlevel 1 (
    echo.
    echo [FEHLER] Installation fehlgeschlagen. Bitte Internetverbindung pruefen.
    pause
    exit /b 1
  )
)

if not exist "dist\index.html" (
  echo.
  echo Baue Frontend...
  call npm install --no-audit --no-fund
  call npm run build
)

echo.
echo Starte NetWorth Tracker...
echo Browser oeffnet sich automatisch unter http://127.0.0.1:3847
echo Zum Beenden dieses Fenster einfach schliessen (oder Strg+C).
echo.
node server\index.js --open
pause
