@echo off
setlocal
cd /d "%~dp0"
title Tetra - open in Android Studio
echo Copying the app into the Android project, then opening Android Studio ...
call npx cap sync android
call npx cap open android
echo.
echo   Note: Android Studio's own Run button uses its Gradle JDK setting
echo   (Settings - Build Tools - Gradle), not the JDK this project fetched.
pause
endlocal
