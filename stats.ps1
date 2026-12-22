[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)
$ProgressPreference = 'SilentlyContinue'
$ErrorActionPreference = 'SilentlyContinue'
$cores = [Environment]::ProcessorCount
$prev = @{}
$adapterNames = @()
$lastAdapterRefresh = [datetime]::MinValue
$lastRx = $null; $lastTx = $null
$battery = $null
$n = 0
$sw = [Diagnostics.Stopwatch]::StartNew()
while ($true) {
  try {
    $elapsed = [Math]::Max(0.25, $sw.Elapsed.TotalSeconds)
    $sw.Restart()
    if (((Get-Date) - $lastAdapterRefresh).TotalSeconds -gt 30) {
      $adapters = @(Get-NetAdapter -Physical | Where-Object { $_.Status -eq 'Up' })
      if ($adapters.Count -eq 0) {
        $adapters = @(Get-NetAdapter | Where-Object { $_.Status -eq 'Up' -and $_.Name -notmatch 'Loopback' })
      }
      $adapterNames = @($adapters.Name)
      $lastAdapterRefresh = Get-Date
    }
    $curRx = 0.0; $curTx = 0.0
    if ($adapterNames.Count -gt 0) {
      foreach ($a in @(Get-NetAdapterStatistics)) {
        if ($adapterNames -contains $a.Name) {
          $curRx += [double]$a.ReceivedBytes
          $curTx += [double]$a.SentBytes
        }
      }
    }
    $rx = 0.0; $tx = 0.0
    if ($null -ne $lastRx) {
      $rx = [Math]::Max(0, ($curRx - $lastRx) / $elapsed)
      $tx = [Math]::Max(0, ($curTx - $lastTx) / $elapsed)
    }
    $lastRx = $curRx; $lastTx = $curTx

    $agg = @{}
    $now = @{}
    foreach ($p in @(Get-Process)) {
      $cpuSec = 0.0
      try { if ($null -ne $p.CPU) { $cpuSec = [double]$p.CPU } } catch { }
      $delta = 0.0
      if ($prev.ContainsKey($p.Id)) { $delta = [Math]::Max(0, $cpuSec - [double]$prev[$p.Id]) }
      $now[$p.Id] = $cpuSec
      $name = [string]$p.ProcessName
      if ($name -match '^(Idle|System|Registry|Memory Compression|Secure System)$') { continue }
      $key = $name.ToLowerInvariant()
      if (-not $agg.ContainsKey($key)) { $agg[$key] = @{ name = $name; cpu = 0.0; mem = 0.0 } }
      $agg[$key].cpu += $delta
      $agg[$key].mem += [double]$p.WorkingSet64
    }
    $prev = $now
    $top = @($agg.Values | ForEach-Object {
      [pscustomobject]@{
        name = $_.name
        cpu = [math]::Round(($_.cpu / $elapsed / [Math]::Max(1, $cores)) * 100, 1)
        mem = [math]::Round($_.mem / 1MB, 0)
      }
    } | Sort-Object -Property cpu, mem -Descending | Select-Object -First 5)

    if ($n % 5 -eq 0) {
      $battery = $null
      $b = @(Get-CimInstance Win32_Battery -ErrorAction SilentlyContinue | Select-Object -First 1)
      if ($b.Count -gt 0) {
        $bb = $b[0]
        $mins = $null
        $er = [int64]$bb.EstimatedRunTime
        if ($bb.BatteryStatus -eq 1 -and $er -gt 0 -and $er -lt 100000) { $mins = $er }
        $charging = @(2, 3, 6, 7, 8, 9) -contains [int]$bb.BatteryStatus
        $battery = [ordered]@{
          level = [int]$bb.EstimatedChargeRemaining
          charging = $charging
          minutes = $mins
        }
      }
    }

    $o = [ordered]@{
      rx = [math]::Round($rx, 0)
      tx = [math]::Round($tx, 0)
      battery = $battery
      procs = $top
    }
    Write-Output ($o | ConvertTo-Json -Compress -Depth 4)
  } catch { }
  $n++
  Start-Sleep -Milliseconds 1000
}
