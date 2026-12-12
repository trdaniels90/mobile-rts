@echo off
rem Shows the GPU report the Rebels Test app writes 8 s and 90 s after it starts (start a battle within 90 s for the second one).
set F=%APPDATA%\Red Horizon Rebels Test\gpu-check.json
if not exist "%F%" ( echo No report yet: start the app, start a battle, wait 2 minutes, then run this again. & pause & exit /b 1 )
powershell -NoProfile -Command "$j=Get-Content -Raw '%F%' | ConvertFrom-Json; 'Hardware WebGL : ' + $j.hardwareWebGL; 'GPU (game)     : ' + $j.page.renderer; 'Game WebGL on  : ' + $j.page.gameWebGL.on + '   frames drawn: ' + $j.page.gameWebGL.frames + '   in battle: ' + $j.page.inBattle; 'Chrome WebGL   : ' + $j.feat.webgl; 'Written        : ' + $j.at; 'Build          : ' + $j.build.label + ' (game ' + $j.build.gameVersion + ')'"
echo.
echo Full report: "%F%"
pause
