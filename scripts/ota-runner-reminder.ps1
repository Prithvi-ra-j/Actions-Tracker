$ErrorActionPreference = 'Stop'

Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing

$notification = New-Object System.Windows.Forms.NotifyIcon
try {
    $notification.Icon = [System.Drawing.SystemIcons]::Information
    $notification.Visible = $true
    $notification.BalloonTipTitle = 'OTA update reminder'
    $notification.BalloonTipText = 'cd actions-runner; run .\run.cmd if off. Push main; open app.'
    $notification.BalloonTipIcon = [System.Windows.Forms.ToolTipIcon]::Info
    $notification.ShowBalloonTip(5000)
    Start-Sleep -Seconds 5
}
finally {
    $notification.Dispose()
}
