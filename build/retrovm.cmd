@echo off
rem RetroVM komut satiri araci (by KAE Labs)
setlocal
set ELECTRON_RUN_AS_NODE=1
"%~dp0RetroVM.exe" "%~dp0resources\app.asar\cli\retrovm.js" %*
