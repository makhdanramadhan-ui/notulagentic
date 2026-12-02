!ifndef BUILD_UNINSTALLER
  !define /math NA_REQ_MB ${ESTIMATED_SIZE} / 1024
  !define /math NA_REQ_TENTHS_X ${NA_REQ_MB} * 10
  !define /math NA_REQ_TENTHS_R ${NA_REQ_TENTHS_X} + 1023
  !define /math NA_REQ_TENTHS ${NA_REQ_TENTHS_R} / 1024
  !define /math NA_REQ_GB ${NA_REQ_TENTHS} / 10
  !define /math NA_REQ_DEC ${NA_REQ_TENTHS} % 10
  !define MUI_DIRECTORYPAGE_TEXT_TOP "$(naDirTop)"
!endif

!macro customWelcomePage
  !insertmacro MUI_PAGE_WELCOME
!macroend

!macro customUnWelcomePage
  !insertmacro MUI_UNPAGE_WELCOME
  UninstPage custom un.naDataPageCreate un.naDataPageLeave
!macroend

!macro customHeader
  !ifndef BUILD_UNINSTALLER
    LangString naDirTop ${LANG_INDONESIAN} "NotulAgentic butuh sekitar ${NA_REQ_GB},${NA_REQ_DEC} GB ruang kosong. Pakai folder di bawah atau pilih folder lain."
    LangString naDirTop ${LANG_ENGLISH} "NotulAgentic needs about ${NA_REQ_GB}.${NA_REQ_DEC} GB of free space. Use the folder below or choose another one."
    LangString naNoSpace ${LANG_INDONESIAN} "Ruang kosong di drive $R1 tidak cukup. Butuh sekitar ${NA_REQ_GB},${NA_REQ_DEC} GB, tersedia $R2,$R3 GB. Kosongkan drive ini atau pilih drive lain."
    LangString naNoSpace ${LANG_ENGLISH} "Not enough free space on drive $R1. About ${NA_REQ_GB}.${NA_REQ_DEC} GB needed, $R2.$R3 GB available. Free up space or pick another drive."

    Var naLowSpace

    Function .onVerifyInstDir
      IfSilent naVerifyEnd
      StrCpy $naLowSpace ""
      Push $R0
      Push $R1
      Push $R2
      Push $R3
      FindWindow $R0 "#32770" "" $HWNDPARENT
      GetDlgItem $R1 $R0 1019
      ${If} $R1 <> 0
        GetDlgItem $R0 $R0 1006
        ${GetRoot} "$INSTDIR" $R1
        ClearErrors
        ${DriveSpace} "$R1\" "/D=F /S=M" $R2
        ${If} ${Errors}
        ${OrIf} $R2 >= ${NA_REQ_MB}
          SetCtlColors $R0 SYSCLR:8 transparent
          SendMessage $R0 ${WM_SETTEXT} 0 "STR:$(naDirTop)"
        ${Else}
          StrCpy $naLowSpace "1"
          IntOp $R2 $R2 * 10
          IntOp $R2 $R2 / 1024
          IntOp $R3 $R2 % 10
          IntOp $R2 $R2 / 10
          SetCtlColors $R0 C42B1C transparent
          SendMessage $R0 ${WM_SETTEXT} 0 "STR:$(naNoSpace)"
        ${EndIf}
        ShowWindow $R0 ${SW_HIDE}
        ShowWindow $R0 ${SW_SHOW}
      ${EndIf}
      Pop $R3
      Pop $R2
      Pop $R1
      Pop $R0
      StrCmp $naLowSpace "1" 0 naVerifyEnd
      Abort
      naVerifyEnd:
    FunctionEnd
  !else
    Var naDeleteData
    Var naDataCheckbox

    LangString naDataTitle ${LANG_INDONESIAN} "Data aplikasi"
    LangString naDataTitle ${LANG_ENGLISH} "Application data"
    LangString naDataSubtitle ${LANG_INDONESIAN} "Pilih apakah data NotulAgentic ikut dihapus."
    LangString naDataSubtitle ${LANG_ENGLISH} "Choose whether NotulAgentic data is removed too."
    LangString naDataInfo ${LANG_INDONESIAN} "Data aplikasi (riwayat ringkasan, pengaturan, provider, routine, dan workflow n8n) ada di folder instalasi:$\r$\n$INSTDIR\data$\r$\n$\r$\nBiarkan tidak dicentang kalau ingin memakainya lagi setelah memasang ulang di folder yang sama."
    LangString naDataInfo ${LANG_ENGLISH} "Application data (summary history, settings, providers, routines, and n8n workflows) lives in the install folder:$\r$\n$INSTDIR\data$\r$\n$\r$\nLeave this unchecked to keep it for a future reinstall into the same folder."
    LangString naDataCheck ${LANG_INDONESIAN} "Hapus juga data aplikasi NotulAgentic"
    LangString naDataCheck ${LANG_ENGLISH} "Also delete NotulAgentic application data"

    Function un.naDataPageCreate
      !insertmacro MUI_HEADER_TEXT "$(naDataTitle)" "$(naDataSubtitle)"
      nsDialogs::Create 1018
      Pop $0
      ${NSD_CreateLabel} 0 0 100% 64u "$(naDataInfo)"
      Pop $0
      ${NSD_CreateCheckbox} 0 72u 100% 12u "$(naDataCheck)"
      Pop $naDataCheckbox
      ${If} $naDeleteData == ${BST_CHECKED}
        ${NSD_Check} $naDataCheckbox
      ${EndIf}
      nsDialogs::Show
    FunctionEnd

    Function un.naDataPageLeave
      ${NSD_GetState} $naDataCheckbox $naDeleteData
    FunctionEnd
  !endif
!macroend

!macro customInstallMode
  StrCpy $isForceCurrentInstall "1"
!macroend

!macro customInstall
  CreateDirectory "$INSTDIR\data"
  !ifdef APP_INSTALLER_STORE_FILE
    Delete "$LOCALAPPDATA\${APP_INSTALLER_STORE_FILE}"
    ${StdUtils.GetParentPath} $R2 "$LOCALAPPDATA\${APP_INSTALLER_STORE_FILE}"
    RMDir $R2
  !endif
!macroend

!macro customUnInstall
  ${ifNot} ${isUpdated}
  ${andIf} $naDeleteData == ${BST_CHECKED}
    nsExec::Exec `"$SYSDIR\cmd.exe" /c rd /s /q "\\?\$INSTDIR\data"`
    Pop $R2
  ${endIf}
!macroend

!macro customRemoveFiles
  SetOutPath $TEMP
  FindFirst $R0 $R1 "$INSTDIR\*"
  ${DoWhile} $R1 != ""
    ${If} $R1 != "."
    ${AndIf} $R1 != ".."
    ${AndIf} $R1 != "data"
      ${If} ${FileExists} "$INSTDIR\$R1\*"
        nsExec::Exec `"$SYSDIR\cmd.exe" /c rd /s /q "\\?\$INSTDIR\$R1"`
        Pop $R2
      ${Else}
        Delete "$INSTDIR\$R1"
      ${EndIf}
    ${EndIf}
    FindNext $R0 $R1
  ${Loop}
  FindClose $R0
  RMDir "$INSTDIR"
!macroend
