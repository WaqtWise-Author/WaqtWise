# Run with the installed WaqtWise application open. Samples only its process counters.
[CmdletBinding()]
param(
    [ValidateRange(1,600)][int]$Samples = 30,
    [ValidateRange(1,60)][int]$Seconds = 2
)
$ErrorActionPreference = 'Stop'
function Read-WaqtWiseCounters {
    $processes = @(Get-Process -Name 'WaqtWise' -ErrorAction SilentlyContinue)
    if (!$processes.Count) { throw 'Open the installed WaqtWise application before sampling.' }
    $snapshot = @{}
    foreach ($process in $processes) {
        try {
            $key = "$($process.Id)-$($process.StartTime.Ticks)"
            $snapshot[$key] = [pscustomobject]@{
                Cpu = $process.TotalProcessorTime.TotalSeconds
                PrivateBytes = $process.PrivateMemorySize64
                Resident = $process.WorkingSet64
                Handles = $process.HandleCount
            }
        } catch { continue }
    }
    if (!$snapshot.Count) { throw 'No readable WaqtWise processes.' }
    return $snapshot
}
$before = Read-WaqtWiseCounters
$clock = [System.Diagnostics.Stopwatch]::StartNew()
$priorTime = 0.0
for ($n = 1; $n -le $Samples; $n++) {
    Start-Sleep -Seconds $Seconds
    $after = Read-WaqtWiseCounters
    $time = $clock.Elapsed.TotalSeconds
    $cpu = 0.0
    $matched = 0
    foreach ($key in $after.Keys) {
        if ($before.ContainsKey($key)) {
            $cpu += [Math]::Max(0.0, ($after[$key].Cpu - $before[$key].Cpu))
            $matched++
        }
    }
    [pscustomobject]@{
        Time = (Get-Date).ToString('o')
        Processes = $after.Count
        StableSet = ($matched -eq $after.Count -and $matched -eq $before.Count)
        CpuPercentOfMachine = [Math]::Round(100.0 * $cpu / (($time - $priorTime) * [Environment]::ProcessorCount), 2)
        PrivateMiB = [Math]::Round(($after.Values | Measure-Object -Property PrivateBytes -Sum).Sum / 1MB, 1)
        WorkingSetMiB = [Math]::Round(($after.Values | Measure-Object -Property Resident -Sum).Sum / 1MB, 1)
        Handles = ($after.Values | Measure-Object -Property Handles -Sum).Sum
    }
    $before = $after
    $priorTime = $time
}
