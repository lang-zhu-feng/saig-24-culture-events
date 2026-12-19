@echo off
setlocal
cd /d "%~dp0"
set "PYTHONUTF8=1"
if not defined APP_PY if exist ".venv\Scripts\python.exe" set "APP_PY=.venv\Scripts\python.exe"
if not defined APP_PY set "APP_PY=python"
"%APP_PY%" -B launch.py 
if errorlevel 1 (
  echo Check Python and run python -m pip install -r requirements.txt
  if not defined APP_HEADLESS pause
  exit /b 1
)
