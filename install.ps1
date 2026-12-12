# Veylon v2.0.0 one-command installer for Windows 10 / 11 (64-bit).
# Windows PowerShell 5.1 or PowerShell 7.
#
#   irm https://aegisai-sol.github.io/veylon-site/install.ps1 | iex
#
# Options (when saved as a file):  .\install.ps1 -NoStart [-Mine]
# When run through "irm | iex", set $env:VEYLON_NO_START = "1" to install without starting,
# or $env:VEYLON_MINE = "1" to start in mining mode.
# The download is always checked against SHA256SUMS.txt automatically (Get-FileHash).
param(
  [switch]$NoStart,
  [switch]$Mine
)
$ErrorActionPreference = "Stop"
[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12

$Version = "2.0.0"
$File = "veylon-$Version-windows-x86_64.zip"
$Base = if ($env:VEYLON_BASE_URL) { $env:VEYLON_BASE_URL.TrimEnd("/") } else { "https://aegisai-sol.github.io/veylon-site/downloads" }
if ($env:VEYLON_NO_START -eq "1") { $NoStart = $true }
if ($env:VEYLON_MINE -eq "1") { $Mine = $true }

function Say($m) { Write-Host "[veylon] $m" }

if (-not [Environment]::Is64BitOperatingSystem) { throw "Veylon $Version for Windows is published for 64-bit Windows only." }

$Tmp = Join-Path $env:TEMP ("veylon-install-" + [guid]::NewGuid().ToString("N"))
New-Item -ItemType Directory -Path $Tmp | Out-Null
try {
  Say "Veylon $Version (mainnet) installer"
  Say "Downloading $File ..."
  $ProgressPreference = "SilentlyContinue"
  Invoke-WebRequest -UseBasicParsing -Uri "$Base/$File" -OutFile (Join-Path $Tmp $File)
  Invoke-WebRequest -UseBasicParsing -Uri "$Base/SHA256SUMS.txt" -OutFile (Join-Path $Tmp "SHA256SUMS.txt")

  $Want = $null
  foreach ($line in Get-Content (Join-Path $Tmp "SHA256SUMS.txt")) {
    $parts = ($line.Trim() -split "\s+", 2)
    if ($parts.Count -eq 2 -and $parts[1].TrimStart("*").Trim() -eq $File) { $Want = $parts[0].ToLower(); break }
  }
  if (-not $Want) { throw "SHA256SUMS.txt has no entry for $File. Aborting." }
  $Have = (Get-FileHash -Algorithm SHA256 -Path (Join-Path $Tmp $File)).Hash.ToLower()
  if ($Want -ne $Have) { throw "SHA-256 CHECKSUM MISMATCH for $File (expected $Want, got $Have). Nothing was installed." }
  Say "SHA-256 verified: $Have"

  $Stage = Join-Path $Tmp "x"
  Expand-Archive -Path (Join-Path $Tmp $File) -DestinationPath $Stage -Force
  $Src = Join-Path $Stage "veylon-$Version-windows-x86_64"
  if (-not (Test-Path (Join-Path $Src "veylon-node.exe"))) { throw "Unexpected archive layout." }

  $App = Join-Path $env:LOCALAPPDATA "Veylon\app"
  $Data = Join-Path $env:LOCALAPPDATA "Veylon\mainnet"
  New-Item -ItemType Directory -Force -Path $App | Out-Null
  Get-ChildItem -Path $Src -Force | ForEach-Object {
    $dest = Join-Path $App $_.Name
    if ($_.PSIsContainer -and (Test-Path $dest)) { Remove-Item -Recurse -Force $dest }
    Copy-Item -Path $_.FullName -Destination $App -Recurse -Force
  }
  try { Get-ChildItem -Path $App -Recurse -File | Unblock-File -ErrorAction SilentlyContinue } catch { }

  # Mainnet launcher. The bundled Start-Veylon-*.bat files set up testnet v2, so this launcher runs mainnet.
  $Launcher = Join-Path $App "Start-Veylon-Mainnet.bat"
  $bat = @"
@echo off
rem Veylon mainnet launcher (created by install.ps1). Usage: Start-Veylon-Mainnet.bat [start|mine]
setlocal
set "APP=%~dp0"
set "DATA=%LOCALAPPDATA%\Veylon\mainnet"
set "RPC=127.0.0.1:9545"
set "MODE=%~1"
if "%MODE%"=="" set "MODE=start"
title Veylon mainnet
echo ================================================================
echo   Veylon mainnet v$Version  (real value)
echo   shielded, EVM and bridges are enabled WITHOUT an external audit
echo ================================================================
if not exist "%DATA%\node.toml" (
  echo First run: preparing your mainnet node in %DATA% ...
  "%APP%veylon-node.exe" init --network mainnet --yes --dir "%DATA%" --rpc %RPC% --web-root "%APP%web"
  if errorlevel 1 goto fail
)
"%APP%veylon-node.exe" status --rpc %RPC% >nul 2>&1
if not errorlevel 1 goto up
if /i "%MODE%"=="mine" (
  start "Veylon Mainnet Node - keep this window open" /min "%APP%veylon-node.exe" mine --dir "%DATA%" --threads 2
) else (
  start "Veylon Mainnet Node - keep this window open" /min "%APP%veylon-node.exe" start --dir "%DATA%"
)
set /a N=0
:wait
set /a N+=1
"%APP%veylon-node.exe" status --rpc %RPC% >nul 2>&1
if not errorlevel 1 goto up
if %N% GEQ 90 goto nostart
ping -n 2 127.0.0.1 >nul
goto wait
:up
echo Veylon mainnet node is running. Opening the wallet at http://%RPC%/wallet/
if not "%VEYLON_NO_BROWSER%"=="1" start "" "http://%RPC%/wallet/"
ping -n 6 127.0.0.1 >nul
exit /b 0
:nostart
echo ERROR: the node did not answer within 90 seconds. Look at the "Veylon Mainnet Node" window.
:fail
echo.
pause
exit /b 1
"@
  [IO.File]::WriteAllText($Launcher, ($bat -replace "(?<!`r)`n", "`r`n"), [Text.Encoding]::ASCII)

  # Desktop shortcut
  try {
    $Desktop = [Environment]::GetFolderPath("Desktop")
    $Wsh = New-Object -ComObject WScript.Shell
    $Lnk = $Wsh.CreateShortcut((Join-Path $Desktop "Veylon Mainnet.lnk"))
    $Lnk.TargetPath = $Launcher
    $Lnk.WorkingDirectory = $App
    $Lnk.Description = "Start the Veylon mainnet node and open the wallet"
    $Lnk.IconLocation = (Join-Path $App "veylon-node.exe") + ",0"
    $Lnk.Save()
    Say "Desktop shortcut created: Veylon Mainnet"
  } catch { Say "Could not create the desktop shortcut ($($_.Exception.Message)). Start with $Launcher" }

  $Ver = (& (Join-Path $App "veylon-node.exe") --version) -join " "
  Say "Installed $Ver into $App"

  if (-not (Test-Path (Join-Path $Data "node.toml"))) {
    & (Join-Path $App "veylon-node.exe") init --network mainnet --yes --dir $Data --rpc 127.0.0.1:9545 --web-root (Join-Path $App "web") | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "Mainnet node setup failed." }
    Say "Mainnet node folder ready: $Data (wallet.key there is SECRET: back it up)"
  } else { Say "Existing mainnet node folder kept: $Data" }

  if ($NoStart) {
    Say "Start the node with: `"$Launcher`""
  } else {
    $arg = if ($Mine) { "mine" } else { "start" }
    Start-Process -FilePath $Launcher -ArgumentList $arg -WorkingDirectory $App
    Say "Veylon is starting. Use the 'Veylon Mainnet' desktop shortcut next time."
  }
} finally {
  Remove-Item -Recurse -Force $Tmp -ErrorAction SilentlyContinue
}
