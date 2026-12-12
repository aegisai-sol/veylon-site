# Veylon v2.0.0 one-command installer for Windows 10 / 11 (64-bit).
# Windows PowerShell 5.1 or PowerShell 7.
#
#   irm https://aegisai-sol.github.io/veylon-site/install.ps1 | iex
#
# Options (when saved as a file):  .\install.ps1 -NoStart [-Mine]
# Installs to %LOCALAPPDATA%\Veylon\app and creates 3 desktop apps: Veylon Node, Veylon Miner, Veylon Wallet (no browser).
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

  # Remove launchers from older v2.0.0 packages (they opened the browser).
  foreach ($old in @('veylon-launch.cmd', 'Start-Veylon-Mainnet.bat')) { Remove-Item -Force -ErrorAction SilentlyContinue (Join-Path $App $old) }
  $Ps = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
  $Desktop = [Environment]::GetFolderPath("Desktop")
  $Menu = Join-Path ([Environment]::GetFolderPath("Programs")) "Veylon"
  New-Item -ItemType Directory -Force -Path $Menu | Out-Null
  $Wsh = New-Object -ComObject WScript.Shell
  $Apps = @(
    @{ Name = "Veylon Node"; Script = "veylon-node-gui.ps1"; Desc = "Veylon mainnet full node (desktop app)" },
    @{ Name = "Veylon Miner"; Script = "veylon-miner-gui.ps1"; Desc = "Veylon CPU miner (desktop app)" },
    @{ Name = "Veylon Wallet"; Script = "veylon-wallet-gui.ps1"; Desc = "Veylon post-quantum wallet (desktop app)" }
  )
  foreach ($a in $Apps) {
    foreach ($dir in @($Desktop, $Menu)) {
      try {
        $Lnk = $Wsh.CreateShortcut((Join-Path $dir ($a.Name + ".lnk")))
        $Lnk.TargetPath = $Ps
        $Lnk.Arguments = '-NoProfile -ExecutionPolicy Bypass -STA -WindowStyle Hidden -File "' + (Join-Path $App ("gui\" + $a.Script)) + '"'
        $Lnk.WorkingDirectory = $App
        $Lnk.Description = $a.Desc
        $Lnk.WindowStyle = 7
        $Lnk.IconLocation = (Join-Path $App "gui\veylon.ico") + ",0"
        $Lnk.Save()
      } catch { Say "Could not create shortcut $($a.Name) in $dir ($($_.Exception.Message))" }
    }
  }
  foreach ($stale in @("Veylon Mainnet.lnk")) { Remove-Item -Force -ErrorAction SilentlyContinue (Join-Path $Desktop $stale) }
  Say "Desktop + Start menu shortcuts: Veylon Node, Veylon Miner, Veylon Wallet"

  $Ver = (& (Join-Path $App "veylon-node.exe") --version) -join " "
  Say "Installed $Ver into $App"

  if (-not (Test-Path (Join-Path $Data "node.toml"))) {
    & (Join-Path $App "veylon-node.exe") init --network mainnet --yes --dir $Data --rpc 127.0.0.1:9545 --web-root (Join-Path $App "web") | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "Mainnet node setup failed." }
    Say "Mainnet node folder ready: $Data (wallet.key there is SECRET: back it up)"
  } else { Say "Existing mainnet node folder kept: $Data" }

  if ($NoStart) {
    Say "Done. Open Veylon Node, Veylon Miner or Veylon Wallet from your desktop."
  } else {
    $gui = if ($Mine) { "veylon-miner-gui.ps1" } else { "veylon-node-gui.ps1" }
    Start-Process -FilePath $Ps -ArgumentList @("-NoProfile", "-ExecutionPolicy", "Bypass", "-STA", "-WindowStyle", "Hidden", "-File", ('"' + (Join-Path $App ("gui\" + $gui)) + '"')) -WorkingDirectory $App
    Say "Veylon is starting. Next time use the Veylon Node / Miner / Wallet shortcuts on your desktop."
  }
} finally {
  Remove-Item -Recurse -Force $Tmp -ErrorAction SilentlyContinue
}
