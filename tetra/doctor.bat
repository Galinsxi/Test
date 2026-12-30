@echo off
setlocal
cd /d "%~dp0"
title Tetra - doctor
set "BAD=0"
echo ============================================================
echo   TETRA  -  doctor        (send a screenshot of this window)
echo ============================================================
echo   Folder: %CD%
echo.

echo [Node.js]
where node >nul 2>&1
if errorlevel 1 goto :d_nonode
for /f "delims=" %%a in ('node -v') do echo   node %%a
goto :d_npm
:d_nonode
echo   NOT FOUND  - run install.bat
set "BAD=1"

:d_npm
echo.
echo [Packages]
if exist "node_modules\@capacitor\android\package.json" echo   Capacitor: OK
if not exist "node_modules\@capacitor\android\package.json" echo   Capacitor: MISSING - run install.bat
if not exist "node_modules\@capacitor\android\package.json" set "BAD=1"
if exist "node_modules\electron\dist\electron.exe" echo   Electron:  OK
if not exist "node_modules\electron\dist\electron.exe" echo   Electron:  MISSING - run install.bat

echo.
echo [Java - every JVM found. Android needs 17 to 23]
for /d %%d in (".jdk\jdk*") do call :showjdk "%%~fd"
call :showjdk "%ProgramFiles%\Android\Android Studio\jbr"
call :showjdk "%LOCALAPPDATA%\Programs\Android Studio\jbr"
call :showjdk "%JAVA_HOME%"
for /d %%d in ("%ProgramFiles%\Eclipse Adoptium\jdk*") do call :showjdk "%%d"
for /d %%d in ("%ProgramFiles%\Java\jdk*") do call :showjdk "%%d"
for /d %%d in ("%ProgramFiles%\Microsoft\jdk*") do call :showjdk "%%d"
for /d %%d in ("%ProgramFiles%\Amazon Corretto\jdk*") do call :showjdk "%%d"
for /d %%d in ("%ProgramFiles%\Zulu\zulu*") do call :showjdk "%%d"
echo   JAVA_HOME variable: %JAVA_HOME%

call "%~dp0_env.bat"
if defined NEED_JDK echo   -^> none usable: build.bat will download Java 21 into .jdk by itself
if not defined NEED_JDK echo   -^> build will use Java %JAVA_FOUND% at %JAVA_HOME%

echo.
echo [Android SDK]
if defined ENV_ERROR goto :d_nosdk
echo   SDK:          %SDK%
if exist "%SDK%\platform-tools\adb.exe" echo   adb:          OK
if not exist "%SDK%\platform-tools\adb.exe" echo   adb:          MISSING (SDK Manager - Platform-Tools)
if exist "%SDK%\platforms\android-35" echo   platform 35:  OK
if not exist "%SDK%\platforms\android-35" echo   platform 35:  not yet - Gradle downloads it on the first build
if exist "%SDK%\licenses\android-sdk-license" echo   licences:     accepted
if not exist "%SDK%\licenses\android-sdk-license" echo   licences:     NOT accepted - build.bat tries to accept them, else open Android Studio once
goto :d_proj
:d_nosdk
echo   NOT FOUND. Looked in ANDROID_HOME, %LOCALAPPDATA%\Android\Sdk, C:\Android\Sdk
echo   Install Android Studio and open it once.
set "BAD=1"

:d_proj
echo.
echo [Project files]
for %%f in (android\gradlew.bat android\gradle\wrapper\gradle-wrapper.jar android\app\src\main\AndroidManifest.xml www\index.html capacitor.config.json) do call :chk "%%f"

echo.
echo [Phone over USB]
if defined ENV_ERROR goto :d_verdict
if not exist "%SDK%\platform-tools\adb.exe" goto :d_verdict
"%SDK%\platform-tools\adb.exe" devices
echo   (a line ending in "device" means it is ready; "unauthorized" = tap Allow on the phone)

:d_verdict
echo.
echo ============================================================
if "%BAD%"=="0" echo   VERDICT: ready - run.bat for the desktop, build.bat for the APK
if not "%BAD%"=="0" echo   VERDICT: problems above - fix those, then run doctor.bat again
echo ============================================================
echo.
pause
endlocal
goto :eof

:showjdk
if "%~1"=="" goto :eof
if not exist "%~1\bin\java.exe" goto :eof
set "JV="
set "JMAJ="
"%~1\bin\java.exe" -version >"%TEMP%\tetra_jv1.txt" 2>&1
findstr /c:" version " "%TEMP%\tetra_jv1.txt" >"%TEMP%\tetra_jv2.txt"
for /f "usebackq tokens=3" %%v in ("%TEMP%\tetra_jv2.txt") do set "JV=%%~v"
for /f "tokens=1 delims=._-" %%m in ("%JV%") do set "JMAJ=%%m"
if "%JMAJ%"=="" echo   [ ???? ]  %~1
if "%JMAJ%"=="" goto :eof
if %JMAJ% LSS 17 echo   [TOO OLD ]  Java %JV%   %~1
if %JMAJ% LSS 17 goto :eof
if %JMAJ% GTR 23 echo   [TOO NEW ]  Java %JV%   %~1
if %JMAJ% GTR 23 goto :eof
echo   [ USABLE ]  Java %JV%   %~1
goto :eof

:chk
if exist %1 echo   OK       %~1
if not exist %1 echo   MISSING  %~1
if not exist %1 set "BAD=1"
goto :eof
