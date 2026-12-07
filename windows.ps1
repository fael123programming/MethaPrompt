param([ValidateSet('capture','paste')][string]$Action, [long]$Handle = 0)
Add-Type @"
using System;
using System.Runtime.InteropServices;
public static class Native {
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern bool IsWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] public static extern bool ShowWindowAsync(IntPtr h, int n);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern void keybd_event(byte key, byte scan, uint flags, UIntPtr extra);
}
"@
if ($Action -eq 'capture') {
  [Native]::GetForegroundWindow().ToInt64()
  exit 0
}
$target = [IntPtr]::new($Handle)
if ($Handle -eq 0 -or -not [Native]::IsWindow($target)) { exit 2 }
if ([Native]::IsIconic($target)) { [void][Native]::ShowWindowAsync($target, 9) }
[void][Native]::SetForegroundWindow($target)
Start-Sleep -Milliseconds 120
if ([Native]::GetForegroundWindow() -ne $target) { exit 3 }
# Release modifier keys left over from interacting with MethaPrompt, then paste.
[Native]::keybd_event(0x11, 0, 0, [UIntPtr]::Zero)
[Native]::keybd_event(0x56, 0, 0, [UIntPtr]::Zero)
[Native]::keybd_event(0x56, 0, 2, [UIntPtr]::Zero)
[Native]::keybd_event(0x11, 0, 2, [UIntPtr]::Zero)
