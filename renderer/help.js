// RetroVM Yardım Görüntüleyici: konular solda, içerik sağda, arama kutusu üstte.
// Metinler Türkçe kaynak cümlelerdir; i18n katmanı seçili dile çevirir.
(() => {
  const TOPICS = [
    { id: 'baslarken', title: 'Başlarken', body: [
      'Yeni bir sanal makine için masaüstündeki “Yeni VM” simgesine çift tıklayın ya da Dosya → Yeni Sanal Makine’yi seçin.',
      'Sihirbaz sırasıyla adı ve sistemi, belleği, diski ve kurulum medyasını sorar. Seçtiğiniz sisteme göre önerilen değerler hazır gelir.',
      'ISO dosyanız yoksa “Ücretsiz OS indir” ile Ubuntu, Debian, Fedora, Alpine, FreeBSD ve FreeDOS’un güncel sürümünü indirebilirsiniz.'] },
    { id: 'vm-pencere', title: 'Sanal makine penceresi', body: [
      'Makinenin ekranına tıkladığınızda klavye ve fare ona geçer. Bırakmak için Sağ Ctrl tuşuna basın.',
      'Araç çubuğundan duraklatabilir, sıfırlayabilir, CD takabilir, ölçeği değiştirebilir ve CRT efektini açabilirsiniz.',
      'Windows tuşu veya Alt+Tab gibi birleşimleri göndermek için “Tuşlar” menüsünü kullanın.'] },
    { id: 'kapatma', title: 'Kapatma seçenekleri', body: [
      'Durumu kaydet: makine olduğu gibi dondurulur ve sonra kaldığı yerden devam eder.',
      'Kapatma sinyali gönder: işletim sistemi kendisi düzgünce kapanır. Fişi çek: anında kapatır, kaydedilmemiş veriler kaybolabilir.'] },
    { id: 'anlik', title: 'Anlık görüntüler', body: [
      'Anlık görüntü, makinenin o anki halinin bir kopyasıdır. Bir şeyi denemeden önce alın, sorun olursa geri dönün.',
      'Anlık görüntüler için diskin qcow2 biçiminde olması gerekir.'] },
    { id: 'paylasim', title: 'Paylaşım ve misafir eklentileri', body: [
      'Ayarlar → Paylaşım’dan bilgisayarınızdaki klasörleri sanal makineye açabilirsiniz. Misafirde \\\\10.0.2.100\\DavWWWRoot adresinde görünürler.',
      'Dosyaları sanal makine penceresine sürükleyip bırakırsanız “Gelen Dosyalar” paylaşımına kopyalanır.',
      'Ortak pano ve otomatik çözünürlük için CD/ISO → Misafir Eklentilerini Tak’ı seçip CD’deki kurulumu çalıştırın.'] },
    { id: 'hizlandirma', title: 'Donanım hızlandırma', body: [
      'Windows’ta sanal makinelerin hızlı çalışması için “Windows Hiper Yönetici Platformu” açık olmalıdır.',
      'Başlat menüsünde “Windows özelliklerini aç veya kapat” yazın, bu kutuyu işaretleyin ve bilgisayarı yeniden başlatın.'] },
    { id: 'ozel', title: 'Windows 11, macOS ve eski sistemler', body: [
      'Windows 11 için Secure Boot ve TPM 2.0 otomatik açılır.',
      'macOS için OpenCore önyükleyici ve SMC anahtarı gerekir. Apple lisansı macOS sanal makinelerine yalnızca Apple donanımında izin verir.',
      'DOS ve Windows 98 gibi eski sistemler için Sound Blaster 16, Cirrus ekran kartı ve disket sürücü hazırdır.'] },
    { id: 'aktarma', title: 'İçe ve dışa aktarma', body: [
      'Makine → Dışa Aktar ile bir makineyi .retrovm paketi ya da VirtualBox ve VMware’in açabildiği OVA olarak kaydedebilirsiniz.',
      'Bilgisayarınızdaki VirtualBox makineleri otomatik bulunur. Dosya → VirtualBox’tan Aktar ile istediğiniz zaman ekleyebilirsiniz.'] },
    { id: 'zamanlama', title: 'Zamanlama', body: [
      'Ayarlar → Zamanlama’dan bir makineyi belirli gün ve saatlerde başlatıp kapatabilirsiniz.',
      'Zamanlama RetroVM açıkken çalışır. Tercihler’den RetroVM’in oturum açılınca başlamasını sağlayabilirsiniz.'] },
    { id: 'sifreleme', title: 'Disk şifreleme', body: [
      'Yeni makine oluştururken diski parolayla şifreleyebilirsiniz. Makine her açılışta parolayı sorar.',
      'Parolayı unutursanız diskteki veriler kurtarılamaz.'] },
    { id: 'kayit', title: 'Ekran görüntüsü ve kayıt', body: [
      'Kayıt düğmesiyle ekran görüntüsü, video ya da GIF kaydedebilirsiniz. Dosyalar Resimler ve Videolar klasöründeki RetroVM klasörüne kaydedilir.'] },
    { id: 'komut', title: 'Komut satırı', body: [
      'Yardım → Komut Satırı Aracını Kur ile “retrovm” komutunu kullanabilirsiniz.',
      'Örneğin “retrovm liste” makineleri gösterir, “retrovm baslat” bir makineyi ekransız başlatır.'] },
    { id: 'eklentiler', title: 'Eklentiler ve mağaza', body: [
      'Eklentiler yeni temalar, işletim sistemi profilleri, dil paketleri, araçlar ve arayüz düzeltmeleri ekler.',
      'Mağazadaki eklentileri herkes yayınlayabilir. Bir eklenti dosyalara, ağa ya da sanal makinelere erişmek istediğinde kurulumda izin sorulur.'] },
    { id: 'klavye', title: 'Klavye ve erişilebilirlik', body: [
      'F10 menü çubuğunu açar; oklarla gezinip Enter ile seçebilirsiniz. Tab tuşuyla düğmeler arasında dolaşabilirsiniz.',
      'Simgeler arasında ok tuşlarıyla gezinin; Enter makineyi başlatır. Ctrl+N yeni makine, Ctrl+M Etkinlik Monitörü, Ctrl+W pencereyi kapatır.',
      'Tercihler’den yazı boyutunu büyütebilir, yüksek kontrast temayı ve balon ipuçlarını açabilirsiniz.'] },
  ];

  function openHelp(topicId) {
    const { h, makeWindow, $ } = window.RVUI;
    const body = h(`<div style="display:flex;flex-direction:column;flex:1;min-height:0">
      <div class="infobar"><input class="field" id="hq" placeholder="Yardımda ara…" style="width:240px"><span class="hint">RetroVM Yardım</span></div>
      <div style="display:flex;flex:1;min-height:0">
        <div class="content help-topics" style="width:210px;flex:none;padding:6px" role="listbox"></div>
        <div class="content help-body" style="flex:1;padding:14px 18px" role="document" tabindex="0"></div>
      </div></div>`);
    const win = makeWindow({ id: 'help', title: 'RetroVM Yardım', x: 140, y: 50, w: 700, hgt: 460, body });
    const list = $('.help-topics', win); const view = $('.help-body', win);
    const show = (id) => {
      const tp = TOPICS.find((x) => x.id === id) || TOPICS[0];
      view.innerHTML = '';
      view.appendChild(h(`<h2 style="margin:0 0 10px;font-size:15px">${tp.title}</h2>`));
      tp.body.forEach((p) => { const el = document.createElement('p'); el.style.margin = '0 0 10px'; el.style.lineHeight = '1.45'; el.textContent = p; view.appendChild(el); });
      [...list.children].forEach((c) => c.classList.toggle('selected', c.dataset.id === tp.id));
    };
    TOPICS.forEach((tp) => {
      const el = h(`<div class="help-item" role="option" tabindex="0" data-id="${tp.id}">${tp.title}</div>`);
      el.addEventListener('click', () => show(tp.id));
      el.addEventListener('keydown', (e) => { if (e.key === 'Enter') show(tp.id); });
      list.appendChild(el);
    });
    $('#hq', win).addEventListener('input', (e) => {
      // Arama, ekranda görünen (çevrilmiş) metin üzerinden yapılır
      const q = e.target.value.toLocaleLowerCase();
      const hits = TOPICS.filter((tp) => {
        const probe = [tp.title, ...tp.body].map((s) => (window.RVI18N ? RVI18N.tr(s) : s)).join(' ').toLocaleLowerCase();
        return !q || probe.includes(q);
      }).map((tp) => tp.id);
      [...list.children].forEach((c) => (c.style.display = hits.includes(c.dataset.id) ? '' : 'none'));
      if (hits.length) show(hits[0]);
    });
    show(topicId);
    return win;
  }
  window.RVHelp = { open: openHelp, TOPICS };
})();
