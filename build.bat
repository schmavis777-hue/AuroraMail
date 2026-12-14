@echo off
setlocal
cd /d "%~dp0"
title Aurora Mail - Build

echo.
echo   ===========================================
echo      Aurora Mail  -  Windows Build
echo   ===========================================
echo.

where node >nul 2>nul
if errorlevel 1 goto :nonode

echo   Node.js gefunden: 
node -v
echo.

echo   [1/3] Abhaengigkeiten installieren ...
call npm install --no-audit --no-fund
if errorlevel 1 goto :fail

echo.
echo   [2/3] App bauen (Installer + Portable) ...
call npm run dist
if errorlevel 1 goto :fail

echo.
echo   [3/3] Fertig!
echo.
echo   Im Ordner "dist" findest du:
echo     - Aurora Mail Setup 1.0.0.exe     (Installer)
echo     - AuroraMail-Portable-1.0.0.exe   (ohne Installation)
echo.
start "" explorer "%~dp0dist"
pause
exit /b 0

:nonode
echo   [FEHLER] Node.js ist nicht installiert.
echo   Bitte die LTS-Version von https://nodejs.org installieren
echo   und build.bat danach erneut starten.
start "" https://nodejs.org/
pause
exit /b 1

:fail
echo.
echo   [FEHLER] Der Build ist fehlgeschlagen. Siehe Meldungen oben.
echo   Tipp: Ordner "node_modules" loeschen und build.bat erneut starten.
pause
exit /b 1
