@echo off
rem RetroVM Misafir Eklentileri - Windows kurulumu (by KAE Labs)
chcp 65001 >nul
title RetroVM Misafir Eklentileri
net session >nul 2>&1
if errorlevel 1 (
  echo Bu betigi "Yonetici olarak calistir" ile acin.
  pause
  exit /b 1
)
echo [1/4] VirtIO suruculeri kuruluyor...
if exist "%~dp0virtio-win-guest-tools.exe" (
  "%~dp0virtio-win-guest-tools.exe" /install /passive /norestart
) else (
  echo     virtio-win-guest-tools.exe bulunamadi, atlaniyor.
)
echo [2/4] SPICE araclari (pano, otomatik cozunurluk) kuruluyor...
if exist "%~dp0spice-guest-tools.exe" (
  "%~dp0spice-guest-tools.exe" /S
) else (
  echo     spice-guest-tools.exe bulunamadi, atlaniyor.
)
echo [3/4] Paylasilan klasor istemcisi (WebClient) hazirlaniyor...
sc config WebClient start= auto >nul
net start WebClient >nul 2>&1
reg add "HKLM\SYSTEM\CurrentControlSet\Services\WebClient\Parameters" /v FileSizeLimitInBytes /t REG_DWORD /d 4294967295 /f >nul
reg add "HKLM\SYSTEM\CurrentControlSet\Services\WebClient\Parameters" /v BasicAuthLevel /t REG_DWORD /d 2 /f >nul
echo [4/4] Z: surucusu RetroVM paylasimlarina baglaniyor...
net use Z: /delete /y >nul 2>&1
net use Z: \\10.0.2.100\DavWWWRoot /persistent:yes
if errorlevel 1 (
  echo     Baglanilamadi. VM ayarlarinda Ag = NAT oldugundan emin olun.
) else (
  echo     Tamam! Paylasimlar "Bu Bilgisayar" icinde Z: olarak gorunur.
)
echo.
echo Kurulum bitti. Lutfen sanal makineyi yeniden baslatin.
pause
