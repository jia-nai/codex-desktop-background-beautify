$ErrorActionPreference = 'Stop'

$ProjectRoot = Resolve-Path (Join-Path $PSScriptRoot '..')
$BuildRoot = Join-Path $ProjectRoot 'build'
$PatchedApp = Join-Path $BuildRoot 'Codex-patched-app'
$DesktopShortcut = Join-Path ([Environment]::GetFolderPath('Desktop')) 'Codex.lnk'
$ShortcutBackup = Join-Path $ProjectRoot 'Codex.original-desktop-shortcut.lnk'
$LogPath = Join-Path $BuildRoot 'restore.log'

New-Item -ItemType Directory -Path $BuildRoot -Force | Out-Null
Start-Transcript -Path $LogPath -Force | Out-Null
try {
  Get-Process -ErrorAction SilentlyContinue |
    Where-Object { $_.Path -and (Test-Path -LiteralPath $PatchedApp) -and $_.Path.StartsWith($PatchedApp, [System.StringComparison]::OrdinalIgnoreCase) } |
    Stop-Process -Force

  if (-not (Test-Path -LiteralPath $ShortcutBackup)) {
    throw "Shortcut backup not found: $ShortcutBackup"
  }

  Copy-Item -LiteralPath $ShortcutBackup -Destination $DesktopShortcut -Force
  Write-Host 'RESTORE_OK'
  Write-Host "Desktop shortcut restored from: $ShortcutBackup"
} finally {
  Stop-Transcript | Out-Null
}
