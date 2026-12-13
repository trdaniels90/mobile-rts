@echo off
rem Installs the private Red Horizon Combat Test app beside the existing Red Horizon app (it does not touch it):
rem unpacks the zip next to this file into %LOCALAPPDATA%\Programs\Red Horizon Combat Test and adds Desktop and Start menu shortcuts.
rem Its saves go to %APPDATA%\Red Horizon Combat Test. It never updates itself and never goes online.
setlocal
set ZIP=%~dp0RedHorizonCombatTest-2026.1213.3-x64.zip
set DEST=%LOCALAPPDATA%\Programs\Red Horizon Combat Test
if not exist "%ZIP%" ( echo Cannot find "%ZIP%". Keep this file in the same folder as the zip. & pause & exit /b 1 )
tasklist /FI "IMAGENAME eq Red Horizon Combat Test.exe" | find /I "Red Horizon Combat Test.exe" >nul && ( echo Close Red Horizon Combat Test first. & pause & exit /b 1 )
echo Unpacking to "%DEST%" (about 640 MB, a minute or two)...
if exist "%DEST%" rmdir /s /q "%DEST%"
powershell -NoProfile -Command "Expand-Archive -LiteralPath '%ZIP%' -DestinationPath '%DEST%' -Force" || ( echo Unpacking failed. & pause & exit /b 1 )
powershell -NoProfile -Command "$s=New-Object -ComObject WScript.Shell; foreach($p in @([Environment]::GetFolderPath('Desktop'), (Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs'))){ $l=$s.CreateShortcut((Join-Path $p 'Red Horizon Combat Test.lnk')); $l.TargetPath='%DEST%\Red Horizon Combat Test.exe'; $l.WorkingDirectory='%DEST%'; $l.Save() }"
echo.
echo Installed. Double-click "Red Horizon Combat Test" on the Desktop to play.
echo To remove it later: delete "%DEST%", the two shortcuts, and (only if you want its saves gone) "%APPDATA%\Red Horizon Combat Test".
pause
