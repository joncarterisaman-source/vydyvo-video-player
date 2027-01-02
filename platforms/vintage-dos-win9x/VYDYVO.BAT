@ECHO OFF
REM VYDYVO.BAT - Vydyvo v1.6.0 Launcher for MS-DOS, FreeDOS, Win95/98/ME/NT4/2000/XP
REM 8.3 filename compatible with COMMAND.COM and CMD.EXE

IF "%1"=="" GOTO USAGE
IF "%1"=="/?" GOTO USAGE
IF "%1"=="-h" GOTO USAGE
IF "%1"=="--help" GOTO USAGE

SET VYDYVO_FILE=%1

REM 1. Try classic DOS / Win9x / XP players in current dir or PATH
FOR %%P IN (MPLAYER.EXE MPXPLAY.EXE QV.EXE VLC.EXE MPC-HC.EXE WMPLAYER.EXE WINAMP.EXE) DO (
  IF EXIST %%P GOTO RUN_LOCAL_%%P
)

REM Check common Windows 98/2000/XP install paths
IF EXIST "C:\Program Files\VideoLAN\VLC\vlc.exe" (
  "C:\Program Files\VideoLAN\VLC\vlc.exe" "%VYDYVO_FILE%"
  GOTO END
)
IF EXIST "C:\Program Files\MPC-HC\mpc-hc.exe" (
  "C:\Program Files\MPC-HC\mpc-hc.exe" "%VYDYVO_FILE%"
  GOTO END
)
IF EXIST "C:\Program Files\Winamp\winamp.exe" (
  "C:\Program Files\Winamp\winamp.exe" "%VYDYVO_FILE%"
  GOTO END
)
IF EXIST "C:\Program Files\Windows Media Player\wmplayer.exe" (
  "C:\Program Files\Windows Media Player\wmplayer.exe" "%VYDYVO_FILE%"
  GOTO END
)
IF EXIST "C:\Program Files\Windows Media Player\mplayer2.exe" (
  "C:\Program Files\Windows Media Player\mplayer2.exe" "%VYDYVO_FILE%"
  GOTO END
)
IF EXIST "C:\ARACHNE\ARACHNE.BAT" (
  CALL C:\ARACHNE\ARACHNE.BAT "%VYDYVO_FILE%"
  GOTO END
)

REM Fallback: try invoking MPLAYER or MPXPLAY from DOS PATH directly
MPLAYER.EXE %1
IF NOT ERRORLEVEL 9009 GOTO END
MPXPLAY.EXE %1
IF NOT ERRORLEVEL 9009 GOTO END
QV.EXE %1
IF NOT ERRORLEVEL 9009 GOTO END

ECHO.
ECHO [VYDYVO v1.6.0] No local DOS/Win9x player found in PATH.
ECHO Install MPlayer, MPXPLAY, QuickView (QV), VLC, MPC-HC, or Winamp,
ECHO OR connect via LAN to a modern PC running:
ECHO   vydyvo --lan --port 41731
ECHO Then open http://^<LAN-IP^>:41731/retro/ in Arachne, IE 4-8, or Netscape!
GOTO END

:RUN_LOCAL_MPLAYER.EXE
MPLAYER.EXE %1
GOTO END

:RUN_LOCAL_MPXPLAY.EXE
MPXPLAY.EXE %1
GOTO END

:RUN_LOCAL_QV.EXE
QV.EXE %1
GOTO END

:RUN_LOCAL_VLC.EXE
VLC.EXE %1
GOTO END

:RUN_LOCAL_MPC-HC.EXE
MPC-HC.EXE %1
GOTO END

:RUN_LOCAL_WMPLAYER.EXE
WMPLAYER.EXE %1
GOTO END

:RUN_LOCAL_WINAMP.EXE
WINAMP.EXE %1
GOTO END

:USAGE
ECHO =====================================================================
ECHO  VYDYVO v1.6.0 - Ukrainian Media Player (MS-DOS / FreeDOS / Win9x-XP)
ECHO =====================================================================
ECHO  Usage:
ECHO    VYDYVO.BAT ^<video_or_audio_file_or_URL^>
ECHO.
ECHO  Auto-detects: MPLAYER, MPXPLAY, QV, VLC, MPC-HC, WMPLAYER, WINAMP,
ECHO                and DOS Arachne web browser.
ECHO.
ECHO  LAN Retro Mode (from any modern PC/NAS on your network):
ECHO    1. Run: vydyvo --lan --port 41731
ECHO    2. Open: http://^<LAN-IP^>:41731/retro/  (HTML 3.2, 0 JS, M3U/PLS)
ECHO       or:   http://^<LAN-IP^>:41731/legacy/ (IE 9-11 / Windows 7-XP)
ECHO =====================================================================

:END
SET VYDYVO_FILE=
