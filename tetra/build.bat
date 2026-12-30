@echo off
setlocal
cd /d "%~dp0"
set "NOPAUSE=%~1"
title Tetra - build APK
echo ============================================================
echo   TETRA  -  build the Android APK (debug)
echo ============================================================
echo   First build takes 3-5 minutes (Gradle downloads itself).
echo   Later builds take 10-30 seconds. It is not frozen.
echo.

echo [1/6] Node.js ...
where node >nul 2>&1
if errorlevel 1 goto :nonode
echo       found - OK

echo [2/6] Packages ...
if exist "node_modules\@capacitor\android\package.json" goto :pkgok
echo       installing (one time) ...
call npm install --no-audit --no-fund
if errorlevel 1 goto :npmfail
:pkgok
echo       OK

echo [3/6] Java and Android SDK ...
call "%~dp0_env.bat"
if defined NEED_JDK goto :getjava
:javaok
if defined ENV_ERROR goto :nosdk
echo       Java %JAVA_FOUND%  at %JAVA_HOME%
echo       SDK        at %SDK%
goto :sdkdone
:getjava
echo       No Java 17-23 found - fetching a private copy ...
call "%~dp0setup-java.bat" /auto
if errorlevel 1 goto :javafail
call "%~dp0_env.bat"
if defined NEED_JDK goto :javafail
goto :javaok
:sdkdone

echo [4/6] Telling Gradle where the SDK is, checking licences ...
set "SDKP=%SDK:\=\\%"
set "SDKP=%SDKP::=\:%"
>"android\local.properties" echo sdk.dir=%SDKP%
if exist "%SDK%\licenses\android-sdk-license" goto :licok
if not exist "%SDK%\cmdline-tools\latest\bin\sdkmanager.bat" goto :licskip
echo       accepting Android SDK licences automatically ...
set "YES=%TEMP%\tetra_yes.txt"
if exist "%YES%" del /q "%YES%"
for /l %%i in (1,1,40) do >>"%YES%" echo y
call "%SDK%\cmdline-tools\latest\bin\sdkmanager.bat" --licenses <"%YES%" >nul 2>&1
del /q "%YES%"
goto :licok
:licskip
echo       (could not check licences - Gradle will say if one is missing)
:licok
echo       OK

echo [5/6] Copying the app into the Android project ...
call npx cap sync android
if errorlevel 1 goto :syncfail

echo.
echo [6/6] Compiling with Gradle ...
echo.
pushd "android"
call gradlew.bat "-Dorg.gradle.java.home=%JAVA_HOME%" assembleDebug --console=plain
set "GRC=%ERRORLEVEL%"
popd
if not "%GRC%"=="0" goto :gradlefail

if not exist "android\app\build\outputs\apk\debug\app-debug.apk" goto :noapk
for /f "usebackq delims=" %%v in (`node -p "require('./package.json').version"`) do set "VER=%%v"
set "OUT=tetra-%VER%-debug.apk"
copy /y "android\app\build\outputs\apk\debug\app-debug.apk" "%OUT%" >nul
echo.
echo ============================================================
echo   DONE.   %OUT%   is in this folder.
echo.
echo   Easiest: plug the phone in with USB debugging on and run
echo   install-on-phone.bat   - or copy the .apk to the phone and open it.
echo ============================================================
goto :end

:nonode
echo.
echo   Node.js is missing. Run install.bat first - it installs it.
goto :end
:npmfail
echo.
echo   npm install failed. Check the internet connection and run build.bat again.
goto :end
:nosdk
echo.
echo   No Android SDK found.
echo   Install Android Studio (https://developer.android.com/studio), OPEN IT ONCE
echo   so it downloads the SDK, then run build.bat again.
echo   (doctor.bat shows exactly what was searched.)
start "" "https://developer.android.com/studio"
goto :end
:javafail
echo.
echo   Could not get a usable Java. Check the internet connection and run
echo   build.bat again, or run doctor.bat and send a screenshot.
goto :end
:syncfail
echo.
echo   Copying the app into the Android project failed (see above).
echo   Run clean.bat, then install.bat, then build.bat.
goto :end
:noapk
echo.
echo   Gradle finished but no APK was produced. Run doctor.bat and send a screenshot.
goto :end
:gradlefail
echo.
echo ============================================================
echo   BUILD FAILED (Gradle exit code %GRC%). Scroll up to the first
echo   line that says  What went wrong  and match it here:
echo ============================================================
echo   "requires at least JVM runtime" / "class file major version"
echo        wrong Java. Delete the .jdk folder and run build.bat again.
echo   "minSdkVersion N cannot be smaller than version M" (manifest merger)
echo        a plugin needs a newer Android: raise minSdkVersion in
echo        android\variables.gradle to M. Do NOT use overrideLibrary.
echo   "Failed to install the following Android SDK packages ... licences"
echo        open Android Studio once, then SDK Manager, accept the licences.
echo   "Could not resolve ..." / "Could not GET"
echo        no internet or a firewall. Try again on another network.
echo   Anything else: run doctor.bat and send a screenshot of both windows.
echo   If it says a Gradle daemon is stuck, run stop-gradle.bat.
goto :end

:end
echo.
if /i not "%NOPAUSE%"=="nopause" pause
endlocal
