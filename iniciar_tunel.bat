@echo off
title Tunel Cloudflare - Activo Fijo UAGRM
cd /d "%~dp0"
echo ============================================================
echo   INICIANDO TUNEL CLOUDFLARE AUTOMATIZADO - ACTIVO FIJO UAGRM
echo ============================================================
.\activo-fijo-backend\venv\Scripts\python.exe iniciar_tunel.py
pause
