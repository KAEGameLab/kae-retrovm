RetroVM Guest Additions — by KAE Labs
=====================================
This CD is installed inside the virtual machine (the guest) and provides:
  * Shared clipboard (copy / paste)       → spice-vdagent
  * Automatic screen resolution           → spice-vdagent + QXL/VirtIO driver
  * Fast disk and network drivers         → VirtIO drivers (Windows)
  * Shared folders (drive Z:)             → http://10.0.2.100/ (RetroVM WebDAV)
  * Files sent by drag and drop           → "Incoming Files" share

WINDOWS
  Open the CD, right-click "windows\RetroVM-Kur.cmd" and choose
  "Run as administrator". Restart after setup.

LINUX
  In a terminal:   sudo sh /media/cdrom/linux/retrovm-kur.sh
  (The folder where the CD is mounted may differ between distributions.)

To connect to the shared folders by hand:
  Windows : \\10.0.2.100\DavWWWRoot
  Linux   : dav://10.0.2.100/   (Files → Other Locations → Connect to Server)
