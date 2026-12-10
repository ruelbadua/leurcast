; Windows Firewall rule for the phone remote, stage tablets and OBS pages (Round 85, fixed in Round 86).
; Included by electron-builder.yml (nsis.include) for CueDeck only, not the Licence Maker.
;
; CueDeck's installer is per user (perMachine: false), so it usually runs WITHOUT administrator rights, and netsh cannot change
; the firewall then. Round 85 only tried netsh directly, so on a normal install nothing was added and Windows' own first-run
; question decided (it ticks Private networks only; Cancel leaves a BLOCK rule). That is why the phone remote worked on the
; development PC (electron.exe allowed long ago) and showed "cannot be reached" on another one.
;
; Now: netsh directly first (works when the installer runs as administrator, e.g. "for all users"). If that fails, the installer
; asks once whether phones should be let in, and runs the same two netsh commands with Windows' administrator prompt (runas).
; A silent install (the automatic update) never shows a prompt; CueDeck itself then checks the firewall and offers the fix.
; The old inbound rules for this program are removed first, because a block rule wins over any allow rule.

!macro customInstall
  nsExec::Exec 'netsh advfirewall firewall delete rule name=all dir=in program="$INSTDIR\${APP_EXECUTABLE_FILENAME}"'
  Pop $0
  nsExec::Exec 'netsh advfirewall firewall add rule name="CueDeck" dir=in action=allow program="$INSTDIR\${APP_EXECUTABLE_FILENAME}" enable=yes profile=any protocol=TCP'
  Pop $0
  StrCmp $0 "0" cuedeck_fw_done
  IfSilent cuedeck_fw_done
  MessageBox MB_YESNO|MB_ICONQUESTION "Let phones and tablets on this network use the CueDeck phone remote?$\r$\n$\r$\nWindows Firewall needs an administrator's permission once (Windows asks next).$\r$\nChoose No to do it later in CueDeck (Remote)." /SD IDNO IDNO cuedeck_fw_done
  ExecShellWait "runas" "$SYSDIR\cmd.exe" '/c netsh advfirewall firewall delete rule name=all dir=in program="$INSTDIR\${APP_EXECUTABLE_FILENAME}" & netsh advfirewall firewall add rule name="CueDeck" dir=in action=allow program="$INSTDIR\${APP_EXECUTABLE_FILENAME}" enable=yes profile=any protocol=TCP' SW_HIDE
  cuedeck_fw_done:
!macroend

!macro customUnInstall
  nsExec::Exec 'netsh advfirewall firewall delete rule name=all dir=in program="$INSTDIR\${APP_EXECUTABLE_FILENAME}"'
  Pop $0
!macroend
