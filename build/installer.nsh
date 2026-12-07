; ------------------------------------------------------------------
; YuanDJ 安装器自定义脚本
;
; 作用：安装时检测本机是否已经装过 YuanDJ / 原版 BxNcm DJ，
;       若检测到，把安装目录指向原目录做「原地替换」，避免装出第二份程序。
;
; 说明：
;   - 同产品升级本身会由安装器读取 HKCU\Software\{APP_GUID}\InstallLocation 自动定位
;   - 这里额外按「目录里有 YuanDJ.exe / BxNcm DJ.exe」来兜底检测（含旧版无记录的情况）
;   - 用户用 /D 指定目录时，一律尊重用户选择
; 用户数据（登录态 / 设置 / 歌单）不在安装器里处理：
;   同产品升级直接沿用 %APPDATA%\YuanDJ；从原版升级时程序首次启动会迁移登录态
; ------------------------------------------------------------------

!macro customInit
  SetRegView 64

  ; 用户显式指定目录 → 不检测
  ${StdUtils.GetParameter} $R9 "D" ""
  ${If} $R9 == ""
    StrCpy $R0 ""     ; 找到的 YuanDJ 目录
    StrCpy $R5 ""     ; 找到的旧版 BxNcm DJ 目录
    StrCpy $R1 0

    scan_loop:
      EnumRegKey $R2 HKCU "Software" $R1
      ${If} $R2 == ""
        Goto scan_done
      ${EndIf}
      ; 只看形如 GUID 的应用键（electron-builder 的安装记录）
      StrLen $R6 $R2
      ${If} $R6 == 36
        ReadRegStr $R4 HKCU "Software\$R2" "InstallLocation"
        ${If} $R4 != ""
          ${If} ${FileExists} "$R4\YuanDJ.exe"
            StrCpy $R0 "$R4"
          ${ElseIf} ${FileExists} "$R4\BxNcm DJ.exe"
            StrCpy $R5 "$R4"
          ${EndIf}
        ${EndIf}
      ${EndIf}
      IntOp $R1 $R1 + 1
      Goto scan_loop

    scan_done:
    ; 优先沿用已有的 YuanDJ 安装目录，其次才是原版 BxNcm DJ 的目录
    ${If} $R0 != ""
      StrCpy $INSTDIR "$R0"
      DetailPrint "检测到已有 YuanDJ 安装目录，将原地替换：$R0"
    ${ElseIf} $R5 != ""
      StrCpy $INSTDIR "$R5"
      DetailPrint "检测到原版 BxNcm DJ 安装目录，将安装到：$R5"
    ${EndIf}
  ${EndIf}
!macroend
