@echo off
rem Red Horizon diagnostics (private): starts a small web server on this PC only and opens the game in your browser.
rem Keep the black window open while testing; close it to stop.
title Red Horizon Diagnostics
cd /d "%~dp0"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0launcher\serve.ps1"
if %errorlevel% neq 0 (
  echo.
  echo The PowerShell web server did not start. Trying Python instead...
  where py >nul 2>nul && ( py -3 "%~dp0launcher\serve.py" & goto :end )
  where python >nul 2>nul && ( python "%~dp0launcher\serve.py" & goto :end )
  echo Python is not installed either. See README.txt, "If it does not start".
)
:end
pause
