; Round 85: Windows Firewall rule for the phone remote, stage tablets and OBS pages.
; Included by electron-builder.yml (nsis.include) for CueDeck only, not the Licence Maker.
; When the installer runs as administrator (installing for all users), CueDeck's old inbound rules are removed (a "block" rule
; left by a closed firewall question would win over any allow rule) and one allow rule for TCP on every network type is added.
; When it runs without administrator rights, netsh simply fails and nothing changes: CueDeck then offers the same fix in
; Settings › Phone & OBS, with Windows' administrator prompt.

!macro customInstall
  nsExec::Exec 'netsh advfirewall firewall delete rule name=all dir=in program="$INSTDIR\${APP_EXECUTABLE_FILENAME}"'
  Pop $0
  nsExec::Exec 'netsh advfirewall firewall add rule name="CueDeck" dir=in action=allow program="$INSTDIR\${APP_EXECUTABLE_FILENAME}" enable=yes profile=any protocol=TCP'
  Pop $0
!macroend

!macro customUnInstall
  nsExec::Exec 'netsh advfirewall firewall delete rule name=all dir=in program="$INSTDIR\${APP_EXECUTABLE_FILENAME}"'
  Pop $0
!macroend
