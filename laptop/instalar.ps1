# Instala "LK Recibir" para el usuario actual (sin permisos de administrador).
# Uso: powershell -ExecutionPolicy Bypass -File instalar.ps1 -Puente "<URL del puente con ?k=CLAVE>" -Raiz "<carpeta donde están las carpetas MAPEOS>"
param([Parameter(Mandatory)][string]$Puente, [Parameter(Mandatory)][string]$Raiz)
$ErrorActionPreference = 'Stop'
if (-not (Test-Path -LiteralPath $Raiz)) { throw "No existe: $Raiz" }
$base = Join-Path $env:LOCALAPPDATA 'LK Geomecanica'
New-Item -ItemType Directory -Force -Path $base | Out-Null
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'LK-Recibir.ps1'), (Join-Path $PSScriptRoot 'LK-Recibir.vbs'), (Join-Path $PSScriptRoot 'desinstalar.ps1') -Destination $base -Force
[IO.File]::WriteAllText((Join-Path $base 'config.json'), (@{ puente = $Puente; raiz = $Raiz } | ConvertTo-Json), (New-Object Text.UTF8Encoding($false)))
$accion = New-ScheduledTaskAction -Execute 'wscript.exe' -Argument ('"' + (Join-Path $base 'LK-Recibir.vbs') + '"')
$cada = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) -RepetitionInterval (New-TimeSpan -Minutes 2) -RepetitionDuration (New-TimeSpan -Days 3650)
$inicio = New-ScheduledTaskTrigger -AtLogOn -User "$env:USERDOMAIN\$env:USERNAME"
$ajustes = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 30)
$quien = New-ScheduledTaskPrincipal -UserId "$env:USERDOMAIN\$env:USERNAME" -LogonType Interactive -RunLevel Limited
Register-ScheduledTask -TaskName 'LK Geomecanica - Recibir del celular' -Action $accion -Trigger $cada, $inicio -Settings $ajustes -Principal $quien -Description 'Baja a OneDrive los reportes que manda la app LK Geomecánica' -Force | Out-Null
Write-Output "Instalado en $base. Tarea: 'LK Geomecanica - Recibir del celular' (cada 2 minutos y al iniciar sesión)."
