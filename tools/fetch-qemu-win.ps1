# Windows paketine gömülecek QEMU'yu indirir ve vendor\qemu\win32 klasörüne çıkarır (GitHub Actions'ta çalışır).
$ErrorActionPreference = 'Stop'
$base = 'https://qemu.weilnetz.de/w64/'
$html = (Invoke-WebRequest $base -UseBasicParsing).Content
$name = [regex]::Matches($html, 'qemu-w64-setup-\d{8}\.exe') | ForEach-Object { $_.Value } | Sort-Object -Unique | Select-Object -Last 1
if (-not $name) { throw 'QEMU kurulum dosyası bulunamadı' }
Write-Host "QEMU indiriliyor: $name"
Invoke-WebRequest ($base + $name) -OutFile qemu-setup.exe
$out = 'vendor\qemu\win32'
if (Test-Path $out) { Remove-Item $out -Recurse -Force }
7z x qemu-setup.exe "-o$out" -y | Out-Null
Remove-Item "$out\`$PLUGINSDIR", "$out\qemu-uninstall.exe" -Recurse -Force -ErrorAction SilentlyContinue
# Yalnızca RetroVM'in kullandığı mimarileri tut (paket boyutunu küçültür)
$keep = @('x86_64', 'i386', 'aarch64', 'ppc', 'm68k', 'riscv64')
Get-ChildItem $out -Filter 'qemu-system-*.exe' | Where-Object {
  $arch = $_.BaseName -replace '^qemu-system-', '' -replace 'w$', ''
  $keep -notcontains $arch
} | Remove-Item -Force
Get-ChildItem $out -Filter 'qemu-system-*w.exe' | Remove-Item -Force   # konsolsuz kopyalar gereksiz
if (-not (Test-Path "$out\qemu-system-x86_64.exe")) { throw 'qemu-system-x86_64.exe çıkarılamadı' }
"{0:N0} MB" -f ((Get-ChildItem $out -Recurse | Measure-Object Length -Sum).Sum / 1MB) | Write-Host
