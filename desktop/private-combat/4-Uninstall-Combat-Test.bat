@echo off
rem Red Horizon Combat Test: removes the private test app only. It never touches the public Red Horizon app or its saves.
rem It deletes %LOCALAPPDATA%\Programs\Red Horizon Combat Test and the two shortcuts. The test app's own saves, settings and
rem diagnostics in %APPDATA%\Red Horizon Combat Test are kept unless you answer Y below.
setlocal
set DEST=%LOCALAPPDATA%\Programs\Red Horizon Combat Test
set DATA=%APPDATA%\Red Horizon Combat Test
tasklist /FI "IMAGENAME eq Red Horizon Combat Test.exe" | find /I "Red Horizon Combat Test.exe" >nul && ( echo Close Red Horizon Combat Test first, then run this again. & pause & exit /b 1 )
if exist "%DEST%" rmdir /S /Q "%DEST%"
del "%USERPROFILE%\Desktop\Red Horizon Combat Test.lnk" 2>nul
powershell -NoProfile -Command "$d=[Environment]::GetFolderPath('Desktop'); Remove-Item -LiteralPath (Join-Path $d 'Red Horizon Combat Test.lnk') -ErrorAction SilentlyContinue"
del "%APPDATA%\Microsoft\Windows\Start Menu\Programs\Red Horizon Combat Test.lnk" 2>nul
echo The test app is removed.
if exist "%DATA%" (
  set /p ANS=Also delete the test app's saves and settings in "%DATA%"? [y/N]
  call :wipe
)
echo Done. The public Red Horizon app was not touched.
pause
exit /b 0
:wipe
if /I "%ANS%"=="Y" ( rmdir /S /Q "%DATA%" & echo Saves and settings deleted. ) else ( echo Saves and settings kept. )
exit /b 0
