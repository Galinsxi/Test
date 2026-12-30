@echo off
setlocal
cd /d "%~dp0"
set "NOPAUSE=%~1"
title Tetra - install
echo ============================================================
echo   TETRA  -  install (simulator + Android tools)
echo ============================================================
echo.

echo [1/4] Checking Node.js ...
where node >nul 2>&1
if errorlevel 1 goto :nonode
for /f "tokens=1 delims=." %%a in ('node -v') do set "NV=%%a"
set "NV=%NV:v=%"
if %NV% LSS 18 goto :oldnode
echo       Node.js v%NV% found - OK
echo.

echo [2/4] Installing packages (first time downloads Electron, ~100 MB) ...
call npm install --no-audit --no-fund
if errorlevel 1 goto :npmfail
echo.

echo [3/4] Checking the Electron program ...
if exist "node_modules\electron\dist\electron.exe" goto :haveelectron
echo       Electron program missing - downloading it now ...
node "node_modules\electron\install.js"
if exist "node_modules\electron\dist\electron.exe" goto :haveelectron
echo       Direct download failed - retrying through the mirror ...
set "ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/"
node "node_modules\electron\install.js"
if exist "node_modules\electron\dist\electron.exe" goto :haveelectron
goto :electronfail

:haveelectron
echo       Electron ready - OK
echo.
echo [4/4] Checking app files ...
if not exist "www\index.html" goto :nowww
echo       www\index.html found - OK
echo.
echo ============================================================
echo   DONE.  run.bat        = desktop phone simulator
echo          build.bat      = make the Android APK
echo ============================================================
goto :end

:nonode
echo.
echo   Node.js is not installed.
where winget >nul 2>&1
if errorlevel 1 goto :nonodemanual
echo   Installing Node.js LTS with winget ...
winget install -e --id OpenJS.NodeJS.LTS --accept-source-agreements --accept-package-agreements
echo.
echo   Node.js installed. CLOSE this window and double-click install.bat again
echo   (Windows needs a fresh window to see Node.js).
goto :end
:nonodemanual
echo   Get the LTS installer from https://nodejs.org , install it,
echo   then double-click install.bat again.
start "" "https://nodejs.org/en/download"
goto :end

:oldnode
echo.
echo   Node.js v%NV% is too old - Tetra needs v18 or newer.
echo   Install the current LTS from https://nodejs.org and run install.bat again.
start "" "https://nodejs.org/en/download"
goto :end

:npmfail
echo.
echo   npm install failed. Check the internet connection, then run install.bat again.
echo   If it keeps failing, run clean.bat first, then install.bat.
goto :end

:electronfail
echo.
echo   Could not download the Electron program (GitHub and the mirror both failed).
echo   Check the internet connection / firewall, then run install.bat again.
goto :end

:nowww
echo.
echo   www\index.html is missing - the zip was not fully extracted.
echo   Extract the whole tetra zip again, then run install.bat.
goto :end

:end
echo.
if /i not "%NOPAUSE%"=="nopause" pause
endlocal
