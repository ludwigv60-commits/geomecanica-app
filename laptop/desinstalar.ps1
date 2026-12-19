# Quita "LK Recibir": borra la tarea programada y su carpeta en AppData (no toca los archivos ya guardados en OneDrive).
Unregister-ScheduledTask -TaskName 'LK Geomecanica - Recibir del celular' -Confirm:$false -ErrorAction SilentlyContinue
Remove-Item -LiteralPath (Join-Path $env:LOCALAPPDATA 'LK Geomecanica') -Recurse -Force -ErrorAction SilentlyContinue
Write-Output 'Desinstalado.'
