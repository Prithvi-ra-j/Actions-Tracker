$ErrorActionPreference = 'Stop'

if (-not $env:ACTIONS_UPDATE_PRIVATE_KEY) {
    $env:ACTIONS_UPDATE_PRIVATE_KEY = Join-Path $env:USERPROFILE '.actions-tracker-ota-keys\private-key.pem'
}
if (-not $env:ACTIONS_UPDATE_STORAGE) {
    $env:ACTIONS_UPDATE_STORAGE = Join-Path $env:LOCALAPPDATA 'ActionsTracker\updates'
}

$serverPath = Join-Path $PSScriptRoot 'server.mjs'
node $serverPath
if ($LASTEXITCODE -ne 0) {
    exit $LASTEXITCODE
}
