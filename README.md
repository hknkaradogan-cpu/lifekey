# LIFEKEY — Your Life. One Intelligent Key.

Android ve iOS için tek kod tabanlı kişisel yaşam asistanı (Expo SDK 54 · React Native · TypeScript · Expo Router · Supabase).

## APK nasıl indirilir

`main` dalına yapılan her push, GitHub Actions'ta **Build Android APK** iş akışını çalıştırır (~15–25 dk):

- **Releases** sayfasında `LIFEKEY build N` → `LIFEKEY-N.apk` dosyasını indir, telefonda aç (bilinmeyen kaynaklara izin ver).
- Veya **Actions** → son çalışma → *Artifacts* → `LIFEKEY-apk`.

Bu APK test anahtarıyla imzalanır; Google Play için ayrı bir yükleme anahtarı gerekir (aşağıya bak).

## İki çalışma modu

| Mod | Ne zaman | Veri nerede |
|---|---|---|
| **Bu cihaz** | Supabase ayarlı değilken (varsayılan APK) | Yalnızca telefondaki uygulama alanında. Senkron/yedek yok. |
| **Bulut hesabı** | `EXPO_PUBLIC_SUPABASE_URL` + `EXPO_PUBLIC_SUPABASE_ANON_KEY` repo secret olarak eklenince | Supabase (RLS, özel depolama). Kayıt, e-posta doğrulama, şifre sıfırlama, hesap silme. |

Sahte giriş yok: bulut ayarlı değilse uygulama bunu açıkça söyler ve cihaz modunu sunar.

## Özellikler

- 12 ekran: Açılış, Ana Panel, Akıllı Kasa, AI Asistan, Money Watch, Travel Ready, Life Radar, Profil, Ayarlar, Bildirim Merkezi, Premium, Family Life (+ belge/hatırlatıcı/ödeme/harcama/seyahat formları)
- 4 dil: EN / TR / DE / AR (tam RTL). Cihaz dili önerisi, ayarlardan değiştirme, yerel tarih/para biçimi. `npm test` eksik çeviri anahtarını yakalar.
- Kasa: kamera, galeri, PDF; kategori, arama, son kullanma/garanti takibi, otomatik hatırlatıcı (tekrarsız), güvenli silme.
- AI: cihaz modunda kayıtlarından hesaplanan yanıtlar (kaynak gösterir, gerçek/öneri ayrımı). Bulutta + onay verilmişse sunucu üzerinden Claude (anahtar uygulamada değil). Belge fotoğrafından alan çıkarma; kullanıcı onayı olmadan kaydedilmez.
- Bildirimler: yerel, saat dilimine göre, düzenlemede eski bildirimler iptal edilir.
- Veri dışa aktarma (JSON), hesap silme.

## Bulutu etkinleştirme (opsiyonel)

1. supabase.com'da proje aç.
2. `npx supabase link --project-ref <ref>` → `npx supabase db push` (tablolar, RLS, özel `documents` kovası, aile fonksiyonları).
3. Fonksiyonlar: `npx supabase secrets set ANTHROPIC_API_KEY=...` → `npx supabase functions deploy ai-assistant delete-account`.
4. GitHub → Settings → Secrets → Actions: `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`. Sonraki push bulut destekli APK üretir.

Geliştirme verisi: `supabase/seed.sql` (sadece geliştirme).

## Henüz bağlı olmayanlar (dürüst durum)

Bunlar mağaza hesabı / kimlik bilgisi gerektirir. Altyapı hazır, sahte davranış yok:

- **AdMob**: `src/components/AdSlot.tsx` yer tutucu. Hassas ekranlarda (kasa, belge, asistan) ve Premium'da reklam gösterilmez. AdMob app ID gelince `react-native-google-mobile-ads` eklenir.
- **Uygulama içi satın alma**: Premium ekranı fiyatı mağazadan bekler, şu an "henüz mevcut değil" der. Ürün ID'leri ve `subscriptions` tablosunu yazacak sunucu doğrulaması (`verify-purchase`) gerekir.
- **Push bildirimleri (FCM/APNs)**: şu an yerel bildirim. Push için `google-services.json` ve APNs anahtarı gerekir.
- **Google Play / App Store yayını**: yükleme anahtarı (keystore) ve geliştirici hesapları gerekir. AAB için: `cd android && ./gradlew bundleRelease` (veya EAS Build).
- **Uçtan uca şifreleme iddiası yok**: aktarımda TLS, Supabase'de at-rest şifreleme, RLS, kısa ömürlü imzalı linkler, oturum keychain/keystore'da.

## Geliştirme

```bash
npm install
npm test            # çeviri kontrolü + TypeScript
npx expo start      # Expo Go / dev build
```

Yapı: `app/` (ekranlar, Expo Router) · `src/components` · `src/store` (yerel/bulut veri katmanı) · `src/lib` · `src/i18n` · `supabase/` · `brand/` (logo, ikon SVG/PNG, açık/koyu).
