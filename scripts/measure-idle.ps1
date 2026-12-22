# Measures idle RAM and CPU of the Tauri app (including its WebView2 children).
#
# Usage:
#   powershell -ExecutionPolicy Bypass -File scripts/measure-idle.ps1
#   powershell -ExecutionPolicy Bypass -File scripts/measure-idle.ps1 -Exe src-tauri\target\release\snotch.exe -Seconds 30
param(
  [string]$Exe = "src-tauri\target\release\snotch.exe",
  [int]$Warmup = 10,
  [int]$Seconds = 30
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$exePath = [System.IO.Path]::GetFullPath((Join-Path $root $Exe))
if (-not (Test-Path $exePath)) {
  throw "Executable not found: $exePath (run 'npm run tauri:build' first)"
}

# Collect the process plus every descendant (WebView2 subprocesses).
function Get-Tree([int]$rootPid) {
  $all = Get-CimInstance Win32_Process | Select-Object ProcessId, ParentProcessId
  $ids = [System.Collections.Generic.List[int]]::new()
  $ids.Add($rootPid)
  for ($i = 0; $i -lt $ids.Count; $i++) {
    $parent = $ids[$i]
    foreach ($child in $all | Where-Object { $_.ParentProcessId -eq $parent }) {
      if (-not $ids.Contains([int]$child.ProcessId)) { $ids.Add([int]$child.ProcessId) }
    }
  }
  return $ids
}

function Sample([int[]]$ids) {
  $procs = Get-Process -Id $ids -ErrorAction SilentlyContinue
  $cpu = 0.0
  $ram = 0L
  foreach ($p in $procs) {
    $cpu += $p.TotalProcessorTime.TotalSeconds
    $ram += $p.WorkingSet64
  }
  return [pscustomobject]@{ Cpu = $cpu; Ram = $ram; Count = @($procs).Count }
}

$started = Start-Process -FilePath $exePath -PassThru
try {
  Start-Sleep -Seconds $Warmup
  $ids = Get-Tree $started.Id
  $a = Sample $ids
  Start-Sleep -Seconds $Seconds
  $b = Sample $ids
  $cpuPct = (($b.Cpu - $a.Cpu) / $Seconds) * 100
  $ramMb = $b.Ram / 1MB
  "Processes: {0}" -f $b.Count
  "Idle RAM: {0:N1} MB" -f $ramMb
  "Idle CPU: {0:N2}% of one core (averaged over {1}s)" -f $cpuPct, $Seconds
} finally {
  Stop-Process -Id $started.Id -Force -ErrorAction SilentlyContinue
}
