; Red Horizon Combat Test: one-file installer for the private PC test app (Round 4). Built on Linux with makensis, no Wine:
;   makensis -DSRC=<win-unpacked dir> -DVER=<version> -DOUT=<setup.exe> private-combat/installer.nsi
; Per-user (no admin), installs to %LOCALAPPDATA%\Programs\Red Horizon Combat Test, adds Desktop and Start menu shortcuts and
; an Apps & features entry, then starts the game. The uninstaller removes the app and shortcuts and keeps the saves in
; %APPDATA%\Red Horizon Combat Test. It never touches the public Red Horizon app.
Unicode true
SetCompressor /SOLID lzma
!define APP "Red Horizon Combat Test"
!define EXE "Red Horizon Combat Test.exe"
!define UKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\RedHorizonCombatTest"
Name "${APP}"
OutFile "${OUT}"
Icon "icon.ico"
UninstallIcon "icon.ico"
RequestExecutionLevel user
InstallDir "$LOCALAPPDATA\Programs\${APP}"
ShowInstDetails nevershow
AutoCloseWindow true
BrandingText "${APP} ${VER} (private test build)"
Page instfiles
UninstPage uninstConfirm
UninstPage instfiles

Function .onInit
  ; close a running copy so its files can be replaced
  nsExec::Exec 'taskkill /IM "${EXE}" /F'
FunctionEnd

Section "Install"
  SetOutPath "$INSTDIR"
  RMDir /r "$INSTDIR\resources"
  RMDir /r "$INSTDIR\locales"
  File /r "${SRC}\*.*"
  WriteUninstaller "$INSTDIR\Uninstall ${APP}.exe"
  CreateShortcut "$DESKTOP\${APP}.lnk" "$INSTDIR\${EXE}"
  CreateShortcut "$SMPROGRAMS\${APP}.lnk" "$INSTDIR\${EXE}"
  WriteRegStr HKCU "${UKEY}" "DisplayName" "${APP} (private test)"
  WriteRegStr HKCU "${UKEY}" "DisplayVersion" "${VER}"
  WriteRegStr HKCU "${UKEY}" "Publisher" "Red Horizon test"
  WriteRegStr HKCU "${UKEY}" "DisplayIcon" "$INSTDIR\${EXE}"
  WriteRegStr HKCU "${UKEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UKEY}" "UninstallString" '"$INSTDIR\Uninstall ${APP}.exe"'
  WriteRegDWORD HKCU "${UKEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UKEY}" "NoRepair" 1
  Exec '"$INSTDIR\${EXE}"'
SectionEnd

Section "Uninstall"
  nsExec::Exec 'taskkill /IM "${EXE}" /F'
  Delete "$DESKTOP\${APP}.lnk"
  Delete "$SMPROGRAMS\${APP}.lnk"
  RMDir /r "$INSTDIR"
  DeleteRegKey HKCU "${UKEY}"
SectionEnd
