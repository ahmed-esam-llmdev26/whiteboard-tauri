# Starts a built exe, times it until the window answers, then reports memory.
# Prints one JSON object so the workflow can put the numbers in the run summary.
param(
    [Parameter(Mandatory = $true)][string]$ExePath,
    [Parameter(Mandatory = $true)][string]$Label
)

$ErrorActionPreference = 'Stop'

$proc = Start-Process -FilePath $ExePath -PassThru
$started = Get-Date
$windowMs = $null
while (((Get-Date) - $started).TotalSeconds -lt 30) {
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
    if ($proc.Responding) { $windowMs = [int]((Get-Date) - $started).TotalMilliseconds } else { throw "$Label never became responsive" }
}

Start-Sleep -Seconds 6
$proc.Refresh()
$working = [int64]$proc.WorkingSet64
$private = [int64]$proc.PrivateMemorySize64

# Tauri and Electron both spawn child processes (WebView2, GPU); count the tree.
$children = Get-CimInstance Win32_Process -Filter "ParentProcessId = $($proc.Id)"
$childWorking = 0
foreach ($child in $children) {
    $p = Get-Process -Id $child.ProcessId -ErrorAction SilentlyContinue
    if ($p) { $childWorking += [int64]$p.WorkingSet64 }
}

Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue
foreach ($child in $children) { Stop-Process -Id $child.ProcessId -Force -ErrorAction SilentlyContinue }

[pscustomobject]@{
    label             = $Label
    exe_bytes         = (Get-Item $ExePath).Length
    window_ms         = $windowMs
    working_set_mb    = [math]::Round($working / 1MB, 1)
    private_mb        = [math]::Round($private / 1MB, 1)
    child_set_mb      = [math]::Round($childWorking / 1MB, 1)
    tree_set_mb       = [math]::Round(($working + $childWorking) / 1MB, 1)
} | ConvertTo-Json -Compress
