@echo off
title Sistema Activo Fijo UAGRM - Servidores y Tunel QR
cd /d "%~dp0"
cls
echo =====================================================================
echo       SISTEMA DE ACTIVO FIJO UAGRM - SERVIDORES Y ACCESO QR EXTERNO
echo =====================================================================
echo.
echo 1. Iniciando Backend Django (Puerto 8000)...
start "Backend Django - Activo Fijo" /D "%~dp0activo-fijo-backend" .\venv\Scripts\python.exe manage.py runserver 0.0.0.0:8000

echo 2. Iniciando Frontend React (Puerto 3000)...
start "Frontend React - Activo Fijo" /D "%~dp0activo-fijo-frontend" cmd /c "npm start"

echo 3. Esperando 5 segundos para que los servidores levanten...
timeout /t 5 /nobreak >nul

echo 4. Iniciando Tunel Cloudflare Publico (Para celulares y datos moviles)...
start "Tunel Cloudflare QR - Activo Fijo" /D "%~dp0" .\activo-fijo-backend\venv\Scripts\python.exe iniciar_tunel.py

echo.
echo =====================================================================
echo   TODO INICIADO CON EXITO:
echo   - Tu Frontend local esta en:   http://localhost:3000
echo   - Tu Backend local esta en:    http://localhost:8000
echo   - En la ventana del Tunel veras la URL publica HTTPS.
echo   - Al escanear los QR con datos moviles, pedira login y luego
echo     mostrara la informacion del activo fijo.
echo.
echo   * NOTA: Cuando apagues tu laptop, todo se apagara automaticamente.
echo   * Cuando la vuelvas a encender, solo ejecuta este archivo otra vez.
echo =====================================================================
echo.
pause
