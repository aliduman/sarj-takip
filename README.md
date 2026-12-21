# sarj-takip

EPDK verisi ve Supabase ile Türkiye EV şarj istasyonu harita ve marka uyumluluk prototipi.

Bu depo EPDK + Supabase backend'ini ve onaylı v2.2 sade web prototipini içerir: 6 ekranlı mobil öncelikli arayüz, MapLibre harita, demo ve canlı Supabase modları.

## Frontend

```bash
npm install
npm run dev      # yerel geliştirme
npm run build    # çıktı: dist/
npm test
```

`VITE_SUPABASE_URL` ve `VITE_SUPABASE_ANON_KEY` tanımlıysa uygulama Supabase Auth ve mevcut RPC'lerle çalışır. Değişkenler boşsa Kadıköy çevresi örnek istasyonlar ve topluluk şarj kayıtlarıyla demo modu açılır.

## Deploy notu

1. Supabase projesinde **PostGIS** eklentisi gerekir. Migration `postgis` ve `pgcrypto` eklentilerini `extensions` şemasında açar.
2. Sırayla uygulanacak migration dosyaları:
   - `supabase/migrations/20261221120000_schema_rls.sql`
   - `supabase/migrations/20261221120100_rpcs.sql`
3. İsteğe bağlı örnek veri: `supabase/seed.sql` (yalnızca istasyon ve soket).
4. Ortam değişkenleri (`.env.example`):
   - `SUPABASE_URL`
   - `SUPABASE_ANON_KEY` (istemci)
   - `SUPABASE_SERVICE_ROLE_KEY` (yalnızca sync; tarayıcıya konmaz)
   - `EPDK_API_URL` (varsayılan: `https://apigateway.epdk.gov.tr/sarjIstasyonlari/`)
   - `EPDK_LOCAL_JSON` (uzak API yerine yerel dosya)
5. EPDK liste servisi **saatte 1** istekle sınırlıdır. Sync tek GET yapar, agresif yeniden denemez.

```bash
cp .env.example .env
npm install
npm test

# Yerel örnek veri, yazmadan
node scripts/sync-epdk.mjs --dry-run --file data/epdk.sample.json

# Tam senkronizasyon (service role gerekir)
node scripts/sync-epdk.mjs

# Kısmi deneme: listede olmayanlar pasifleştirilmez
node scripts/sync-epdk.mjs --limit 50 --file data/epdk.sample.json
```

Tam senkronizasyonda EPDK listesinden düşen istasyon ve soketler silinmez; `is_active = false` yapılır.

## Şema

| Tablo | Amaç |
| --- | --- |
| `stations` | EPDK istasyonları, `GEOGRAPHY(POINT, 4326)` ve GIST indeks |
| `station_sockets` | İstasyon soketleri |
| `profiles` | Kullanıcı profili (`auth.users`) |
| `user_vehicles` | Kullanıcı araçları; kullanıcı başına en fazla bir varsayılan |
| `charge_checkins` | Kişisel şarj kayıtları |
| `station_flags` | Konum / erişim bildirimleri |

`stations` ve `station_sockets` herkese okunur; yazma yalnızca `service_role` iledir. Kullanıcı tablolarında RLS ile satır sahipliği zorunludur.

## RPC

- `get_stations_in_bounds(...)` — harita görünümü ve girişsiz saha filtreleri. Son 30 gün başarı/sorun sayıları ve bayrak uyarısı döner.
- `get_station_detail(p_station_no, p_user_brand)` — istasyon, soketler, 30 günlük marka güven sinyali, son 3 check-in, 7 günlük sorun çipleri, model kırılımı, bayrak sayısı, AC/DC fiyat sinyali. **`user_id` dönmez.**
- `get_station_brand_stats(p_station_no, p_user_brand)` — marka güven özeti. Kullanıcı markası 2 kat ağırlıklıdır.
- `get_my_vehicle_spending_summary()` — oturumdaki kullanıcının araç bazlı harcaması.
- `get_my_station_spending_history(p_vehicle_id)` — istasyon bazlı kişisel geçmiş.

Ağırlıklı güven skoru: son 30 gündeki check-in'lerde kullanıcının markası 2, diğer markalar 1 ağırlık alır; skor `ağırlıklı başarı / ağırlıklı toplam` olarak 0–1 aralığındadır.

## Test

```bash
npm test
```

Testler EPDK ayrıştırma, birim fiyat hesabı, CLI bayrakları ve migration içeriğini doğrular. Canlı Supabase projesine bağlanılmaz.
