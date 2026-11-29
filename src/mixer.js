// VM başına ses düzeyi (Q185). QEMU'da çalışırken ses düzeyi komutu yok; bu yüzden ana makinenin
// karıştırıcısında QEMU sürecinin ses oturumu ayarlanır:
//  - Windows: Core Audio (IAudioSessionManager2 → ISimpleAudioVolume), PowerShell + C# ile
//  - Linux: PulseAudio / PipeWire (pactl sink-input)
// Oturum ancak misafir ses çalmaya başlayınca oluşur; bulunamazsa false döner (çağıran sonra yeniden dener).
'use strict';
const { execFile } = require('child_process');

const run = (cmd, args, timeout = 8000) => new Promise((res) => execFile(cmd, args, { timeout, windowsHide: true }, (err, out) => res(err ? null : String(out))));

const PS_CODE = `
using System; using System.Runtime.InteropServices;
[ComImport, Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDeviceEnumerator { int EnumAudioEndpoints(int a, int b, out IntPtr c); [PreserveSig] int GetDefaultAudioEndpoint(int dataFlow, int role, out IMMDevice d); }
[ComImport, Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDevice { [PreserveSig] int Activate(ref Guid iid, int ctx, IntPtr p, [MarshalAs(UnmanagedType.IUnknown)] out object o); }
[ComImport, Guid("77AA99A0-1BD6-484F-8BC7-2C654C9A9B6F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IAudioSessionManager2 { int GetAudioSessionControl(IntPtr a, int b, out IntPtr c); int GetSimpleAudioVolume(IntPtr a, int b, out IntPtr c); [PreserveSig] int GetSessionEnumerator(out IAudioSessionEnumerator e); }
[ComImport, Guid("E2F5BB11-0570-40CA-ACDD-3AA01277DEE8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IAudioSessionEnumerator { [PreserveSig] int GetCount(out int n); [PreserveSig] int GetSession(int i, [MarshalAs(UnmanagedType.IUnknown)] out object s); }
[ComImport, Guid("bfb7ff88-7239-4fc9-8fa2-07c950be9c6d"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IAudioSessionControl2 {
  int GetState(out int s); int GetDisplayName(out IntPtr s); int SetDisplayName(string s, ref Guid g); int GetIconPath(out IntPtr s); int SetIconPath(string s, ref Guid g);
  int GetGroupingParam(out Guid g); int SetGroupingParam(ref Guid a, ref Guid b); int RegisterAudioSessionNotification(IntPtr n); int UnregisterAudioSessionNotification(IntPtr n);
  int GetSessionIdentifier(out IntPtr s); int GetSessionInstanceIdentifier(out IntPtr s); [PreserveSig] int GetProcessId(out uint pid); }
[ComImport, Guid("87CE5498-68D6-44E5-9215-6DA47EF883D8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface ISimpleAudioVolume { [PreserveSig] int SetMasterVolume(float v, ref Guid g); [PreserveSig] int GetMasterVolume(out float v); [PreserveSig] int SetMute(bool m, ref Guid g); [PreserveSig] int GetMute(out bool m); }
[ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class MMDeviceEnumeratorCo {}
public static class RVMixer {
  public static int Set(uint pid, float level, bool mute) {
    var en = (IMMDeviceEnumerator)(new MMDeviceEnumeratorCo()); IMMDevice dev; if (en.GetDefaultAudioEndpoint(0, 1, out dev) != 0) return 0;
    Guid iid = typeof(IAudioSessionManager2).GUID; object o; if (dev.Activate(ref iid, 23, IntPtr.Zero, out o) != 0) return 0;
    IAudioSessionEnumerator se; ((IAudioSessionManager2)o).GetSessionEnumerator(out se);
    int n; se.GetCount(out n); int hit = 0; Guid g = Guid.Empty;
    for (int i = 0; i < n; i++) { object s; se.GetSession(i, out s); uint p; ((IAudioSessionControl2)s).GetProcessId(out p);
      if (p == pid) { var v = (ISimpleAudioVolume)s; v.SetMasterVolume(level, ref g); v.SetMute(mute, ref g); hit++; } }
    return hit;
  }
}`;

/** Sürecin ses düzeyi (0–100) ve sessizliği. Başarılıysa true. */
async function setVolume(pid, level, mute = false) {
  if (!pid) return false;
  const lv = Math.max(0, Math.min(100, Math.round(+level || 0)));
  if (process.platform === 'win32') {
    const script = `Add-Type -TypeDefinition @'\n${PS_CODE}\n'@ -Language CSharp; [RVMixer]::Set(${pid}, ${(lv / 100).toFixed(2)}, $${mute ? 'true' : 'false'})`;
    const out = await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script], 15000);
    return !!out && +out.trim() > 0;
  }
  if (process.platform === 'linux') {
    const out = await run('pactl', ['list', 'sink-inputs']); if (!out) return false;
    const ids = [];
    for (const block of out.split(/\n(?=Sink Input #)/)) {
      const m = /Sink Input #(\d+)/.exec(block);
      if (m && new RegExp(`application\\.process\\.id = "${pid}"`).test(block)) ids.push(m[1]);
    }
    for (const i of ids) { await run('pactl', ['set-sink-input-volume', i, `${lv}%`]); await run('pactl', ['set-sink-input-mute', i, mute ? '1' : '0']); }
    return ids.length > 0;
  }
  return false; // macOS: uygulama başına ses düzeyi yok
}

module.exports = { setVolume };
