# Starts a built exe, times it until its window answers, then reports memory for
# every process the app runs: the exe itself plus its helpers (Electron spawns
# Whiteboard.exe children, Tauri uses msedgewebview2.exe).
param(
    [Parameter(Mandatory = $true)][string]$ExePath,
    [Parameter(Mandatory = $true)][string]$Label
)

$ErrorActionPreference = 'Stop'
$exeName = [System.IO.Path]::GetFileNameWithoutExtension($ExePath)

$proc = Start-Process -FilePath $ExePath -PassThru
$started = Get-Date
$windowMs = $null
while (((Get-Date) - $started).TotalSeconds -lt 45) {
    $proc.Refresh()
    if ($proc.HasExited) { throw "$Label exited before showing a window" }
    if ($proc.MainWindowHandle -ne 0 -and $proc.Responding) {
        $windowMs = [int]((Get-Date) - $started).TotalMilliseconds
        break
    }
    Start-Sleep -Milliseconds 50
}
if ($null -eq $windowMs) {
    $proc.Refresh()
    if ($proc.Responding) { $windowMs = [int]((Get-Date) - $started).TotalMilliseconds }
    else { throw "$Label never became responsive" }
}

# Give the helpers time to start and the app time to settle.
Start-Sleep -Seconds 8
$proc.Refresh()

# Every process the app runs, found by name so nothing is missed:
# Electron children are all Whiteboard.exe, Tauri's webview is msedgewebview2.exe.
$own = Get-Process -Name $exeName -ErrorAction SilentlyContinue
$webview = Get-Process -Name 'msedgewebview2' -ErrorAction SilentlyContinue
$all = @($own) + @($webview) | Where-Object { $_ }
$allWs = ($all | Measure-Object -Property WorkingSet64 -Sum).Sum
$allPrivate = ($all | Measure-Object -Property PrivateMemorySize64 -Sum).Sum

$result = [pscustomobject]@{
    label          = $Label
    exe_bytes      = (Get-Item $ExePath).Length
    window_ms      = $windowMs
    main_set_mb    = [math]::Round($proc.WorkingSet64 / 1MB, 1)
    processes      = $all.Count
    all_set_mb     = [math]::Round($allWs / 1MB, 1)
    all_private_mb = [math]::Round($allPrivate / 1MB, 1)
}
$result | ConvertTo-Json -Compress

Get-Process -Name $exeName -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
Get-Process -Name 'msedgewebview2' -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
