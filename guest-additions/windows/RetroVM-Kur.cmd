@echo off
rem RetroVM Misafir Eklentileri - Windows kurulumu (by KAE Labs)
rem Mesajlar Windows diline gore ..\dil\<dil>.txt dosyasindan okunur; yoksa Ingilizce.
chcp 65001 >nul
setlocal DisableDelayedExpansion
title RetroVM
set "RVL=en"
for /f "usebackq delims=" %%L in (`powershell -NoProfile -Command "$c=(Get-UICulture).Name; if($c -like pt*){pt-BR}else{$c.Split(-)[0]}"`) do set "RVL=%%L"
if not exist "%~dp0..\dil\%RVL%.txt" set "RVL=en"
for /f "usebackq tokens=1,* delims==" %%a in ("%~dp0..\dil\%RVL%.txt") do set "M_%%a=%%b"
setlocal EnableDelayedExpansion
net session >nul 2>&1
if errorlevel 1 (
  echo(!M_ADMIN!
  pause
  exit /b 1
)
echo(!M_W1!
if exist "%~dp0virtio-win-guest-tools.exe" (
  "%~dp0virtio-win-guest-tools.exe" /install /passive /norestart
) else (
  echo(    virtio-win-guest-tools.exe !M_SKIP!
)
echo(!M_W2!
if exist "%~dp0spice-guest-tools.exe" (
  "%~dp0spice-guest-tools.exe" /S
) else (
  echo(    spice-guest-tools.exe !M_SKIP!
)
echo(!M_W3!
sc config WebClient start= auto >nul
net start WebClient >nul 2>&1
reg add "HKLM\SYSTEM\CurrentControlSet\Services\WebClient\Parameters" /v FileSizeLimitInBytes /t REG_DWORD /d 4294967295 /f >nul
reg add "HKLM\SYSTEM\CurrentControlSet\Services\WebClient\Parameters" /v BasicAuthLevel /t REG_DWORD /d 2 /f >nul
echo(!M_W4!
net use Z: /delete /y >nul 2>&1
net use Z: \\10.0.2.100\DavWWWRoot /persistent:yes
if errorlevel 1 (
  echo(    !M_FAIL!
) else (
  echo(    !M_WOK!
)
echo(!M_W5!
if not exist "%ProgramData%\RetroVM" mkdir "%ProgramData%\RetroVM"
copy /y "%~dp0RetroVM-Pano.ps1" "%ProgramData%\RetroVM\RetroVM-Pano.ps1" >nul
> "%ProgramData%\Microsoft\Windows\Start Menu\Programs\StartUp\RetroVM-Pano.vbs" echo CreateObject("WScript.Shell").Run "powershell -NoProfile -STA -WindowStyle Hidden -ExecutionPolicy Bypass -File ""%ProgramData%\RetroVM\RetroVM-Pano.ps1""", 0
echo.
echo(!M_WDONE!
pause
