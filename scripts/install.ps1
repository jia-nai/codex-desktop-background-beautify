param(
  [string]$CodexAppPath,
  [string]$ConfigPath
)

$ErrorActionPreference = 'Stop'

$ProjectRoot = Resolve-Path (Join-Path $PSScriptRoot '..')
$BuildRoot = Join-Path $ProjectRoot 'build'
$PatchedApp = Join-Path $BuildRoot 'Codex-patched-app'
$SourceAsar = Join-Path $BuildRoot 'app.asar.original'
$OutputAsar = Join-Path $BuildRoot 'app.asar.modified'
$DesktopShortcut = Join-Path ([Environment]::GetFolderPath('Desktop')) 'Codex.lnk'
$ShortcutBackup = Join-Path $ProjectRoot 'Codex.original-desktop-shortcut.lnk'
$LogPath = Join-Path $BuildRoot 'install.log'

function Find-CodexAppPath {
  $packages = Get-ChildItem -LiteralPath 'C:\Program Files\WindowsApps' -Directory -Filter 'OpenAI.Codex_*' -ErrorAction SilentlyContinue |
    Sort-Object LastWriteTime -Descending

  foreach ($package in $packages) {
    $candidate = Join-Path $package.FullName 'app'
    if ((Test-Path -LiteralPath (Join-Path $candidate 'Codex.exe')) -and
        (Test-Path -LiteralPath (Join-Path $candidate 'resources\app.asar'))) {
      return $candidate
    }
  }

  throw 'Could not find Codex in C:\Program Files\WindowsApps. Pass -CodexAppPath "...\OpenAI.Codex_...\app".'
}

function New-CodexShortcut {
  param(
    [Parameter(Mandatory = $true)][string]$ShortcutPath,
    [Parameter(Mandatory = $true)][string]$TargetPath
  )

  $shell = New-Object -ComObject WScript.Shell
  $shortcut = $shell.CreateShortcut($ShortcutPath)
  $shortcut.TargetPath = $TargetPath
  $shortcut.WorkingDirectory = Split-Path -Parent $TargetPath
  $shortcut.IconLocation = "$TargetPath,0"
  $shortcut.Description = 'Codex with local background patch'
  $shortcut.Save()
}

function Stop-PatchedCodex {
  if (-not (Test-Path -LiteralPath $PatchedApp)) { return }
  Get-Process -ErrorAction SilentlyContinue |
    Where-Object { $_.Path -and $_.Path.StartsWith($PatchedApp, [System.StringComparison]::OrdinalIgnoreCase) } |
    Stop-Process -Force
}

New-Item -ItemType Directory -Path $BuildRoot -Force | Out-Null
Start-Transcript -Path $LogPath -Force | Out-Null
try {
  if (-not $CodexAppPath) {
    $CodexAppPath = Find-CodexAppPath
  }
  $CodexAppPath = (Resolve-Path -LiteralPath $CodexAppPath).Path
  $SourceExe = Join-Path $CodexAppPath 'Codex.exe'
  $SourceResources = Join-Path $CodexAppPath 'resources'
  $InstalledAsar = Join-Path $SourceResources 'app.asar'

  if (-not (Test-Path -LiteralPath $SourceExe)) { throw "Codex.exe not found: $SourceExe" }
  if (-not (Test-Path -LiteralPath $InstalledAsar)) { throw "app.asar not found: $InstalledAsar" }

  if (-not (Test-Path -LiteralPath (Join-Path $ProjectRoot 'config.json'))) {
    Copy-Item -LiteralPath (Join-Path $ProjectRoot 'config.example.json') -Destination (Join-Path $ProjectRoot 'config.json') -Force
  }
  if (-not $ConfigPath) {
    $ConfigPath = Join-Path $ProjectRoot 'config.json'
  }
  $Config = Get-Content -LiteralPath $ConfigPath -Raw | ConvertFrom-Json
  $BackgroundImage = if ($Config.backgroundImage) { $Config.backgroundImage } else { 'assets/background.png' }
  $BackgroundPath = Join-Path $ProjectRoot $BackgroundImage
  if (-not (Test-Path -LiteralPath $BackgroundPath)) {
    throw "Missing background image: $BackgroundPath. Put your image there or edit $ConfigPath."
  }

  Stop-PatchedCodex

  if (-not (Test-Path -LiteralPath $PatchedApp)) {
    Write-Host "Copying Codex app to: $PatchedApp"
    Copy-Item -LiteralPath $CodexAppPath -Destination $PatchedApp -Recurse -Force
  }

  Copy-Item -LiteralPath $InstalledAsar -Destination $SourceAsar -Force

  $Node = Get-Command node -ErrorAction Stop
  & $Node.Source (Join-Path $PSScriptRoot 'patch-codex-asar.js') --source $SourceAsar --output $OutputAsar --config $ConfigPath
  if ($LASTEXITCODE -ne 0) { throw "patch-codex-asar.js failed with exit code $LASTEXITCODE" }

  Copy-Item -LiteralPath $OutputAsar -Destination (Join-Path $PatchedApp 'resources\app.asar') -Force

  if ((Test-Path -LiteralPath $DesktopShortcut) -and -not (Test-Path -LiteralPath $ShortcutBackup)) {
    Copy-Item -LiteralPath $DesktopShortcut -Destination $ShortcutBackup -Force
    Write-Host "Backed up original shortcut: $ShortcutBackup"
  }

  New-CodexShortcut -ShortcutPath $DesktopShortcut -TargetPath (Join-Path $PatchedApp 'Codex.exe')

  Write-Host 'PATCH_OK'
  Write-Host "Desktop shortcut now starts: $(Join-Path $PatchedApp 'Codex.exe')"
} finally {
  Stop-Transcript | Out-Null
}
