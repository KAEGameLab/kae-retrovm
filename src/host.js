// Ana makine bilgisi: QEMU yolu, UEFI ürün yazılımları, donanım hızlandırma, swtpm.
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile } = require('child_process');

const exists = (p) => { try { return !!p && fs.statSync(p).isFile(); } catch { return false; } };
const first = (list) => list.find(exists) || null;

/** Paketle gelen QEMU (resources/qemu) önce, sonra sistemdeki QEMU. */
function findQemuDir(appRoot, resourcesPath) {
  const exe = process.platform === 'win32' ? '.exe' : '';
  const candidates = [
    resourcesPath && path.join(resourcesPath, 'qemu'),
    path.join(appRoot, 'vendor', 'qemu', process.platform),
    process.platform === 'win32' && 'C:\\Program Files\\qemu',
    process.platform === 'darwin' && '/opt/homebrew/bin',
    process.platform === 'darwin' && '/usr/local/bin',
    '/usr/bin', '/usr/local/bin',
  ].filter(Boolean);
  for (const dir of candidates) if (exists(path.join(dir, `qemu-system-x86_64${exe}`))) return dir;
  return null;
}

function findFirmware(qemuDir) {
  const share = qemuDir ? [path.join(qemuDir, 'share'), path.join(qemuDir, '..', 'share', 'qemu')] : [];
  const look = (names) => first([...share.flatMap((d) => names.map((n) => path.join(d, n))), ...names.filter((n) => path.isAbsolute(n))]);
  return {
    x86_64: {
      code: look(['edk2-x86_64-code.fd', '/usr/share/OVMF/OVMF_CODE_4M.fd', '/usr/share/edk2/ovmf/OVMF_CODE.fd', '/usr/share/qemu/edk2-x86_64-code.fd']),
      secureCode: look(['edk2-x86_64-secure-code.fd', '/usr/share/OVMF/OVMF_CODE_4M.secboot.fd', '/usr/share/edk2/ovmf/OVMF_CODE.secboot.fd']),
      vars: look(['edk2-i386-vars.fd', '/usr/share/OVMF/OVMF_VARS_4M.fd', '/usr/share/edk2/ovmf/OVMF_VARS.fd']),
      secureVars: look(['/usr/share/OVMF/OVMF_VARS_4M.ms.fd', 'edk2-i386-vars.fd', '/usr/share/edk2/ovmf/OVMF_VARS.secboot.fd']),
    },
    aarch64: {
      code: look(['edk2-aarch64-code.fd', '/usr/share/AAVMF/AAVMF_CODE.fd', '/usr/share/qemu/edk2-aarch64-code.fd']),
      vars: look(['edk2-arm-vars.fd', '/usr/share/AAVMF/AAVMF_VARS.fd']),
    },
    riscv64: {
      code: look(['edk2-riscv-code.fd', '/usr/share/qemu/edk2-riscv-code.fd']),
      vars: look(['edk2-riscv-vars.fd', '/usr/share/qemu/edk2-riscv-vars.fd']),
    },
  };
}

function run(cmd, args, timeout = 4000) {
  return new Promise((resolve) => execFile(cmd, args, { timeout, windowsHide: true }, (err, stdout, stderr) => resolve({ err, out: String(stdout || '') + String(stderr || '') })));
}

/** Kullanılabilir hızlandırıcıyı bul: Windows→WHPX, Linux→KVM, macOS→HVF, yoksa TCG. */
async function detectAccel(qemuDir) {
  if (process.platform === 'linux') {
    try { fs.accessSync('/dev/kvm', fs.constants.R_OK | fs.constants.W_OK); return { accel: 'kvm', label: 'KVM' }; } catch { return { accel: 'tcg', label: 'Yok (TCG)', hint: 'kvm' }; }
  }
  if (process.platform === 'darwin') return { accel: 'hvf', label: 'Hypervisor.framework' };
  if (process.platform === 'win32') {
    const bin = path.join(qemuDir || '', 'qemu-system-x86_64.exe');
    const r = await run(bin, ['-accel', 'help']);
    // WHPX derlemede var mı ve Windows Hypervisor Platform açık mı? Kısa bir deneme yaparak anlarız.
    if (/whpx/i.test(r.out)) {
      const t = await run(bin, ['-accel', 'whpx', '-machine', 'none', '-display', 'none', '-S', '-qmp', 'stdio'], 2500);
      if (!/(No accelerator found|failed to initialize whpx|WHPX: No accelerator)/i.test(t.out)) return { accel: 'whpx', label: 'WHPX' };
    }
    return { accel: 'tcg', label: 'Yok (TCG)', hint: 'whpx' };
  }
  return { accel: 'tcg', label: 'Yok (TCG)' };
}

function findSwtpm(qemuDir) {
  const exe = process.platform === 'win32' ? '.exe' : '';
  return first([qemuDir && path.join(qemuDir, `swtpm${exe}`), '/usr/bin/swtpm', '/usr/local/bin/swtpm', '/opt/homebrew/bin/swtpm']);
}

function hostSummary() {
  return { ram: Math.floor(os.totalmem() / 1048576), cpus: os.cpus().length, platform: process.platform, arch: process.arch };
}

/** Diskte boş alan (GB) — Node 18.15+ fs.statfs */
async function freeDiskGB(dir) {
  try { const s = await fs.promises.statfs(dir); return Math.floor((s.bavail * s.bsize) / 1073741824); } catch { return null; }
}

module.exports = { findQemuDir, findFirmware, detectAccel, findSwtpm, hostSummary, freeDiskGB, run };
