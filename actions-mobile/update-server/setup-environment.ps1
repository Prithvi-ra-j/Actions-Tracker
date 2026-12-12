$ErrorActionPreference = 'Stop'

$privateKeyPath = Join-Path $env:USERPROFILE '.actions-tracker-ota-keys\private-key.pem'
if (-not (Test-Path -LiteralPath $privateKeyPath -PathType Leaf)) {
    throw "OTA signing key not found at $privateKeyPath"
}

$storagePath = Join-Path $env:LOCALAPPDATA 'ActionsTracker\updates'
New-Item -ItemType Directory -Force -Path $storagePath | Out-Null

[Environment]::SetEnvironmentVariable('ACTIONS_UPDATE_PRIVATE_KEY', $privateKeyPath, 'User')
[Environment]::SetEnvironmentVariable('ACTIONS_UPDATE_STORAGE', $storagePath, 'User')

Write-Output 'Saved OTA key and update-storage paths to this Windows user environment.'
Write-Output 'Restart the update server and GitHub Actions runner so they inherit the new values.'
