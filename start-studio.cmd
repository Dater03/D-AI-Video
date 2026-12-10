@echo off
setlocal
cd /d "%~dp0studio"
where node >nul 2>nul
if errorlevel 1 (
  echo Please install Node.js 22.12 or newer, then try again.
  pause
  exit /b 1
)
if not exist node_modules (
  call npm.cmd ci
  if errorlevel 1 goto failed
)
call npm.cmd run build
if errorlevel 1 goto failed
echo.
echo Open http://127.0.0.1:4317 in your browser.
echo Keep this window open. Press Ctrl+C to stop Studio.
echo.
call npm.cmd start
if errorlevel 1 goto failed
exit /b 0
:failed
echo.
echo Studio could not start. See the error above.
pause
exit /b 1
