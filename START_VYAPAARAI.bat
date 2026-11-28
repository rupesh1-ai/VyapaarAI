@echo off
setlocal
cd /d "%~dp0"

where py >nul 2>nul
if errorlevel 1 (
  echo Python launcher was not found. Install Python 3.12 and try again.
  pause
  exit /b 1
)
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js was not found. Install Node.js 20 or newer and try again.
  pause
  exit /b 1
)

if not exist "backend\.venv\Scripts\python.exe" (
  echo Creating Python 3.12 virtual environment...
  py -3.12 -m venv backend\.venv
  if errorlevel 1 (
    echo Could not create the Python 3.12 environment. Confirm Python 3.12 is installed.
    pause
    exit /b 1
  )
)

echo Installing/checking backend packages...
backend\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
if errorlevel 1 (
  echo Backend dependency installation failed. Check the error above.
  pause
  exit /b 1
)

if not exist "frontend\node_modules" (
  echo Installing frontend packages...
  pushd frontend
  call npm install
  if errorlevel 1 (
    popd
    echo Frontend dependency installation failed.
    pause
    exit /b 1
  )
  popd
)

start "VyapaarAI Backend" powershell -NoExit -ExecutionPolicy Bypass -Command "Set-Location '%~dp0backend'; $env:DB_PATH=(Join-Path (Get-Location) 'vyapaarai.db'); .venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 8000 --reload"
start "VyapaarAI Frontend" powershell -NoExit -ExecutionPolicy Bypass -Command "Set-Location '%~dp0frontend'; npm run dev"
timeout /t 3 /nobreak >nul
start "" "http://localhost:5173/"
echo.
echo VyapaarAI is starting. Keep both terminal windows open.
echo App: http://localhost:5173/
echo API health: http://127.0.0.1:8000/api/health
echo.
pause
