// QEMU süreçlerinin CPU zamanı ve bellek kullanımını ölçer (platforma göre).
//   Linux  : /proc/<pid>/stat ve statm
//   macOS  : ps
//   Windows: tek bir kalıcı PowerShell süreci (her ölçümde yeni süreç açmamak için)
'use strict';
const fs = require('fs');
const { spawn, execFile } = require('child_process');
const readline = require('readline');

const TICKS = 100; // Linux USER_HZ (neredeyse her zaman 100)
const PAGE = 4096;

function linuxSample(pids) {
  const out = new Map();
  for (const pid of pids) {
    try {
      const stat = fs.readFileSync(`/proc/${pid}/stat`, 'utf8');
      const f = stat.slice(stat.lastIndexOf(')') + 2).split(' '); // komut adı boşluk içerebilir
      const cpuMs = ((+f[11] + +f[12]) / TICKS) * 1000; // utime + stime
      const rss = +fs.readFileSync(`/proc/${pid}/statm`, 'utf8').split(' ')[1] * PAGE;
      out.set(pid, { cpuMs, rss });
    } catch { /* süreç bitmiş */ }
  }
  return Promise.resolve(out);
}

function macSample(pids) {
  return new Promise((resolve) => {
    if (!pids.length) return resolve(new Map());
    execFile('ps', ['-o', 'pid=,time=,rss=', '-p', pids.join(',')], (err, stdout) => {
      const out = new Map();
      for (const line of String(stdout || '').trim().split('\n')) {
        const [pid, time, rss] = line.trim().split(/\s+/); if (!pid) continue;
        const parts = time.split(/[-:]/).map(Number).reverse(); // ss.ss, mm, hh, dd
        const sec = (parts[0] || 0) + (parts[1] || 0) * 60 + (parts[2] || 0) * 3600 + (parts[3] || 0) * 86400;
        out.set(+pid, { cpuMs: sec * 1000, rss: +rss * 1024 });
      }
      resolve(out);
    });
  });
}

class WinSampler {
  constructor() { this.ps = null; this.queue = []; }
  start() {
    const script = `$ErrorActionPreference='SilentlyContinue'
while(($line=[Console]::In.ReadLine()) -ne $null){
  $ids=@($line -split ',' | Where-Object { $_ } | ForEach-Object { [int]$_ })
  $o=@(); if($ids.Count){ foreach($p in (Get-Process -Id $ids)){ $o += ('{0} {1} {2}' -f $p.Id,[int64]$p.TotalProcessorTime.TotalMilliseconds,$p.WorkingSet64) } }
  [Console]::Out.WriteLine(($o -join ';')); [Console]::Out.Flush()
}`;
    this.ps = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')], { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] });
    this.ps.on('exit', () => { this.ps = null; this.queue.splice(0).forEach((r) => r(new Map())); });
    readline.createInterface({ input: this.ps.stdout }).on('line', (line) => {
      const out = new Map();
      for (const rec of line.split(';')) { const [pid, ms, ws] = rec.trim().split(' '); if (pid) out.set(+pid, { cpuMs: +ms, rss: +ws }); }
      const r = this.queue.shift(); if (r) r(out);
    });
  }
  sample(pids) {
    if (!this.ps) this.start();
    return new Promise((resolve) => {
      this.queue.push(resolve);
      try { this.ps.stdin.write(pids.join(',') + '\n'); } catch { resolve(new Map()); }
      setTimeout(() => { const i = this.queue.indexOf(resolve); if (i >= 0) { this.queue.splice(i, 1); resolve(new Map()); } }, 3000);
    });
  }
  stop() { if (this.ps) this.ps.kill(); }
}

let win = null;
function sampleProcesses(pids) {
  if (process.platform === 'linux') return linuxSample(pids);
  if (process.platform === 'darwin') return macSample(pids);
  if (process.platform === 'win32') { win ||= new WinSampler(); return win.sample(pids); }
  return Promise.resolve(new Map());
}
function stopSampler() { if (win) win.stop(); }

/** İki ölçüm arasındaki farkı yüzdeye/hıza çevir */
function diff(prev, cur, ms, vcpus) {
  const cpu = prev ? Math.max(0, Math.min(100, ((cur.cpuMs - prev.cpuMs) / (ms * Math.max(1, vcpus))) * 100)) : 0;
  const rd = prev ? Math.max(0, ((cur.rd - prev.rd) / ms) * 1000) : 0;
  const wr = prev ? Math.max(0, ((cur.wr - prev.wr) / ms) * 1000) : 0;
  return { cpu: Math.round(cpu), ramMB: Math.round(cur.rss / 1048576), diskReadBps: Math.round(rd), diskWriteBps: Math.round(wr) };
}

module.exports = { sampleProcesses, stopSampler, diff };
