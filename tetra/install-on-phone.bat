@echo off
setlocal
cd /d "%~dp0"
title Tetra - install on phone
echo ============================================================
echo   TETRA  -  install on the phone over USB
echo ============================================================
echo.
for /f "usebackq delims=" %%v in (`node -p "require('./package.json').version"`) do set "VER=%%v"
set "APK=tetra-%VER%-debug.apk"

echo [1/4] Looking for the Android tools ...
call "%~dp0_env.bat"
if defined ENV_ERROR goto :nosdk
set "ADB=%SDK%\platform-tools\adb.exe"
if not exist "%ADB%" goto :noadb
echo       adb found - OK

echo [2/4] Looking for the phone ...
"%ADB%" start-server >nul 2>&1
"%ADB%" devices >"%TEMP%\tetra_adb.txt" 2>&1
findstr /e /c:"device" "%TEMP%\tetra_adb.txt" >nul
if errorlevel 1 goto :nophone
echo       phone connected - OK

echo [3/4] Building the app (skipped if already built) ...
if exist "%APK%" goto :built
call "%~dp0build.bat" nopause
:built
if not exist "%APK%" goto :nobuild

echo.
echo [4/4] Installing %APK% ...
"%ADB%" install -r "%APK%"
if errorlevel 1 goto :installfail
"%ADB%" shell am start -n com.glenn.tetra/.MainActivity >nul 2>&1
echo.
echo ============================================================
echo   Installed and opened. Turn the phone sideways - Tetra is landscape only.
echo ============================================================
goto :end

:nosdk
echo.
echo   No Android SDK found - install Android Studio and open it once.
goto :end
:noadb
echo.
echo   adb.exe is missing from the SDK. Open Android Studio, SDK Manager,
echo   SDK Tools tab, tick "Android SDK Platform-Tools", Apply.
goto :end
:nophone
echo.
echo   No phone found. On the phone:
echo     1. Settings - About phone - tap "Build number" 7 times
echo     2. Settings - System - Developer options - turn on "USB debugging"
echo     3. Plug in the cable, and tap ALLOW on the "Allow USB debugging?" prompt
echo        (if it says "unauthorized", unplug, plug in again and tap Allow)
echo   Then run install-on-phone.bat again.
echo   No cable? Copy %APK% to the phone yourself and open it there.
echo.
echo   What adb sees right now:
type "%TEMP%\tetra_adb.txt"
goto :end
:nobuild
echo.
echo   The build did not produce an APK - see build.bat's messages above.
goto :end
:installfail
echo.
echo   adb could not install it. If it says INSTALL_FAILED_UPDATE_INCOMPATIBLE,
echo   uninstall the old Tetra from the phone first and run this again.

:end
echo.
pause
endlocal
