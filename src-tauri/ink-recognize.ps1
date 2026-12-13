# Reads handwriting with the Windows Ink analyser that ships with Windows.
# Input: a JSON file holding one array of [x, y] pairs per stroke.
# Output: one compressed JSON line, { "ok": true, "text": "..." } or { "ok": false, "reason": "..." }.
param([Parameter(Mandatory = $true)][string]$InputFile)

$ErrorActionPreference = 'Stop'

try {
    $strokes = (Get-Content -LiteralPath $InputFile -Raw) | ConvertFrom-Json

    Add-Type -AssemblyName System.Runtime.WindowsRuntime | Out-Null
    $null = [Windows.Foundation.Point, Windows.Foundation, ContentType = WindowsRuntime]
    $null = [Windows.UI.Input.Inking.InkStrokeBuilder, Windows.UI.Input.Inking, ContentType = WindowsRuntime]
    $null = [Windows.UI.Input.Inking.Analysis.InkAnalyzer, Windows.UI.Input.Inking.Analysis, ContentType = WindowsRuntime]
    $null = [Windows.UI.Input.Inking.Analysis.InkAnalysis, Windows.UI.Input.Inking.Analysis, ContentType = WindowsRuntime]

    $asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
            $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
        })[0]

    function Await($operation, $resultType) {
        $asTask = $asTaskGeneric.MakeGenericMethod($resultType)
        $task = $asTask.Invoke($null, @($operation))
        $task.Wait(-1) | Out-Null
        $task.Result
    }

    $analyzer = [Windows.UI.Input.Inking.Analysis.InkAnalyzer]::new()
    $builder = [Windows.UI.Input.Inking.InkStrokeBuilder]::new()

    foreach ($stroke in $strokes) {
        $points = New-Object 'System.Collections.Generic.List[Windows.Foundation.Point]'
        foreach ($pair in $stroke) {
            $points.Add([Windows.Foundation.Point]::new([double]$pair[0], [double]$pair[1]))
        }
        if ($points.Count -lt 2) { continue }
        $analyzer.AddDataForStroke($builder.CreateStroke($points))
    }

    Await ($analyzer.AnalyzeAsync()) ([Windows.UI.Input.Inking.Analysis.InkAnalysis]) | Out-Null

    $lines = @()
    foreach ($line in $analyzer.AnalysisResult.InkAnalysisLines) {
        if ($line.RecognizedText) { $lines += $line.RecognizedText }
    }
    $text = ($lines -join "`n").Trim()

    if ($text.Length -gt 0) {
        Write-Output (@{ ok = $true; text = $text } | ConvertTo-Json -Compress)
    } else {
        Write-Output (@{ ok = $false; reason = 'nothing recognised' } | ConvertTo-Json -Compress)
    }
} catch {
    Write-Output (@{ ok = $false; reason = ('windows ink: ' + $_.Exception.Message) } | ConvertTo-Json -Compress)
}
