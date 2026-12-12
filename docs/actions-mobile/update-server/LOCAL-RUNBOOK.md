# Actions Tracker OTA server: local setup and operations

This runbook is intentionally ignored by Git. It contains machine-specific setup details for this PC; do not commit it. The source server, publisher, and public signing certificate are separate files and must remain in the repository so the app and GitHub workflow can use them.

## What must be running

- **Update server:** serves signed update manifests and assets to the phone over your home Wi-Fi.
- **GitHub Actions runner:** watches the repository and publishes a new Android JavaScript update to this PC after a push to `main`.
- **This PC:** must be powered on, connected to the home network, and not asleep. Keep the PC's Wi-Fi address reserved as `192.168.0.129` in the router. The installed app has this address built in.

The phone must be on the same Wi-Fi network. OTA updates change JavaScript and app assets only; native code or Android configuration changes still need a new APK.

## One-time setup

Run these commands from a regular PowerShell window opened in this directory (`actions-mobile\update-server`):

1. Confirm the private update-signing key exists at `%USERPROFILE%\.actions-tracker-ota-keys\private-key.pem`. Never put that private key in the repository or send it to GitHub.
2. Save this PC's key and update-storage paths for the Windows user:

   ```powershell
   .\setup-environment.ps1
   ```

   Updates are stored under `%LOCALAPPDATA%\ActionsTracker\updates`. This is durable local storage, not the runner's temporary checkout.
3. If this has not already been done, allow TCP port 3000 on the Windows **Private** network profile. Run PowerShell as Administrator:

   ```powershell
   New-NetFirewallRule -DisplayName "Actions Tracker OTA" -Direction Inbound -Protocol TCP -LocalPort 3000 -Action Allow -Profile Private
   ```

4. Register a Windows x64 self-hosted GitHub Actions runner for this repository. Add the custom label `actions-tracker-ota`, run it as the same Windows user, and follow GitHub's one-time registration instructions. Do not save the registration token in this repository. Restart the runner after running `setup-environment.ps1` so it receives the saved environment variables.
5. Before replacing an already installed APK, export app data and verify the backup can be restored. The previous APK workflow used a newly generated signing key each run, so an APK from this setup may not install over it; uninstalling an app can erase its local data.

## Start the server

Open PowerShell in `actions-mobile\update-server`, then run:

```powershell
.\start-server.ps1
```

Leave that window open. A successful start prints the listening address and update-storage location. Check the server locally and from the phone's browser:

```text
http://192.168.0.129:3000/healthz
```

It should return `{"status":"ok"}`. Do not expose port 3000 to the public internet; the service is intended for the trusted home network.

### Save and follow server logs

For a log file outside the repository, start the server from its PowerShell window with output redirected:

```powershell
$logDirectory = Join-Path $env:LOCALAPPDATA 'ActionsTracker\logs'
New-Item -ItemType Directory -Force -Path $logDirectory | Out-Null
$logPath = Join-Path $logDirectory 'update-server.log'
.\start-server.ps1 *> $logPath
```

The redirected command occupies that window while the server runs. In a second PowerShell window, follow the log:

```powershell
$logPath = Join-Path $env:LOCALAPPDATA 'ActionsTracker\logs\update-server.log'
while (-not (Test-Path -LiteralPath $logPath)) { Start-Sleep -Seconds 1 }
Get-Content -LiteralPath $logPath -Wait
```

Server startup errors and request errors are written to this log. Logs stay outside the repository.

## Stop the server

When it is running in the foreground, focus its PowerShell window and press **Ctrl+C**. This stops the server; it does not stop or unregister the GitHub runner.

If its window is unavailable, identify the process listening on port 3000 before stopping anything:

```powershell
$serverPids = Get-NetTCPConnection -LocalPort 3000 -State Listen |
  Select-Object -ExpandProperty OwningProcess -Unique
$serverPids | ForEach-Object {
  Get-CimInstance Win32_Process -Filter "ProcessId = $_" |
    Select-Object ProcessId, Name, CommandLine
}
```

Only if the displayed command line confirms that the process is this project's `actions-mobile\update-server\server.mjs`, stop that exact PID:

```powershell
Stop-Process -Id <confirmed-PID>
```

Do not stop every `node.exe` process; that could interrupt the runner or other development tools.

## Stop or restart automatic publishing

To pause commit-triggered publishing, stop the self-hosted runner using its configured Windows service controls or its own runner console. This does **not** stop the update server; stop that separately with the steps above. To resume, start the runner and server again. Keep the runner restricted to trusted repository workflows because it executes workflow code on your PC.

After a commit reaches `main`, inspect **GitHub → Actions → Publish Expo OTA update**. A successful run exports the Android app and writes its signed update to the local update storage. The phone checks for updates when the app launches, when it returns to the foreground, and periodically while open; it offers a restart when a new update is ready.

## Troubleshooting

- **Server does not start / address already in use:** check the server window or log. Inspect the listener on port 3000 with `Get-NetTCPConnection -LocalPort 3000 -State Listen`. Stop only the confirmed Actions Tracker server process, or resolve the other service using the port.
- **Missing signing key:** verify `%USERPROFILE%\.actions-tracker-ota-keys\private-key.pem` exists. Run `.\setup-environment.ps1`, then restart the server and runner.
- **Phone cannot open `/healthz`:** confirm the phone and PC are on the same Wi-Fi, Windows network profile is **Private**, the firewall rule allows TCP 3000, the server is running, and the router still assigns `192.168.0.129`.
- **GitHub workflow is queued:** the self-hosted runner is offline, has the wrong label, or is running as a different Windows user. Start it with the `actions-tracker-ota` label and restart it after setup.
- **Workflow fails during export or publish:** open the failed GitHub Actions run and inspect the failing step's output. Confirm `npm ci --legacy-peer-deps` completes and the runner account can write `%LOCALAPPDATA%\ActionsTracker\updates`.
- **Workflow succeeds but app sees no update:** confirm the update server is running and uses the same storage directory, then open its health URL from the phone. Force-close and reopen the app after the update check. A native/runtime-version change needs a newly built APK rather than an OTA bundle.
- **Need to retry a publish:** keep the server and runner online, then use **GitHub → Actions → Publish Expo OTA update → Run workflow**.

The server does not accept update uploads over HTTP. The self-hosted runner publishes directly to local disk; the phone only downloads signed manifests and immutable assets.
