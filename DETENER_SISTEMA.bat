@echo off
title Detener Sistema Activo Fijo UAGRM
cd /d "%~dp0"
cls
echo =====================================================================
echo         DETENIENDO SERVIDORES Y TUNEL QR - ACTIVO FIJO UAGRM
echo =====================================================================
echo.
echo Cerrando Tunel Cloudflare...
taskkill /F /IM cloudflared.exe >nul 2>&1

echo Cerrando procesos de Python Django...
for /f "tokens=5" %%a in ('netstat -aon ^| find ":8000" ^| find "LISTENING"') do (
    taskkill /F /PID %%a >nul 2>&1
)

echo Cerrando procesos de Node Frontend...
for /f "tokens=5" %%a in ('netstat -aon ^| find ":3000" ^| find "LISTENING"') do (
    taskkill /F /PID %%a >nul 2>&1
)

echo.
echo =====================================================================
echo   [OK] Todos los servicios han sido detenidos correctamente.
echo =====================================================================
echo.
pause
