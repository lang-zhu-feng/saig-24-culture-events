@echo off
setlocal
cd /d "%~dp0"
if not defined APP_PY if exist ".venv\Scripts\python.exe" set "APP_PY=.venv\Scripts\python.exe"
if not defined APP_PY set "APP_PY=python"
node verify09.cjs
if errorlevel 1 exit /b 1
