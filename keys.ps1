$ErrorActionPreference = 'SilentlyContinue'
[Console]::Out.WriteLine('ready')
Add-Type @'
using System;
using System.Runtime.InteropServices;
public class Kbd {
  [DllImport("user32.dll")] public static extern void keybd_event(byte b, byte s, uint f, UIntPtr e);
}
'@
while ($true) {
  $line = [Console]::In.ReadLine()
  if ($null -eq $line) { break }
  foreach ($p in $line.Split(',')) {
    $v = 0
    if ([int]::TryParse($p.Trim(), [ref]$v) -and $v -gt 0 -and $v -lt 256) {
      [Kbd]::keybd_event([byte]$v, 0, 0, [UIntPtr]::Zero)
      [Kbd]::keybd_event([byte]$v, 0, 2, [UIntPtr]::Zero)
    }
  }
}