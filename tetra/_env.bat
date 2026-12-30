@echo off
rem ============================================================
rem  Shared toolchain detection. Not run directly - other scripts CALL it.
rem  Sets (for the caller):  SDK, ANDROID_HOME, JAVA_HOME, JAVA_FOUND
rem  Sets ENV_ERROR=sdk  if no Android SDK was found
rem  Sets NEED_JDK=1     if no Java 17-23 was found (setup-java.bat fixes it)
rem  The caller must have used SETLOCAL so nothing leaks into Windows.
rem ============================================================
set "ENV_ERROR="
set "NEED_JDK="
set "SDK="
set "JAVA_FOUND="

rem ---- Android SDK ----
call :trysdk "%ANDROID_HOME%"
call :trysdk "%ANDROID_SDK_ROOT%"
call :trysdk "%LOCALAPPDATA%\Android\Sdk"
call :trysdk "%USERPROFILE%\AppData\Local\Android\Sdk"
call :trysdk "C:\Android\Sdk"
if not defined SDK set "ENV_ERROR=sdk"
if defined SDK set "ANDROID_HOME=%SDK%"
if defined SDK set "ANDROID_SDK_ROOT=%SDK%"

rem ---- Java: must be 17..23 (Gradle 8.11 + AGP 8.7). Both ends bounded. ----
for /d %%d in ("%~dp0.jdk\jdk*") do call :tryjdk "%%d"
call :tryjdk "%ProgramFiles%\Android\Android Studio\jbr"
call :tryjdk "%LOCALAPPDATA%\Programs\Android Studio\jbr"
call :tryjdk "%JAVA_HOME%"
for /d %%d in ("%ProgramFiles%\Eclipse Adoptium\jdk*") do call :tryjdk "%%d"
for /d %%d in ("%ProgramFiles%\Java\jdk*") do call :tryjdk "%%d"
for /d %%d in ("%ProgramFiles%\Microsoft\jdk*") do call :tryjdk "%%d"
for /d %%d in ("%ProgramFiles%\Amazon Corretto\jdk*") do call :tryjdk "%%d"
for /d %%d in ("%ProgramFiles%\Zulu\zulu*") do call :tryjdk "%%d"
if not defined JAVA_FOUND set "NEED_JDK=1"
goto :eof

:trysdk
if defined SDK goto :eof
if "%~1"=="" goto :eof
if exist "%~1\platform-tools\adb.exe" set "SDK=%~1"
if defined SDK goto :eof
if exist "%~1\platforms" set "SDK=%~1"
goto :eof

:tryjdk
if defined JAVA_FOUND goto :eof
if "%~1"=="" goto :eof
if not exist "%~1\bin\java.exe" goto :eof
set "JV="
set "JMAJ="
"%~1\bin\java.exe" -version >"%TEMP%\tetra_jv1.txt" 2>&1
findstr /c:" version " "%TEMP%\tetra_jv1.txt" >"%TEMP%\tetra_jv2.txt"
for /f "usebackq tokens=3" %%v in ("%TEMP%\tetra_jv2.txt") do set "JV=%%~v"
if not defined JV goto :eof
for /f "tokens=1 delims=._-" %%m in ("%JV%") do set "JMAJ=%%m"
if not defined JMAJ goto :eof
if %JMAJ% LSS 17 goto :eof
if %JMAJ% GTR 23 goto :eof
set "JAVA_HOME=%~1"
set "JAVA_FOUND=%JMAJ%"
goto :eof
