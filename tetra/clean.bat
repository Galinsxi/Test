@echo off
setlocal
cd /d "%~dp0"
title Tetra - clean
echo ============================================================
echo   TETRA  -  clean (removes downloaded and built files)
echo ============================================================
echo.
echo   Deletes: node_modules, Gradle build folders, built .apk files.
echo   Your settings and saved scales on the phone are NOT touched.
echo.
choice /c YN /m "  Clean now"
if errorlevel 2 goto :cancel
if exist "android\gradlew.bat" call "%~dp0_env.bat"
if exist "android\gradlew.bat" if defined JAVA_HOME call "android\gradlew.bat" "-Dorg.gradle.java.home=%JAVA_HOME%" --stop -p android >nul 2>&1
if exist "node_modules" rmdir /s /q "node_modules"
if exist "package-lock.json" del /q "package-lock.json"
if exist "android\.gradle" rmdir /s /q "android\.gradle"
if exist "android\build" rmdir /s /q "android\build"
if exist "android\app\build" rmdir /s /q "android\app\build"
if exist "android\local.properties" del /q "android\local.properties"
del /q "tetra-*.apk" >nul 2>&1
echo.
choice /c YN /m "  Also remove the private Java (.jdk, 200 MB)"
if errorlevel 2 goto :keepjdk
if exist ".jdk" rmdir /s /q ".jdk"
:keepjdk
echo.
echo   Clean. Double-click install.bat next.
goto :end
:cancel
echo.
echo   Cancelled - nothing deleted.
:end
echo.
pause
endlocal
