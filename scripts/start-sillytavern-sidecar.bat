@echo off
REM Developer sidecar launcher. Starts the SEPARATE SillyTavern checkout at
REM D:\DnD Meta Game\tools\sillytavern on http://127.0.0.1:8000 (localhost only).
REM It touches no game code, database or port. It never updates SillyTavern.
REM See docs/dev/SILLYTAVERN_SIDECAR.md.
title SillyTavern test sidecar (127.0.0.1:8000)
set "ST_DIR=%~dp0..\..\tools\sillytavern"
if not exist "%ST_DIR%\server.js" (
    echo SillyTavern not found at %ST_DIR%. See docs\dev\SILLYTAVERN_SIDECAR.md.
    pause
    exit /b 1
)
cd /d "%ST_DIR%"
echo Open http://127.0.0.1:8000/  -  Ctrl+C to stop.
node server.js
