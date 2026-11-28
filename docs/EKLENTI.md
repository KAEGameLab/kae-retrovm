# RetroVM Eklenti Geliştirme Rehberi

RetroVM eklentileri **herkes** yayınlayabilir. Onay süreci yoktur: GitHub'da herkese açık bir repoya
`retrovm-eklenti` konusunu (topic) ekleyip bir sürümde `.rvplugin` dosyası yayınladığınızda eklentiniz
RetroVM içindeki **Eklenti Mağazası**'nda görünür. Mağazada repo yıldız sayısı gösterilir.

## Paket yapısı

`.rvplugin` bir zip dosyasıdır. Kökünde `eklenti.json` bulunur:

```json
{
  "id": "kullaniciadi.eklenti-adi",
  "ad": "Eklentinin görünen adı",
  "surum": "1.0.0",
  "yazar": "Adınız",
  "aciklama": "Kısa açıklama",
  "turler": ["tema", "profil", "arac", "dil", "duzeltme"],
  "izinler": ["vm-oku", "vm-kontrol", "ag", "indirme", "bildirim"],
  "tema": "tema.css",
  "temaAdi": "Tercihler'de görünecek tema adı",
  "temaKoyu": true,
  "profiller": "profiller.json",
  "indirmeler": "indirmeler.json",
  "diller": { "en": "diller/en.json" },
  "kod": "main.js"
}
```

Yalnızca kullandığınız alanları yazın. `id`: küçük harf, rakam, nokta ve tire; 3–64 karakter.

## Eklenti türleri

| Tür | Ne yapar | Dosya |
|---|---|---|
| `tema` | Yeni tema. `temaAdi` verilirse Tercihler'de seçilebilir; CSS `body.theme-eklenti-<id>` altında yazılır (id'deki nokta tire olur). `temaKoyu: true` ise yalnızca renk değişkenlerini tanımlamanız yeterlidir. | `tema` |
| `duzeltme` | Arayüz / erişilebilirlik düzeltmesi: her zaman uygulanan CSS (yazı boyutu, renk, boşluk…) | `tema` |
| `profil` | Sihirbaza yeni işletim sistemi profilleri ekler | `profiller` |
| `indirme` | Ücretsiz OS kataloğuna yeni indirmeler ekler (yalnızca `https`, izin: `indirme`) | `indirmeler` |
| `dil` | Yeni dil ya da çeviri düzeltmesi. Anahtarlar RetroVM'in Türkçe metinleridir. | `diller` |
| `arac` | Korumalı alanda çalışan JavaScript: menü komutları ve paneller | `kod` |

### Tema değişkenleri (koyu tema)

```css
body.theme-eklenti-kullaniciadi-tema-adi {
  --t-panel: #120a00; --t-content: #070400; --t-ink: #ffb000; --t-dim: #c98a00; --t-line: #d48a00; --t-field: #070400;
  --t-btn: linear-gradient(#2a1800, #120a00); --t-bar: linear-gradient(#211300, #120a00); --t-hi: #3a2200;
  --t-stripes: repeating-linear-gradient(#d48a00 0 1px, transparent 1px 3px); --t-side: #0c0700; --t-glow: none;
  --accent: #a35c00; --sel: #a35c00;
}
```

### Profil örneği (`profiller.json`)

```json
{ "Haiku R1": { "os": "other", "arch": "x86_64", "ram": 2048, "cpus": 2, "disk": 16, "firmware": "bios", "vga": "std", "audio": "hda", "nic": "e1000", "diskBus": "sata" } }
```

### İndirme örneği (`indirmeler.json`)

```json
[{ "id": "haiku", "name": "Haiku R1", "desc": "BeOS'un devamı", "profile": "Haiku R1", "sizeGB": 1.5, "url": "https://ornek.org/haiku.iso" }]
```

## Kod eklentileri (`arac`)

Kodunuz görünmez, **korumalı** bir pencerede çalışır: Node.js yoktur, dosya sistemine erişemez,
izin verilmedikçe internete çıkamaz. Kullanabileceğiniz tek API `window.RetroVM`'dir:

| İşlev | İzin | Açıklama |
|---|---|---|
| `RetroVM.menuEkle(baslik)` | — | Eklentiler menüsüne komut ekler |
| `RetroVM.on('komut', fn)` | — | Menü komutuna tıklanınca çağrılır |
| `RetroVM.panelAc(kimlik, html, { baslik, genislik })` | — | Güvenli panel gösterir (betik çalışmaz). Aynı kimlikle tekrar çağırmak günceller. |
| `RetroVM.on('panel', fn)` | — | Panelde `data-komut` olan öğeye tıklanınca `{ komut, deger, degerler }` gelir |
| `RetroVM.vmListe()` | `vm-oku` | Sanal makineleri listeler |
| `RetroVM.vmBaslat(id)` / `vmKapat(id)` / `vmDuraklat(id)` / `vmDevam(id)` | `vm-kontrol` | Makineyi yönetir |
| `RetroVM.bildirim(baslik, metin)` | `bildirim` | Bildirim gösterir |
| `RetroVM.ayarOku()` / `ayarYaz(obj)` | — | Eklentiye özel küçük ayar deposu (256 KB) |
| `fetch('https://…')` | `ag` | İnternet erişimi |

Kullanıcı kurulum sırasında izinleri tek tek görür ve istemediklerini kapatabilir.
Örnek: [`plugins/calisan-makineler`](../plugins/calisan-makineler).

## Paketleme ve yayınlama

```bash
npm run eklenti:paketle -- plugins/eklentim
```

1. Oluşan `.rvplugin` dosyasını GitHub repo'nuzda bir **Release**'e ekleyin.
2. Repo ayarlarından şu konuları (topics) ekleyin: `retrovm-eklenti` ve türünüze göre biri:
   `retrovm-tema`, `retrovm-profil`, `retrovm-arac`, `retrovm-dil`, `retrovm-duzeltme`.
3. Birkaç dakika içinde RetroVM Eklenti Mağazası'nda görünür.

---

# RetroVM Plugin Guide (English summary)

Anyone can publish a RetroVM plugin: put a `.rvplugin` (zip with `eklenti.json`) in a GitHub release of a public
repository and add the topic `retrovm-eklenti` (plus one of `retrovm-tema`, `retrovm-profil`, `retrovm-arac`,
`retrovm-dil`, `retrovm-duzeltme`). The in-app store lists such repositories with their star counts.
Code plugins run in a sandboxed, Node-less hidden window and can only use `window.RetroVM` and the permissions
the user approved at install time. See the Turkish tables above for the manifest fields and API.
