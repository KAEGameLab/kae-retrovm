# RetroVM hesabı (Supabase)

Hesap tamamen isteğe bağlıdır; giriş yapmadan RetroVM'in her özelliği çalışır.
Giriş yapınca şunlar açılır:

- **Ayar eşitleme:** tercihler, tema, klasörler ve VM ayarları (diskler, parolalar ve kilit bilgisi hariç) başka bilgisayarlara taşınır.
- **Eklenti mağazası profili:** eklentilere 1–5 yıldız ve yorum; GitHub kullanıcı adınızı yazarsanız kendi eklentileriniz profilinizde görünür.
- **Profil:** ad ve profil resmi menü çubuğunda görünür.

Giriş yöntemleri: **Google**, **Microsoft**, **Apple** ve **e-posta** (adrese 6 haneli kod gelir, parola yok).

## Sunucuyu kurma (bir kez)

1. [supabase.com](https://supabase.com) üzerinde ücretsiz bir proje açın.
2. **SQL Editor** → [`docs/supabase.sql`](supabase.sql) dosyasının içeriğini çalıştırın (tablolar + satır düzeyi güvenlik).
3. **Authentication → URL Configuration → Redirect URLs** listesine şunu ekleyin:
   `http://127.0.0.1:*/auth/callback**`
4. **Authentication → Providers** bölümünde istediğiniz yöntemleri açın:
   - **Email:** açık olsun. "Email OTP" şablonunda `{{ .Token }}` kullanın; kullanıcıya 6 haneli kod gider.
   - **Google:** Google Cloud Console → OAuth istemci kimliği (Web) oluşturun; yönlendirme adresi Supabase'in gösterdiği `…/auth/v1/callback`.
   - **Microsoft (Azure):** Microsoft Entra → Uygulama kaydı; aynı yönlendirme adresi.
   - **Apple:** Apple Developer Program üyeliği gerekir (ücretli); Services ID + anahtar oluşturun.
5. **Project Settings → API** sayfasından **Project URL** ve **anon public** anahtarını alın.

## Anahtarları uygulamaya verme

Anon anahtarı gizli değildir (Supabase tasarımı gereği istemcide durur); verileri satır düzeyi güvenlik korur.
Yine de depoya yazmak yerine derleme sırasında verilir:

- **GitHub Actions:** depo ayarlarında *Secrets and variables → Actions → Variables* altına
  `RETROVM_SUPABASE_URL` ve `RETROVM_SUPABASE_ANON_KEY` ekleyin. Sürüm derlemesi bunları `build/hesap.json` dosyasına yazar.
- **Geliştirme:** aynı adlı ortam değişkenleriyle `npm start`.

Anahtar verilmemişse Hesap penceresi "Hesap sunucusu ayarlanmamış" der; başka hiçbir şey etkilenmez.

## Güvenlik notları

- Tarayıcıyla giriş OAuth 2.0 **PKCE** ile yapılır; geri dönüş yalnızca `127.0.0.1` üzerindeki tek seferlik bir adrese gelir ve `state` denetlenir.
- Oturum anahtarları yalnızca ana süreçte tutulur, diske işletim sisteminin şifreli deposuyla (Windows'ta DPAPI) yazılır; arayüz koduna verilmez.
- Eşitlemeye disk yolları, şifreli disk bilgileri, uygulama kilidi ve hesap bilgileri gönderilmez.
