@echo off
setlocal
cd /d "%~dp0"
title Tetra - stop Gradle
echo Stopping Gradle background processes ...
call "%~dp0_env.bat"
if exist "android\gradlew.bat" call "android\gradlew.bat" "-Dorg.gradle.java.home=%JAVA_HOME%" --stop -p android
powershell -NoProfile -Command "Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like '*GradleDaemon*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }"
echo Done. Run build.bat again.
pause
endlocal
