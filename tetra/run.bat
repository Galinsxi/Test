@echo off
setlocal
cd /d "%~dp0"
title Tetra - phone simulator
echo ============================================================
echo   TETRA  -  phone simulator
echo ============================================================
echo.
if exist "node_modules\electron\dist\electron.exe" goto :launch
echo   First run - installing first ...
echo.
call "%~dp0install.bat" nopause
if not exist "node_modules\electron\dist\electron.exe" goto :failed

:launch
echo   Starting Tetra. Keep this window open - errors show up here.
echo   Close the Tetra window to finish.
echo.
"node_modules\electron\dist\electron.exe" "%~dp0."
echo.
echo   Tetra closed.
goto :end

:failed
echo.
echo   Electron could not be installed - see the messages above,
echo   or run doctor.bat and send a screenshot.

:end
echo.
pause
endlocal
