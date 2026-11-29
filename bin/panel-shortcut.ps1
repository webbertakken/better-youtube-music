# The Start-menu shortcut whose hotkey, Ctrl+Alt+M, runs `better-youtube-music panel` (docs/specs/006-wall/wall.md).
# Run by `restore` on Windows: writes the shortcut only when it differs, and says `present` or `created`.
param([Parameter(Mandatory = $true)][string]$Launcher)
$ErrorActionPreference = 'Stop'

$path = Join-Path ([Environment]::GetFolderPath('Programs')) 'Better YouTube Music panel.lnk'
$shortcut = (New-Object -ComObject WScript.Shell).CreateShortcut($path)
# WScript reads a hotkey back as Alt+Ctrl+M, whatever order it was written in.
$minimised = 7
$same = (Test-Path $path) -and
  $shortcut.TargetPath -eq $Launcher -and
  $shortcut.Arguments -eq 'panel' -and
  $shortcut.Hotkey -eq 'Alt+Ctrl+M' -and
  $shortcut.WindowStyle -eq $minimised
if ($same) {
  'present'
  exit 0
}
$shortcut.TargetPath = $Launcher
$shortcut.Arguments = 'panel'
$shortcut.WorkingDirectory = Split-Path $Launcher
$shortcut.Hotkey = 'Ctrl+Alt+M'
$shortcut.WindowStyle = $minimised
$shortcut.Description = 'Show or hide the Better YouTube Music panel in Cinema'
$shortcut.Save()
'created'
