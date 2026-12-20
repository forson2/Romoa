# Romoa: install the newest update and start the backend, in one go.
#
#   cd C:\Users\hp\Desktop\Danproject\Romoa
#   powershell -ExecutionPolicy Bypass -File .\update.ps1
#
# What it does:
#   1. Unzips every new romoa-*.zip from Downloads into Danproject, oldest first (skips ones already installed).
#   2. Starts the database in Docker and waits until it answers.
#   3. Runs migrations and fills tips, tags and other data (these never overwrite your admin edits).
#   4. Starts the backend on port 8000.
# Options:  -NoUnzip  (skip step 1)   -NoServer  (skip step 4)

param([switch]$NoUnzip, [switch]$NoServer)
$ErrorActionPreference = "Stop"
$root = $PSScriptRoot                      # ...\Danproject\Romoa
$parent = Split-Path $root -Parent         # ...\Danproject
$marker = Join-Path $root ".last-update"

function Step($text) { Write-Host ""; Write-Host "==> $text" -ForegroundColor Cyan }

# 1. Update zips: every romoa-*.zip not installed yet, oldest first, so the newest files win.
if (-not $NoUnzip) {
    Step "Looking for Romoa updates in Downloads"
    $since = if (Test-Path $marker) { [long](Get-Content $marker -Raw).Trim() } else { 0 }
    $zips = @(Get-ChildItem "$HOME\Downloads\romoa-*.zip" -ErrorAction SilentlyContinue |
        Where-Object { $_.LastWriteTime.Ticks -gt $since } | Sort-Object LastWriteTime)
    if ($zips.Count -eq 0) {
        Write-Host "No new updates. Carrying on with what is installed."
    } else {
        foreach ($zip in $zips) {
            Write-Host "Installing $($zip.Name) ($($zip.LastWriteTime))"
            Expand-Archive -Path $zip.FullName -DestinationPath $parent -Force
            Set-Content -Path $marker -Value $zip.LastWriteTime.Ticks
        }
        Write-Host "Installed $($zips.Count) update(s)." -ForegroundColor Green
    }
}

# 2. Database
Step "Starting the database (Docker)"
if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
    throw "Docker isn't installed or isn't on PATH. Open Docker Desktop, then run this again."
}
Push-Location $root
try {
    docker compose up -d
    if ($LASTEXITCODE -ne 0) { throw "Docker couldn't start the database. Is Docker Desktop open and showing 'Engine running'?" }
} finally { Pop-Location }

Write-Host "Waiting for the database to answer on port 5432..."
$ok = $false
for ($i = 0; $i -lt 60; $i++) {
    $c = New-Object System.Net.Sockets.TcpClient
    try { $c.Connect("127.0.0.1", 5432); $ok = $true } catch { Start-Sleep -Seconds 2 } finally { $c.Close() }
    if ($ok) { break }
}
if (-not $ok) { throw "The database didn't answer within 2 minutes. Run 'docker compose logs --tail 30' in $root and send the output." }
Start-Sleep -Seconds 2   # let Postgres finish starting
Write-Host "Database is up." -ForegroundColor Green

# 3. Migrations and data
$backend = Join-Path $root "backend"
$py = Join-Path $backend ".venv\Scripts\python.exe"
if (-not (Test-Path $py)) { throw "No Python environment at $py. Create it first (see README)." }
Push-Location $backend
try {
    Step "Updating the database (migrations)"
    & $py -m app.migrate
    if ($LASTEXITCODE -ne 0) { throw "Migrations failed. Send the lines above." }

    # Each of these only fills in what's missing, so running them every time is safe.
    foreach ($mod in @("app.local_tips", "app.destination_tags")) {
        $file = Join-Path $backend ($mod.Replace(".", "\") + ".py")
        if (Test-Path $file) {
            Step "Running $mod"
            & $py -m $mod
            if ($LASTEXITCODE -ne 0) { Write-Host "$mod had a problem (see above). Carrying on." -ForegroundColor Yellow }
        }
    }

    # 4. Backend
    if (-not $NoServer) {
        Step "Starting the backend on http://0.0.0.0:8000  (Ctrl+C to stop)"
        Write-Host "In another window:  cd $root\mobile ; npx expo start -c" -ForegroundColor Yellow
        & $py -m uvicorn app.main:app --host 0.0.0.0 --port 8000
    } else {
        Write-Host ""; Write-Host "All done." -ForegroundColor Green
    }
} finally { Pop-Location }
