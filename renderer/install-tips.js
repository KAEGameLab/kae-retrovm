// Kurulum ipuçları (Q145): VM ilk kez kurulum ISO'suyla açıldığında, seçilen sisteme göre kısa adımlar.
// Anahtar: profil adı; yoksa işletim sistemi ailesi.
(() => {
  const COMMON_END = 'Fareyi bırakmak için Sağ Ctrl tuşuna basın.';
  const BY_PROFILE = {
    'Windows 11': ['Kurulum “Bu bilgisayar Windows 11’i çalıştıramaz” derse: Shift+F10 ile komut satırını açıp “reg add HKLM\\SYSTEM\\Setup\\LabConfig /v BypassTPMCheck /t REG_DWORD /d 1” yazın, sonra geri dönün.', 'İnternet hesabı istemeden kurmak için ağ ekranında Shift+F10 açıp “OOBE\\BYPASSNRO” yazın.', 'Kurulum bitince CD/ISO → Misafir Eklentilerini Tak ile pano ve otomatik çözünürlüğü açın.'],
    'Windows 10': ['“Ürün anahtarım yok” ile anahtarsız devam edebilirsiniz.', 'Kurulum bitince CD/ISO → Misafir Eklentilerini Tak ile pano ve otomatik çözünürlüğü açın.'],
    'Windows 7': ['Diski bölümlendirme ekranında “Sürücü seçenekleri (gelişmiş)” ile yeni bölüm oluşturun.', 'Kurulumdan sonra Misafir Eklentileri ağ ve ekran sürücülerini kurar.'],
    'Windows XP': ['Kurulumun mavi ekran bölümünde Enter ile devam edin ve diski NTFS olarak biçimlendirin.', 'Ses için Sound Blaster / AC97 sürücüsü Windows XP içinde gelir.'],
    'Windows 98': ['Kurulum diskten başlamazsa önce önyükleme disketini takın ve “Disketten önyükle”yi açın.', 'FDISK ile diski bölümlendirip yeniden başlatın, sonra FORMAT C: yazın.'],
    'Ubuntu': ['Masaüstü açılınca “Install Ubuntu” simgesine çift tıklayın.', '“Diski sil ve Ubuntu’yu kur” yalnızca sanal diski siler; bilgisayarınıza dokunmaz.'],
    'Linux Mint': ['Masaüstündeki “Install Linux Mint” simgesine çift tıklayın.', '“Diski sil ve Linux Mint’i kur” yalnızca sanal diski siler.'],
    'Debian': ['Menüden “Graphical install”u seçin; ağ NAT ile kendiliğinden hazırdır.', 'Yazılım seçiminde bir masaüstü (ör. GNOME, Xfce) işaretleyin.'],
    'Fedora': ['Açılınca “Install to Hard Drive”a tıklayın.', '“Otomatik” bölümlendirme yalnızca sanal diski kullanır.'],
    'openSUSE': ['Ağ kurulumudur: paketler internetten iner, NAT bağlantısı yeterlidir.'],
    'Arch': ['Konsolda “archinstall” yazıp rehberli kurulumu başlatın.'],
    'Alpine': ['“root” ile giriş yapıp “setup-alpine” yazın; diske kurmak için sonunda “sys” seçin.'],
    'FreeBSD': ['Menüden “Install”u seçin; disk için “Auto (ZFS)” ya da “Auto (UFS)” uygundur.'],
    'OpenBSD': ['“I” (install) yazın ve soruları Enter ile varsayılanlarla geçin.'],
    'NetBSD': ['“Install NetBSD to hard disk” seçeneğini kullanın.'],
    'ReactOS': ['Kurulumun ilk bölümü metin ekranıdır; Enter ile ilerleyin, sonra makine kendiliğinden yeniden başlar.'],
    'Haiku': ['“Run Installer”ı seçin; diski önce DriveSetup ile “Initialize → Be File System” yapın.'],
    'KolibriOS': ['Kurulum gerekmez: sistem doğrudan CD’den çalışır.'],
    'FreeDOS': ['Kurulum programı dili ve diski sorar; diski biçimlendirmesine izin verin.'],
    'Puppy Linux': ['Sistem bellekte çalışır; kalıcı olması için masaüstündeki “Install” ile diske kurun.'],
    'antiX': ['Masaüstündeki “Install antiX” ile diske kurabilirsiniz.'],
    'SliTaz': ['Sistem bellekte çalışır; kurulum için menüden “SliTaz Panel → Install” kullanın.'],
  };
  const BY_OS = {
    windows: ['Kurulum bitince CD/ISO → Misafir Eklentilerini Tak ile pano ve otomatik çözünürlüğü açın.'],
    linux: ['Kurulum sanal diski kullanır; bilgisayarınızdaki disklere dokunmaz.', 'Kurulumdan sonra Misafir Eklentileri pano ve paylaşılan klasörleri açar.'],
    bsd: ['Ağ, NAT ile kendiliğinden hazırdır.'],
    macos: ['OpenCore menüsünden kurulum sürücüsünü seçin.'],
  };
  function tipsFor(vm) {
    const list = BY_PROFILE[vm.version] || BY_OS[vm.os] || [];
    return list.length ? [...list, COMMON_END] : [];
  }
  window.RVInstallTips = { tipsFor };
})();
