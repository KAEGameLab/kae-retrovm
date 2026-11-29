# RetroVM pano ajanı (Windows misafir) — by KAE Labs
# Resim ve dosyaları ana makineyle paylaşır. Metin panosu SPICE ajanıyla zaten çalışır.
# Paylaşım: Z:\Gelen Dosyalar\.pano  (RetroVM-Kur.cmd Z: sürücüsünü bağlar)
#   gelen.json + gelen.png / gelen\*   : ana makineden misafire
#   giden.json + giden.png / giden\*   : misafirden ana makineye
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
$ErrorActionPreference = 'SilentlyContinue'
$dir = 'Z:\Gelen Dosyalar\.pano'
$lastIn = ''; $lastOutHash = ''
$md5 = [System.Security.Cryptography.MD5]::Create()
function Hash([byte[]]$b) { [BitConverter]::ToString($md5.ComputeHash($b)) }

while ($true) {
  Start-Sleep -Milliseconds 1200
  if (-not (Test-Path $dir)) { continue }
  # --- ana makine → misafir ---
  $inJson = Join-Path $dir 'gelen.json'
  if (Test-Path $inJson) {
    $raw = Get-Content $inJson -Raw
    if ($raw -ne $lastIn) {
      $lastIn = $raw; $j = $raw | ConvertFrom-Json
      if ($j.type -eq 'resim') {
        $bytes = [IO.File]::ReadAllBytes((Join-Path $dir 'gelen.png'))
        $ms = New-Object IO.MemoryStream(,$bytes); $img = [Drawing.Image]::FromStream($ms)
        [Windows.Forms.Clipboard]::SetImage($img); $lastOutHash = Hash $bytes
      } elseif ($j.type -eq 'dosya') {
        $local = Join-Path $env:USERPROFILE 'RetroVM Pano'; New-Item -ItemType Directory -Force $local | Out-Null
        $list = New-Object Collections.Specialized.StringCollection
        foreach ($n in $j.files) { $src = Join-Path (Join-Path $dir 'gelen') $n; $dst = Join-Path $local $n; Copy-Item $src $dst -Force; [void]$list.Add($dst) }
        [Windows.Forms.Clipboard]::SetFileDropList($list); $lastOutHash = 'dosya:' + ($j.files -join '|')
      }
    }
  }
  # --- misafir → ana makine ---
  if ([Windows.Forms.Clipboard]::ContainsImage()) {
    $img = [Windows.Forms.Clipboard]::GetImage(); $ms = New-Object IO.MemoryStream
    $img.Save($ms, [Drawing.Imaging.ImageFormat]::Png); $bytes = $ms.ToArray(); $h = Hash $bytes
    if ($h -ne $lastOutHash) {
      $lastOutHash = $h; [IO.File]::WriteAllBytes((Join-Path $dir 'giden.png'), $bytes)
      @{ type = 'resim'; at = [DateTimeOffset]::Now.ToUnixTimeMilliseconds() } | ConvertTo-Json | Set-Content (Join-Path $dir 'giden.json') -Encoding UTF8
    }
  } elseif ([Windows.Forms.Clipboard]::ContainsFileDropList()) {
    $files = @([Windows.Forms.Clipboard]::GetFileDropList()) | Where-Object { Test-Path $_ -PathType Leaf } | Select-Object -First 20
    $h = 'dosya:' + (($files | ForEach-Object { Split-Path $_ -Leaf }) -join '|')
    if ($files.Count -gt 0 -and $h -ne $lastOutHash) {
      $lastOutHash = $h; $out = Join-Path $dir 'giden'; Remove-Item $out -Recurse -Force; New-Item -ItemType Directory -Force $out | Out-Null
      foreach ($f in $files) { Copy-Item $f $out -Force }
      @{ type = 'dosya'; files = @($files | ForEach-Object { Split-Path $_ -Leaf }); at = [DateTimeOffset]::Now.ToUnixTimeMilliseconds() } | ConvertTo-Json | Set-Content (Join-Path $dir 'giden.json') -Encoding UTF8
    }
  }
}
