@echo off
setlocal
cd /d "%~dp0"
set "AUTO=%~1"
title Tetra - get Java
echo ============================================================
echo   TETRA  -  Java for the Android build
echo ============================================================
echo.
echo   Android's build tools only accept Java 17 to 23. This script puts a
echo   private copy of Temurin Java 21 in the project's .jdk folder.
echo   Nothing is installed in Windows; deleting .jdk removes it again.
echo.

for /d %%d in (".jdk\jdk*") do if exist "%%d\bin\java.exe" goto :already
if not exist ".jdk" mkdir ".jdk"
set "ZIP=%CD%\.jdk\jdk21.zip"
if exist "%ZIP%" del /q "%ZIP%"

echo [1/3] Downloading Temurin 21 (about 200 MB, one time) ...
where curl.exe >nul 2>&1
if errorlevel 1 goto :ps1
curl.exe -L --fail --retry 3 -o "%ZIP%" "https://api.adoptium.net/v3/binary/latest/21/ga/windows/x64/jdk/hotspot/normal/eclipse"
if not errorlevel 1 goto :unpack
echo       Adoptium failed - trying Microsoft's build ...
curl.exe -L --fail --retry 3 -o "%ZIP%" "https://aka.ms/download-jdk/microsoft-jdk-21-windows-x64.zip"
if not errorlevel 1 goto :unpack
:ps1
echo       Trying PowerShell download ...
powershell -NoProfile -Command "$ProgressPreference='SilentlyContinue'; try { Invoke-WebRequest -UseBasicParsing -Uri 'https://api.adoptium.net/v3/binary/latest/21/ga/windows/x64/jdk/hotspot/normal/eclipse' -OutFile '%ZIP%' } catch { Invoke-WebRequest -UseBasicParsing -Uri 'https://aka.ms/download-jdk/microsoft-jdk-21-windows-x64.zip' -OutFile '%ZIP%' }"
if not exist "%ZIP%" goto :downfail

:unpack
echo.
echo [2/3] Unpacking ...
tar -xf "%ZIP%" -C ".jdk"
if not errorlevel 1 goto :check
powershell -NoProfile -Command "Expand-Archive -Force -Path '%ZIP%' -DestinationPath '.jdk'"

:check
if exist "%ZIP%" del /q "%ZIP%"
for /d %%d in (".jdk\jdk*") do if exist "%%d\bin\java.exe" goto :done
goto :unpackfail

:already
echo   A private Java is already in .jdk - nothing to do.
goto :ok

:done
echo.
echo [3/3] Java 21 ready in .jdk - OK
:ok
echo.
if /i not "%AUTO%"=="/auto" pause
endlocal & exit /b 0

:downfail
echo.
echo   Could not download Java (no internet, or a firewall is blocking it).
echo   Check the connection and run setup-java.bat again.
if /i not "%AUTO%"=="/auto" pause
endlocal & exit /b 1

:unpackfail
echo.
echo   Java was downloaded but could not be unpacked into .jdk.
echo   Delete the .jdk folder and run setup-java.bat again.
if /i not "%AUTO%"=="/auto" pause
endlocal & exit /b 1
