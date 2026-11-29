# Expose the local Bayaan dev server through a free Cloudflare quick tunnel
# (https://*.trycloudflare.com) so a phone can use the microphone (needs HTTPS).
# Same approach as DvaraVoice, and the same rule: refuse unless an access code protects the app.
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot

$cloudflared = @(
    (Join-Path $root "tools\cloudflared.exe"),
    "D:\DVARA\tools\cloudflared.exe"
) | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $cloudflared) {
    Write-Error "cloudflared.exe not found. Put cloudflared-windows-amd64.exe from https://github.com/cloudflare/cloudflared/releases into tools\cloudflared.exe"
    exit 1
}

$envFile = Join-Path $root ".env.local"
$hasCode = (Test-Path $envFile) -and (Select-String -Path $envFile -Pattern '^\s*BAYAAN_ACCESS_CODE\s*=\s*\S+' -Quiet)
if (-not $hasCode) {
    Write-Error "BAYAAN_ACCESS_CODE is not set in .env.local. Set it (and restart 'npm run dev') before exposing the app."
    exit 1
}

$status = 0
try {
    $r = Invoke-WebRequest -Uri "http://127.0.0.1:3000/api/cases" -TimeoutSec 5 -UseBasicParsing
    $status = [int]$r.StatusCode
} catch {
    if ($_.Exception.Response) { $status = [int]$_.Exception.Response.StatusCode }
}
if ($status -ne 401) {
    Write-Error "The server on port 3000 is not running, or is not enforcing the access code (expected 401 from /api/cases). Restart 'npm run dev' after setting BAYAAN_ACCESS_CODE."
    exit 1
}

Write-Host "Access code is enforced. Opening the tunnel; the https://....trycloudflare.com address appears below." -ForegroundColor Green
& $cloudflared tunnel --no-autoupdate --url http://127.0.0.1:3000
