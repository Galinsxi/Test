@echo off
setlocal
cd /d "%~dp0"
title Tetra - browser preview
echo ============================================================
echo   TETRA  -  browser preview (no install needed)
echo ============================================================
echo.
if not exist "www\sim.html" goto :nowww
echo   Opening the phone simulator in your default browser ...
start "" "%~dp0www\sim.html"
echo   Tip: Chrome or Edge recommended. run.bat gives the real test bench.
goto :end
:nowww
echo   www\sim.html is missing - extract the whole zip again.
:end
echo.
pause
endlocal
