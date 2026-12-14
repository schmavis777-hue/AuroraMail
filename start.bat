@echo off
cd /d "%~dp0"
title Aurora Mail - Entwicklungsmodus
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js fehlt - bitte von https://nodejs.org installieren.
  start "" https://nodejs.org/
  pause
  exit /b 1
)
if not exist node_modules (
  echo Installiere Abhaengigkeiten ...
  call npm install --no-audit --no-fund
)
call npm start
