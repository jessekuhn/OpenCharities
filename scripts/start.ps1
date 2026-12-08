# Starts the app on http://localhost:3001 with one command (or a double-click on start.cmd):
#   1. goes to the repository folder, wherever it is called from
#   2. gets the newest code of the current branch (git pull)
#   3. installs packages only when package-lock.json changed since the last install
#   4. starts the dev server and opens the browser
$ErrorActionPreference = "Stop"
$repo = Split-Path $PSScriptRoot -Parent
Set-Location $repo
Write-Host "App folder: $repo" -ForegroundColor Cyan

# A running server locks files in node_modules, so check this before anything is installed.
if (Get-NetTCPConnection -LocalPort 3001 -State Listen -ErrorAction SilentlyContinue) {
  Write-Host "Port 3001 is already in use: another dev server is still running." -ForegroundColor Red
  Write-Host "Stop it with Ctrl+C in its window (or close that window), then start again." -ForegroundColor Red
  exit 1
}

git pull --ff-only
if ($LASTEXITCODE -ne 0) { Write-Host "git pull did not work (offline or local changes?); starting the code you have." -ForegroundColor Yellow }
Write-Host ("Running branch " + (git rev-parse --abbrev-ref HEAD) + ", commit " + (git rev-parse --short HEAD)) -ForegroundColor Cyan

$lockHash = (Get-FileHash package-lock.json).Hash
$stamp = "node_modules\.installed-lock-hash"
$installed = (Test-Path "node_modules\.bin\next.cmd") -and (Test-Path $stamp) -and ((Get-Content $stamp -Raw).Trim() -eq $lockHash)
if ($installed) {
  Write-Host "Packages are up to date (no npm ci needed)." -ForegroundColor Green
} else {
  Write-Host "Packages changed or are missing: running npm ci (2-3 minutes, please wait)..." -ForegroundColor Yellow
  npm ci --no-audit --no-fund
  if ($LASTEXITCODE -ne 0) { throw "npm ci failed. Run scripts\start.ps1 again; if it fails twice, send the error." }
  Set-Content $stamp $lockHash
}

# Next.js re-reads the version (story, commit, time) on every start.
Start-Process "http://localhost:3001/en/overview"
npm run dev
