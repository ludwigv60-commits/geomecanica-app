# LK Recibir: baja a la carpeta de OneDrive los archivos que manda el celular (app LK Geomecánica → puente de Google).
# Corre oculto cada 2 minutos (tarea programada del usuario). Solo escribe dentro de la carpeta "raiz" del config.
# Un archivo se borra del Drive recién cuando quedó completo en la laptop (mismo tamaño).
$ErrorActionPreference = 'Stop'
$base = Join-Path $env:LOCALAPPDATA 'LK Geomecanica'
$log = Join-Path $base 'registro.txt'
function Log([string]$t) { Add-Content -LiteralPath $log -Value ('{0:yyyy-MM-dd HH:mm:ss}  {1}' -f (Get-Date), $t) -Encoding UTF8 }
function Aviso([string]$t) {
  try {
    Add-Type -AssemblyName System.Windows.Forms, System.Drawing
    $n = New-Object System.Windows.Forms.NotifyIcon
    $n.Icon = [System.Drawing.SystemIcons]::Information; $n.Visible = $true
    $n.ShowBalloonTip(8000, 'LK Geomecánica', $t, [System.Windows.Forms.ToolTipIcon]::Info)
    Start-Sleep -Seconds 9; $n.Dispose()
  } catch { }
}
$mutex = New-Object System.Threading.Mutex($false, 'LKGeomecanicaRecibir')
if (-not $mutex.WaitOne(0)) { exit }
try {
  $cfg = Get-Content -LiteralPath (Join-Path $base 'config.json') -Raw -Encoding UTF8 | ConvertFrom-Json
  [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
  try { [Net.WebRequest]::DefaultWebProxy.Credentials = [Net.CredentialCache]::DefaultNetworkCredentials } catch { }
  $url = [string]$cfg.puente; $sep = if ($url.Contains('?')) { '&' } else { '?' }
  $raiz = [string]$cfg.raiz
  if (-not (Test-Path -LiteralPath $raiz)) { Log "No existe la carpeta raíz: $raiz"; exit }

  try { $r = Invoke-RestMethod -Uri ($url + $sep + 'accion=pendientes') -UseBasicParsing -TimeoutSec 90 }
  catch { exit }  # sin internet: se intenta en la siguiente vuelta, sin llenar el registro
  if (-not $r.ok) { Log "El puente respondió: $($r.error)"; exit }
  if ($null -eq $r.archivos) { exit }  # puente sin la función nueva todavía
  $lista = @($r.archivos)
  if ($lista.Count -eq 0) { exit }

  $bajados = 0; $carpetas = @{}
  foreach ($f in $lista) {
    try {
      # carpeta destino: la que dice la app; si no existe (la renombraron en la laptop), la única MAPEOS* de la raíz
      $nom = ([string]$f.carpeta) -replace '[\\/:*?"<>|]', ' ' -replace '\.\.+', '.'
      $nom = $nom.Trim(); if (-not $nom) { $nom = 'MAPEOS LUDWIG' }
      $dest = Join-Path $raiz $nom
      if (-not (Test-Path -LiteralPath $dest)) {
        $alt = @(Get-ChildItem -LiteralPath $raiz -Directory | Where-Object { $_.Name -like 'MAPEOS*' })
        if ($alt.Count -eq 1) { $dest = $alt[0].FullName } else { New-Item -ItemType Directory -Path $dest | Out-Null; Log "Carpeta creada: $dest" }
      }
      $w = Invoke-WebRequest -Uri ($url + $sep + 'accion=archivo&id=' + [uri]::EscapeDataString([string]$f.id)) -UseBasicParsing -TimeoutSec 600
      $txt = [string]$w.Content
      if ($txt.StartsWith('{')) { Log "No se pudo bajar $($f.nombre): $txt"; continue }
      $bytes = [Convert]::FromBase64String($txt.Trim())
      if ($bytes.Length -ne [int64]$f.tam) { Log "Incompleto $($f.nombre): $($bytes.Length) de $($f.tam) bytes; se reintenta"; continue }
      $nombre = ([string]$f.nombre) -replace '[\\/:*?"<>|]', ' '
      $final = Join-Path $dest $nombre; $i = 2
      while (Test-Path -LiteralPath $final) { $final = Join-Path $dest ('{0} ({1}){2}' -f [IO.Path]::GetFileNameWithoutExtension($nombre), $i, [IO.Path]::GetExtension($nombre)); $i++ }
      $tmp = $final + '.parcial'
      [IO.File]::WriteAllBytes($tmp, $bytes)
      if ((Get-Item -LiteralPath $tmp).Length -ne $bytes.Length) { Remove-Item -LiteralPath $tmp; Log "Error al escribir $nombre"; continue }
      Move-Item -LiteralPath $tmp -Destination $final
      $ok = Invoke-RestMethod -Uri ($url + $sep + 'accion=hecho&id=' + [uri]::EscapeDataString([string]$f.id)) -UseBasicParsing -TimeoutSec 90
      if (-not $ok.ok) { Log "Guardado $nombre pero el Drive no lo borró: $($ok.error)" }
      Log "Guardado: $final ($($bytes.Length) bytes)"
      $bajados++; $carpetas[(Split-Path $dest -Leaf)] = 1
    } catch { Log "Error con $($f.nombre): $($_.Exception.Message)" }
  }
  if ($bajados -gt 0) { Aviso ("{0} archivo{1} nuevo{1} en {2}" -f $bajados, $(if ($bajados -gt 1) { 's' } else { '' }), ($carpetas.Keys -join ', ')) }
} catch { Log "Error: $($_.Exception.Message)" }
finally { $mutex.ReleaseMutex() }
