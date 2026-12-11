using System;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

// Small Windows-only helper: it watches foreground changes or sends one paste.
// It never receives prompt text and records only window and process identifiers.
internal static class Program
{
    private const uint EVENT_SYSTEM_FOREGROUND = 3;
    private const uint WINEVENT_OUTOFCONTEXT = 0;
    private const uint INPUT_KEYBOARD = 1;
    private const uint KEYEVENTF_KEYUP = 2;
    private static WinEventProc callback;
    private static uint ownerPid;

    private delegate void WinEventProc(IntPtr hook, uint eventType, IntPtr hwnd, int objectId, int childId, uint thread, uint time);
    [DllImport("user32.dll")] private static extern IntPtr SetWinEventHook(uint min, uint max, IntPtr module, WinEventProc proc, uint processId, uint threadId, uint flags);
    [DllImport("user32.dll")] private static extern bool UnhookWinEvent(IntPtr hook);
    [DllImport("user32.dll")] private static extern int GetMessage(out MSG message, IntPtr window, uint min, uint max);
    [DllImport("user32.dll")] private static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] private static extern uint GetWindowThreadProcessId(IntPtr window, out uint processId);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] private static extern int GetClassName(IntPtr window, StringBuilder name, int max);
    [DllImport("user32.dll")] private static extern bool IsWindow(IntPtr window);
    [DllImport("user32.dll")] private static extern bool IsWindowVisible(IntPtr window);
    [DllImport("user32.dll")] private static extern bool IsWindowEnabled(IntPtr window);
    [DllImport("user32.dll")] private static extern bool IsIconic(IntPtr window);
    [DllImport("user32.dll")] private static extern bool ShowWindowAsync(IntPtr window, int command);
    [DllImport("user32.dll")] private static extern bool SetForegroundWindow(IntPtr window);
    [DllImport("user32.dll")] private static extern short GetAsyncKeyState(int key);
    [DllImport("user32.dll", SetLastError = true)] private static extern uint SendInput(uint count, INPUT[] inputs, int size);

    [StructLayout(LayoutKind.Sequential)] private struct POINT { public int x, y; }
    [StructLayout(LayoutKind.Sequential)] private struct MSG { public IntPtr hwnd; public uint message; public UIntPtr wParam; public IntPtr lParam; public uint time; public POINT pt; public uint lPrivate; }
    [StructLayout(LayoutKind.Sequential)] private struct MOUSEINPUT { public int dx, dy; public uint mouseData, flags, time; public UIntPtr extra; }
    [StructLayout(LayoutKind.Sequential)] private struct KEYBDINPUT { public ushort vk, scan; public uint flags, time; public UIntPtr extra; }
    [StructLayout(LayoutKind.Sequential)] private struct HARDWAREINPUT { public uint message; public ushort low, high; }
    [StructLayout(LayoutKind.Explicit)] private struct INPUTUNION { [FieldOffset(0)] public MOUSEINPUT mouse; [FieldOffset(0)] public KEYBDINPUT keyboard; [FieldOffset(0)] public HARDWAREINPUT hardware; }
    [StructLayout(LayoutKind.Sequential)] private struct INPUT { public uint type; public INPUTUNION data; }

    private static void ReportWindow(IntPtr window)
    {
        if (window == IntPtr.Zero || !IsWindowVisible(window)) return;
        uint pid; GetWindowThreadProcessId(window, out pid);
        if (pid == 0 || pid == ownerPid || pid == (uint)Process.GetCurrentProcess().Id) return;
        StringBuilder name = new StringBuilder(256);
        GetClassName(window, name, name.Capacity);
        string cls = name.ToString();
        // Activating the taskbar immediately before the panel must not erase the target.
        if (cls == "Shell_TrayWnd" || cls == "Shell_SecondaryTrayWnd") return;
        // The desktop is not a text target; never retain a stale application after it is focused.
        if (cls == "Progman" || cls == "WorkerW") { Console.WriteLine("CLEAR"); return; }
        Console.WriteLine("TARGET " + window.ToInt64() + " " + pid);
    }
    private static void OnForeground(IntPtr hook, uint kind, IntPtr window, int objectId, int childId, uint thread, uint time)
    {
        if (objectId == 0 && childId == 0) ReportWindow(window);
    }
    private static void ExitWhenOwnerCloses(int pid)
    {
        Thread thread = new Thread(delegate() {
            try { using (Process process = Process.GetProcessById(pid)) process.WaitForExit(); } catch { }
            Environment.Exit(0);
        });
        thread.IsBackground = true;
        thread.Start();
    }
    private static int Watch(int pid)
    {
        ownerPid = (uint)pid;
        ExitWhenOwnerCloses(pid);
        callback = new WinEventProc(OnForeground);
        IntPtr hook = SetWinEventHook(EVENT_SYSTEM_FOREGROUND, EVENT_SYSTEM_FOREGROUND, IntPtr.Zero, callback, 0, 0, WINEVENT_OUTOFCONTEXT);
        if (hook == IntPtr.Zero) return 2;
        Console.WriteLine("READY");
        ReportWindow(GetForegroundWindow());
        MSG message;
        while (GetMessage(out message, IntPtr.Zero, 0, 0) > 0) { }
        UnhookWinEvent(hook);
        return 0;
    }
    private static bool ValidTarget(IntPtr target, uint expectedPid)
    {
        uint actualPid;
        GetWindowThreadProcessId(target, out actualPid);
        return expectedPid != 0 && actualPid == expectedPid && IsWindow(target) && IsWindowVisible(target) && IsWindowEnabled(target);
    }
    private static bool ModifiersReleased()
    {
        foreach (int key in new int[] { 0x10, 0x11, 0x12, 0x5b, 0x5c })
            if ((GetAsyncKeyState(key) & 0x8000) != 0) return false;
        return true;
    }
    private static INPUT Key(ushort key, uint flags)
    {
        INPUT input = new INPUT(); input.type = INPUT_KEYBOARD;
        input.data.keyboard.vk = key; input.data.keyboard.flags = flags;
        return input;
    }
    private static int Paste(IntPtr target, uint expectedPid, IntPtr panel)
    {
        if (!ValidTarget(target, expectedPid)) return 2;
        // Started while the MethaPrompt panel has foreground rights; wait until it is minimized.
        Console.WriteLine("READY");
        if (Console.ReadLine() != "GO") return 3;
        if (!ValidTarget(target, expectedPid)) return 2;
        IntPtr current = GetForegroundWindow();
        if (current != target && current != panel) return 4;
        if (IsIconic(target)) ShowWindowAsync(target, 9);
        if (current != target) SetForegroundWindow(target);
        Stopwatch timer = Stopwatch.StartNew();
        while (timer.ElapsedMilliseconds < 1500)
        {
            current = GetForegroundWindow();
            if (current != panel && current != target) return 4;
            if (current == target && ModifiersReleased()) break;
            Thread.Sleep(20);
        }
        if (GetForegroundWindow() != target || !ModifiersReleased() || !ValidTarget(target, expectedPid)) return 5;
        INPUT[] keys = new INPUT[] { Key(0x11, 0), Key(0x56, 0), Key(0x56, KEYEVENTF_KEYUP), Key(0x11, KEYEVENTF_KEYUP) };
        uint sent = SendInput((uint)keys.Length, keys, Marshal.SizeOf(typeof(INPUT)));
        if (sent > 0 && sent < keys.Length)
        {
            // Only release keys whose key-up event was not sent. Windows can reject
            // even this cleanup, but leaving Ctrl pressed would affect later input.
            INPUT[] release = sent == 2
                ? new INPUT[] { Key(0x56, KEYEVENTF_KEYUP), Key(0x11, KEYEVENTF_KEYUP) }
                : new INPUT[] { Key(0x11, KEYEVENTF_KEYUP) };
            SendInput((uint)release.Length, release, Marshal.SizeOf(typeof(INPUT)));
        }
        return sent == keys.Length ? 0 : 6;
    }
    private static int Main(string[] args)
    {
        try {
            int pid; long handle, panel;
            if (args.Length == 2 && args[0] == "watch" && Int32.TryParse(args[1], out pid)) return Watch(pid);
            if (args.Length == 4 && args[0] == "paste" && Int64.TryParse(args[1], out handle) && Int32.TryParse(args[2], out pid) && Int64.TryParse(args[3], out panel)) return Paste(new IntPtr(handle), (uint)pid, new IntPtr(panel));
            return 1;
        } catch { return 1; }
    }
}
