# GRA-Präsentation mit einem Befehl öffentlich machen (Windows):
#   Doppelklick auf tools\tunnel.cmd   oder   powershell -ExecutionPolicy Bypass -File tools\tunnel.ps1
# Startet den Server nur lokal (127.0.0.1) und öffnet einen Cloudflare Quick Tunnel.
# Ergebnis: eine zufällige Adresse https://….trycloudflare.com, gültig bis Strg+C / Fenster schließen.
# Kein Cloudflare-Konto nötig. Der Rechner muss laufen, solange die Seite erreichbar sein soll.
#
# Optional:  tools\tunnel.ps1 -Port 8090                 anderer lokaler Port
#            $env:ADMIN_TOKEN='…'; tools\tunnel.ps1      Folien speichern / moderieren erlauben
# Ohne ADMIN_TOKEN ist die öffentliche Seite nur zum Ansehen da (empfohlen).
param([int]$Port = $(if ($env:PORT) { [int]$env:PORT } else { 8080 }))
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'

Set-Location (Split-Path -Parent $PSScriptRoot)
$werkzeug = Join-Path (Get-Location) '.tools'
$log = Join-Path $werkzeug 'cloudflared.log'
New-Item -ItemType Directory -Force $werkzeug | Out-Null

function Fehler($text) { Write-Host "Fehler: $text" -ForegroundColor Red; exit 1 }

# 1. Node.js ≥ 20
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { Fehler 'Node.js fehlt. Bitte Node.js 20 oder neuer installieren: https://nodejs.org' }
$major = [int](node -p "process.versions.node.split('.')[0]")
if ($major -lt 20) { Fehler "Node.js $(node -v) ist zu alt, nötig ist 20 oder neuer." }

# 2. Abhängigkeiten und Build (three.js, Anforderungen, PDF)
if (-not (Test-Path node_modules)) {
  Write-Host '» Abhängigkeiten installieren …'
  npm ci --no-audit --no-fund
  if ($LASTEXITCODE) { Fehler 'npm ci ist fehlgeschlagen.' }
}
Write-Host '» Build …'
npm run --silent build
if ($LASTEXITCODE) { Fehler 'Build ist fehlgeschlagen.' }

# 3. cloudflared: vorhandenes Programm oder einmalig von GitHub (offizielle Cloudflare-Releases) laden
$cf = (Get-Command cloudflared -ErrorAction SilentlyContinue).Source
if (-not $cf) {
  $cf = Join-Path $werkzeug 'cloudflared.exe'
  if (-not (Test-Path $cf)) {
    $datei = if ([Environment]::Is64BitOperatingSystem) { 'cloudflared-windows-amd64.exe' } else { 'cloudflared-windows-386.exe' }
    $url = "https://github.com/cloudflare/cloudflared/releases/latest/download/$datei"
    Write-Host "» cloudflared laden: $url"
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
    Invoke-WebRequest -UseBasicParsing -Uri $url -OutFile "$cf.part"
    Move-Item -Force "$cf.part" $cf
  }
}
Write-Host "» $((& $cf --version 2>&1 | Select-Object -First 1))"

# Port frei?
$belegt = $false
try { $c = New-Object Net.Sockets.TcpClient; $c.Connect('127.0.0.1', $Port); $belegt = $true; $c.Close() } catch {}
if ($belegt) { Fehler "Port $Port ist belegt. Anderen Port wählen, z. B.: tools\tunnel.ps1 -Port 8090" }

$tunnel = $null; $server = $null
try {
  # 4. Tunnel zuerst: Die Adresse braucht der Server für den QR-Code (PUBLIC_URL)
  Set-Content -Path $log -Value ''
  $tunnel = Start-Process -FilePath $cf -ArgumentList @('tunnel', '--no-autoupdate', '--url', "http://127.0.0.1:$Port") `
    -RedirectStandardError $log -RedirectStandardOutput "$log.out" -NoNewWindow -PassThru
  Write-Host '» Tunnel wird aufgebaut …'
  $adresse = $null
  for ($i = 0; $i -lt 60 -and -not $adresse; $i++) {
    Start-Sleep 1
    $treffer = Select-String -Path $log -Pattern 'https://[a-z0-9-]+\.trycloudflare\.com' -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($treffer) { $adresse = $treffer.Matches[0].Value }
    if ($tunnel.HasExited) { Get-Content $log | Select-Object -Last 20; Fehler 'cloudflared wurde beendet (siehe oben).' }
  }
  if (-not $adresse) { Get-Content $log | Select-Object -Last 20; Fehler "Keine Tunnel-Adresse erhalten (Log: $log)." }

  # 5. Server nur lokal; von außen ausschließlich über den Tunnel erreichbar
  $env:HOST = '127.0.0.1'; $env:PORT = "$Port"; $env:PUBLIC_URL = $adresse
  if (-not $env:ADMIN_TOKEN) { $env:ADMIN_TOKEN = '' }
  $server = Start-Process -FilePath (Get-Command node).Source -ArgumentList 'server.js' -NoNewWindow -PassThru
  for ($i = 0; $i -lt 30; $i++) {
    try { Invoke-WebRequest -UseBasicParsing "http://127.0.0.1:$Port/api/config" | Out-Null; break } catch { Start-Sleep -Milliseconds 500 }
    if ($server.HasExited) { Fehler 'Server ist nicht gestartet.' }
  }

  # 6. Warten, bis die Adresse auch von außen antwortet (DNS braucht einige Sekunden)
  Write-Host "» Warte auf $adresse …"
  for ($i = 0; $i -lt 45; $i++) {
    try { Invoke-WebRequest -UseBasicParsing "$adresse/api/config" | Out-Null; break } catch { Start-Sleep 2 }
  }

  Write-Host ''
  Write-Host '══════════════════════════════════════════════════════════' -ForegroundColor Cyan
  Write-Host "  Öffentlich erreichbar:  $adresse" -ForegroundColor Green
  Write-Host "  Folien direkt:          $adresse/#folien"
  if ($env:ADMIN_TOKEN) { Write-Host '  Bearbeiten/Moderation:  mit ADMIN_TOKEN möglich' } else { Write-Host '  Nur Ansehen (kein ADMIN_TOKEN gesetzt)' }
  Write-Host '  Beenden mit Strg+C'
  Write-Host '══════════════════════════════════════════════════════════' -ForegroundColor Cyan
  Write-Host ''
  try { Set-Clipboard $adresse; Write-Host '  (Adresse in die Zwischenablage kopiert)' } catch {}

  while (-not $tunnel.HasExited -and -not $server.HasExited) { Start-Sleep 2 }
  Write-Host 'Server oder Tunnel wurde beendet.' -ForegroundColor Yellow
}
finally {
  Write-Host '» Beende …'
  foreach ($p in @($tunnel, $server)) { if ($p -and -not $p.HasExited) { Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue } }
}
