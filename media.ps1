[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)
$ProgressPreference = 'SilentlyContinue'
$ErrorActionPreference = 'SilentlyContinue'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
Add-Type @'
using System; using System.Runtime.InteropServices; using System.Text;
public struct WRECT { public int Left, Top, Right, Bottom; }
public struct WMONITORINFO { public int cbSize; public WRECT rcMonitor; public WRECT rcWork; public uint dwFlags; }
public class FG {
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern IntPtr GetTopWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern IntPtr GetWindow(IntPtr h, uint cmd);
  [DllImport("user32.dll")] public static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out WRECT r);
  [DllImport("user32.dll")] public static extern bool IsZoomed(IntPtr h);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] public static extern IntPtr MonitorFromWindow(IntPtr h, uint flags);
  [DllImport("user32.dll")] public static extern bool GetMonitorInfo(IntPtr m, ref WMONITORINFO mi);
  [DllImport("user32.dll")] public static extern IntPtr GetWindowLongPtr(IntPtr h, int idx);
  [DllImport("dwmapi.dll")] public static extern int DwmGetWindowAttribute(IntPtr h, int attr, out int val, int size);
  static readonly string[] DesktopCls = { "Progman", "WorkerW", "Shell_TrayWnd", "Shell_SecondaryTrayWnd", "SysListView32" };
  public static bool IsCloaked(IntPtr h) {
    int v;
    return DwmGetWindowAttribute(h, 14, out v, 4) == 0 && v != 0;
  }
  /* Find the topmost visible normal app window, skipping our own island and shell windows. */
  public static IntPtr FindActiveApp(uint ownPid) {
    IntPtr w = GetTopWindow(IntPtr.Zero);
    int guard = 0;
    while (w != IntPtr.Zero && guard++ < 1024) {
      if (IsWindowVisible(w) && !IsIconic(w) && !IsCloaked(w)) {
        uint pid; GetWindowThreadProcessId(w, out pid);
        if (pid != ownPid) {
          long ex = GetWindowLongPtr(w, -20).ToInt64();
          if ((ex & 0x80) == 0 && (ex & 0x08000000) == 0) {
            StringBuilder sb = new StringBuilder(64);
            GetClassName(w, sb, 64);
            string cls = sb.ToString();
            if (Array.IndexOf(DesktopCls, cls) < 0) {
              WRECT r;
              if (GetWindowRect(w, out r) && (r.Right - r.Left) > 0 && (r.Bottom - r.Top) > 0) return w;
            }
          }
        }
      }
      w = GetWindow(w, 2);
    }
    return IntPtr.Zero;
  }
}
'@
$fgCache = @{}
function WinInfo($h) {
  $key = $h.ToInt64()
  $c = $fgCache[$key]
  if (-not $c) {
    $sb = New-Object System.Text.StringBuilder 64
    [void][FG]::GetClassName($h, $sb, 64)
    [uint32]$p = 0; [void][FG]::GetWindowThreadProcessId($h, [ref]$p)
    $cls = $sb.ToString()
    $exe = ''
    try { $proc = Get-Process -Id $p -ErrorAction SilentlyContinue; if ($proc) { $exe = [string]$proc.ProcessName } } catch { }
    $kind = if ($p -eq $ownPid) { 'self' } elseif ('Progman', 'WorkerW', 'Shell_TrayWnd', 'Shell_SecondaryTrayWnd', 'SysListView32' -contains $cls) { 'desktop' } else { 'app' }
    $c = @{ kind = $kind; exe = $exe; full = $false; fullAt = 0 }
    if ($fgCache.Count -gt 400) { $fgCache.Clear() }
    $fgCache[$key] = $c
  }
  return $c
}
function FgInfo($fgH = [IntPtr]::Zero) {
  $h = if ($fgH -ne [IntPtr]::Zero) { $fgH } else { [FG]::GetForegroundWindow() }
  if ($h -eq [IntPtr]::Zero) { return @{ kind = 'desktop'; exe = ''; full = $false } }
  $c = WinInfo $h
  $activeH = $h
  $stale = ($c.kind -eq 'app') -and ([FG]::IsIconic($h) -or (-not [FG]::IsWindowVisible($h)) -or [FG]::IsCloaked($h))
  if ($c.kind -eq 'self' -or $stale) {
    # Island itself / minimized window is "foreground": look at what is actually visible underneath.
    $appH = [FG]::FindActiveApp([uint32]$ownPid)
    if ($appH -eq [IntPtr]::Zero) { return @{ kind = 'desktop'; exe = ''; full = $false } }
    $activeH = $appH
    $c = WinInfo $appH
  }
  if ($c.kind -eq 'app') {
    $now = [Environment]::TickCount
    if (($now - $c.fullAt) -ge 450 -or $c.fullAt -eq 0) {
      $c.fullAt = $now
      $full = $false
      if (-not [FG]::IsZoomed($activeH) -and [FG]::IsWindowVisible($activeH)) {
        try {
          $r = New-Object WRECT
          if ([FG]::GetWindowRect($activeH, [ref]$r)) {
            $mi = New-Object WMONITORINFO
            $mi.cbSize = [System.Runtime.InteropServices.Marshal]::SizeOf($mi)
            $mon = [FG]::MonitorFromWindow($activeH, 2)
            if ([FG]::GetMonitorInfo($mon, [ref]$mi)) {
              $m = $mi.rcMonitor
              $covers = ([Math]::Abs($r.Left - $m.Left) -le 2) -and ([Math]::Abs($r.Top - $m.Top) -le 2) -and
                        ([Math]::Abs($r.Right - $m.Right) -le 2) -and ([Math]::Abs($r.Bottom - $m.Bottom) -le 2)
              $full = [bool]$covers
            }
          }
        } catch { }
      }
      $c.full = $full
    }
  }
  return @{ kind = $c.kind; exe = $c.exe; full = [bool]$c.full }
}
$asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0]
function Await($op, $type) { $t = $asTask.MakeGenericMethod($type).Invoke($null, @($op)); $t.Wait(-1) | Out-Null; $t.Result }
$M = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType = WindowsRuntime]
$null = [Windows.Storage.Streams.IRandomAccessStreamWithContentType, Windows.Storage.Streams, ContentType = WindowsRuntime]
$null = [Windows.Storage.Streams.IInputStream, Windows.Storage.Streams, ContentType = WindowsRuntime]
$asStreamForRead = [System.IO.WindowsRuntimeStreamExtensions].GetMethod('AsStreamForRead', [type[]]@([Windows.Storage.Streams.IInputStream]))
function ThumbBytes($ref) {
  $st = Await ($ref.OpenReadAsync()) ([Windows.Storage.Streams.IRandomAccessStreamWithContentType])
  if (-not $st) { return $null }
  $ns = $asStreamForRead.Invoke($null, @($st))
  $ms = New-Object System.IO.MemoryStream
  $ns.CopyTo($ms)
  $bytes = $ms.ToArray()
  if ($bytes.Length -eq 0 -or $bytes.Length -gt 2097152) { return $null }
  return $bytes
}
function MimeOf($b) {
  if ($b.Length -ge 8 -and $b[0] -eq 0x89 -and $b[1] -eq 0x50 -and $b[2] -eq 0x4E -and $b[3] -eq 0x47) { return 'image/png' }
  if ($b.Length -ge 2 -and $b[0] -eq 0xFF -and $b[1] -eq 0xD8) { return 'image/jpeg' }
  if ($b.Length -ge 12 -and $b[0] -eq 0x52 -and $b[1] -eq 0x49 -and $b[2] -eq 0x46 -and $b[3] -eq 0x46) { return 'image/webp' }
  if ($b.Length -ge 4 -and $b[0] -eq 0x47 -and $b[1] -eq 0x49 -and $b[2] -eq 0x46) { return 'image/gif' }
  return 'image/jpeg'
}
$mgr = Await ($M::RequestAsync()) $M
$lastKey = $null; $thumb = ''; $mime = ''; $tries = 0; $sent = $false; $n = 0
$media = $null; $lastFgKey = ''; $lastRefresh = 0
while ($true) {
  try {
    $fg = FgInfo
    $fgKey = "$($fg.kind)|$($fg.exe)|$($fg.full)"
    $tick = [Environment]::TickCount
    $refresh = ($null -eq $media) -or (($tick - $lastRefresh) -ge 380)
    if ($refresh) {
      $lastRefresh = $tick
      $s = $mgr.GetCurrentSession()
      if (-not $s) {
        $lastKey = $null
        $media = [ordered]@{ none = $true }
      }
      else {
        $p = Await ($s.TryGetMediaPropertiesAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties])
        $info = $s.GetPlaybackInfo(); $tl = $s.GetTimelineProperties()
        $appId = ''
        try { $appId = [string]$s.SourceAppUserModelId } catch { }
        $key = "$appId|$($p.Title)|$($p.Artist)"
        $o = [ordered]@{
          title = [string]$p.Title; artist = [string]$p.Artist; album = [string]$p.AlbumTitle
          app = $appId; status = $info.PlaybackStatus.ToString()
          pos = [math]::Round($tl.Position.TotalSeconds, 2)
          dur = [math]::Round(($tl.EndTime - $tl.StartTime).TotalSeconds, 2)
        }
        if ($key -ne $lastKey) { $lastKey = $key; $thumb = ''; $mime = ''; $tries = 0; $sent = $false; $o['new'] = $true }
        if (-not $thumb -and $tries -lt 15 -and $p.Thumbnail) {
          $tries++
          try {
            $bytes = ThumbBytes $p.Thumbnail
            if ($bytes) {
              $mime = MimeOf $bytes
              $thumb = [Convert]::ToBase64String($bytes)
            }
          } catch { }
        }
        if ($thumb -and -not $sent) { $sent = $true; $o['thumb'] = $thumb; $o['mime'] = $mime }
        $o['tries'] = $tries
        $media = $o
      }
      $media['fg'] = $fg.kind
      $media['exe'] = $fg.exe
      $media['full'] = $fg.full
      Write-Output ($media | ConvertTo-Json -Compress)
      $lastFgKey = $fgKey
    }
    elseif ($fgKey -ne $lastFgKey) {
      $u = [ordered]@{ fgOnly = $true; fg = $fg.kind; exe = $fg.exe; full = $fg.full }
      Write-Output ($u | ConvertTo-Json -Compress)
      $lastFgKey = $fgKey
    }
  } catch { }
  $n++; if ($n % 300 -eq 0) { [GC]::Collect() }
  Start-Sleep -Milliseconds 140
}
