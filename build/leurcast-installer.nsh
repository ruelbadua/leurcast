; Windows Firewall rule for the phone remote, stage tablets and OBS pages (Round 85, fixed in Round 86).
; Included by electron-builder.yml (nsis.include) for LeurCast only, not the Licence Maker.
;
; LeurCast's installer is per user (perMachine: false), so it usually runs WITHOUT administrator rights, and netsh cannot change
; the firewall then. Round 85 only tried netsh directly, so on a normal install nothing was added and Windows' own first-run
; question decided (it ticks Private networks only; Cancel leaves a BLOCK rule). That is why the phone remote worked on the
; development PC (electron.exe allowed long ago) and showed "cannot be reached" on another one.
;
; Now: netsh directly first (works when the installer runs as administrator, e.g. "for all users"). If that fails, the installer
; asks once whether phones should be let in, and runs the same two netsh commands with Windows' administrator prompt (runas).
; A silent install (the automatic update) never shows a prompt; LeurCast itself then checks the firewall and offers the fix.
; The old inbound rules for this program are removed first, because a block rule wins over any allow rule.
;
; Round 87: the rule lets in only the local network and the private address ranges (never the internet), with a plain rule as
; the fallback if Windows does not take the address list, and a second rule, "LeurCast (ping)", answers pings from the same
; network so a phone can test the way to this computer. The uninstaller removes both when it can (a rule left behind for a removed
; program lets nothing in).

!define LEURCAST_LAN "remoteip=localsubnet,10.0.0.0/8,172.16.0.0/12,192.168.0.0/16,169.254.0.0/16,100.64.0.0/10,fc00::/7,fe80::/10"

!macro customInstall
  nsExec::Exec 'netsh advfirewall firewall delete rule name=all dir=in program="$INSTDIR\${APP_EXECUTABLE_FILENAME}"'
  Pop $0
  nsExec::Exec 'netsh advfirewall firewall add rule name="LeurCast" dir=in action=allow program="$INSTDIR\${APP_EXECUTABLE_FILENAME}" enable=yes profile=any protocol=TCP ${LEURCAST_LAN}'
  Pop $0
  StrCmp $0 "0" leurcast_fw_ping
  nsExec::Exec 'netsh advfirewall firewall add rule name="LeurCast" dir=in action=allow program="$INSTDIR\${APP_EXECUTABLE_FILENAME}" enable=yes profile=any protocol=TCP'
  Pop $0
  StrCmp $0 "0" leurcast_fw_ping
  IfSilent leurcast_fw_done
  MessageBox MB_YESNO|MB_ICONQUESTION "Let phones and tablets on this network use the LeurCast phone remote?$\r$\n$\r$\nWindows Firewall needs an administrator's permission once (Windows asks next).$\r$\nOnly devices on your local network are let in.$\r$\nChoose No to do it later in LeurCast (Remote)." /SD IDNO IDNO leurcast_fw_done
  ExecShellWait "runas" "$SYSDIR\cmd.exe" '/c netsh advfirewall firewall delete rule name=all dir=in program="$INSTDIR\${APP_EXECUTABLE_FILENAME}" & (netsh advfirewall firewall add rule name="LeurCast" dir=in action=allow program="$INSTDIR\${APP_EXECUTABLE_FILENAME}" enable=yes profile=any protocol=TCP ${LEURCAST_LAN} || netsh advfirewall firewall add rule name="LeurCast" dir=in action=allow program="$INSTDIR\${APP_EXECUTABLE_FILENAME}" enable=yes profile=any protocol=TCP) & netsh advfirewall firewall delete rule name="LeurCast (ping)" & netsh advfirewall firewall add rule name="LeurCast (ping)" dir=in action=allow protocol=icmpv4:8,any remoteip=localsubnet profile=any enable=yes' SW_HIDE
  Goto leurcast_fw_done
  leurcast_fw_ping:
  nsExec::Exec 'netsh advfirewall firewall delete rule name="LeurCast (ping)"'
  nsExec::Exec 'netsh advfirewall firewall delete rule name="CueDeck (ping)"'
  Pop $0
  nsExec::Exec 'netsh advfirewall firewall add rule name="LeurCast (ping)" dir=in action=allow protocol=icmpv4:8,any remoteip=localsubnet profile=any enable=yes'
  Pop $0
  leurcast_fw_done:
!macroend

!macro customUnInstall
  nsExec::Exec 'netsh advfirewall firewall delete rule name="LeurCast (ping)"'
  nsExec::Exec 'netsh advfirewall firewall delete rule name="CueDeck (ping)"'
  Pop $0
  nsExec::Exec 'netsh advfirewall firewall delete rule name=all dir=in program="$INSTDIR\${APP_EXECUTABLE_FILENAME}"'
  Pop $0
!macroend
