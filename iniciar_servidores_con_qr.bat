@echo off
title Sistema Activo Fijo UAGRM - Servidores y Tunel QR (Datos Moviles)
cd /d "%~dp0"
cls
echo =====================================================================
echo    SISTEMA DE ACTIVO FIJO UAGRM - ARRANQUE CON QR EN DATOS MOVILES
echo =====================================================================
echo.

echo 0. Limpiando procesos anteriores y enlaces viejos...
if exist "%~dp0tunnel_url.txt" del /F /Q "%~dp0tunnel_url.txt" >nul 2>&1
taskkill /F /IM cloudflared.exe >nul 2>&1
for /f "tokens=5" %%a in ('netstat -aon ^| find ":8000" ^| find "LISTENING"') do taskkill /F /PID %%a >nul 2>&1
for /f "tokens=5" %%a in ('netstat -aon ^| find ":3000" ^| find "LISTENING"') do taskkill /F /PID %%a >nul 2>&1

set "BACKEND_DIR=%~dp0activo-fijo-backend-main"
if exist "%~dp0activo-fijo-backend\venv\Scripts\python.exe" set "BACKEND_DIR=%~dp0activo-fijo-backend"

set "FRONTEND_DIR=%~dp0activo-fijo-frontend-main"
if exist "%~dp0activo-fijo-frontend\node_modules" set "FRONTEND_DIR=%~dp0activo-fijo-frontend"

echo 1. Iniciando Backend Django (Puerto 8000)...
start "Backend Django - Activo Fijo" /D "%BACKEND_DIR%" .\venv\Scripts\python.exe manage.py runserver 0.0.0.0:8000

echo 2. Iniciando Frontend React (Puerto 3000 - habilitado para Tunel Externo)...
start "Frontend React - Activo Fijo" /D "%FRONTEND_DIR%" cmd /c "set DANGEROUSLY_DISABLE_HOST_CHECK=true&& set WDS_SOCKET_PORT=0&& npm start"

echo 3. Iniciando Tunel HTTPS Publico Cloudflare (espera automatica a puertos 8000 y 3000)...
start "Tunel Cloudflare QR - Activo Fijo" /D "%~dp0" "%BACKEND_DIR%\venv\Scripts\python.exe" iniciar_tunel.py

echo.
echo =====================================================================
echo   SISTEMA INICIANDOSE AUTOMATICAMENTE:
echo   - Espera unos segundos a que abra http://localhost:3000 y a que la
echo     ventana "Tunel Cloudflare QR" muestre [ACTIVO] URL PUBLICA HTTPS.
echo   - Los codigos QR del sistema usaran automaticamente esa URL HTTPS,
echo     por lo que funcionaran con DATOS MOVILES (4G/5G) o cualquier red.
echo =====================================================================
echo.
pause
