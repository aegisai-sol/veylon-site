@echo off
rem Veylon v2.0.0 one-click installer for Windows 10 / 11 (64-bit).
rem Double-click this file. It downloads the official install.ps1 over HTTPS, which downloads the Windows ZIP,
rem verifies its SHA-256 against SHA256SUMS.txt, installs to %LOCALAPPDATA%\Veylon\app, prepares the mainnet node
rem and creates 3 desktop apps: Veylon Node, Veylon Miner, Veylon Wallet (native windows, no browser).
setlocal
title Veylon installer
echo ================================================================
echo   Veylon v2.0.0 (Mainnet) - one-click installer
echo ================================================================
set "VEYLON_PS1=%TEMP%\veylon-install-%RANDOM%%RANDOM%.ps1"
powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "$ErrorActionPreference='Stop'; [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12; $ProgressPreference='SilentlyContinue'; Invoke-WebRequest -UseBasicParsing -Uri 'https://aegisai-sol.github.io/veylon-site/install.ps1' -OutFile $env:VEYLON_PS1"
if errorlevel 1 goto fail
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%VEYLON_PS1%" %*
if errorlevel 1 goto fail
del /q "%VEYLON_PS1%" >nul 2>&1
echo.
echo Done. Use the Veylon Node, Veylon Miner and Veylon Wallet icons on your desktop.
ping -n 8 127.0.0.1 >nul
exit /b 0
:fail
del /q "%VEYLON_PS1%" >nul 2>&1
echo.
echo ERROR: installation failed (see the message above). Nothing was started.
pause
exit /b 1
