@echo off
rem Backs up the installed Red Horizon app and its saves (and the Rebels Test app, if present) to a dated folder in Documents.
rem Copies only; nothing is changed or removed. Close Red Horizon first so the save database is not in use.
setlocal
for /f %%i in ('powershell -NoProfile -Command "Get-Date -Format yyyy-MM-dd_HHmm"') do set STAMP=%%i
set DEST=%USERPROFILE%\Documents\RedHorizon-backup-%STAMP%
echo Backing up to "%DEST%"
mkdir "%DEST%" 2>nul
call :copy "%APPDATA%\Red Horizon" "saves-and-settings (APPDATA Red Horizon)"
call :copy "%LOCALAPPDATA%\Programs\red-horizon" "installed-app (Programs red-horizon)"
call :copy "%LOCALAPPDATA%\Programs\Red Horizon" "installed-app (Programs Red Horizon)"
call :copy "%APPDATA%\Red Horizon Rebels Test" "rebels-test saves (APPDATA Red Horizon Rebels Test)"
echo.
echo Done. Check "%DEST%" before installing anything.
dir /s /-c "%DEST%" | find "File(s)"
pause
exit /b
:copy
if exist %1 (
  echo   copying %1
  robocopy %1 "%DEST%\%~2" /E /R:1 /W:1 /NFL /NDL /NJH /NJS >nul
) else (
  echo   not found: %1
)
exit /b
