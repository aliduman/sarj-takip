# DevOps kurulumu

Bu belge, `sarj-takip` uygulamasının GitHub Actions ile Cloudflare Pages üzerine dağıtılması ve EPDK senkronizasyonunun çalışması için gereken gizli değerleri ve ortam değişkenlerini açıklar. Gerçek secret değerlerini depoya, bu dosyaya veya sohbete yazmayın.

Uygulama kodu, `package.json`, `supabase/` ve `scripts/` ayrı pull request'lerle gelecektir. Dağıtım iş akışı `main` dalına her gönderimde `npm run build` çalıştırır; frontend henüz birleşmediyse bu adım başarısız olur. EPDK iş akışı `scripts/sync-epdk.mjs` dosyasını bekler.

## GitHub Secrets

Değerleri GitHub deposunda **Settings → Secrets and variables → Actions → New repository secret** yolundan ekleyin.

| Secret | Ne işe yarar |
| --- | --- |
| `CLOUDFLARE_API_TOKEN` | GitHub Actions'ın Cloudflare Pages'e dağıtım yapması için API jetonu. Jetonda **Account → Cloudflare Pages → Edit** izni olmalıdır. |
| `CLOUDFLARE_ACCOUNT_ID` | Dağıtımın yapılacağı Cloudflare hesap kimliği. |
| `VITE_SUPABASE_URL` | Vite derlemesine gömülen Supabase proje adresi. Tarayıcıya açık istemci yapılandırmasıdır. |
| `VITE_SUPABASE_ANON_KEY` | Vite derlemesine gömülen Supabase anon anahtarı. Satır düzeyi güvenlik (RLS) ile birlikte kullanılmalıdır; service role anahtarı değildir. |
| `SUPABASE_URL` | EPDK senkronizasyon betiğinin bağlanacağı Supabase proje adresi. |
| `SUPABASE_SERVICE_ROLE_KEY` | EPDK senkronizasyonunun yazma işlemleri için kullandığı service role anahtarı. Yalnızca sunucu tarafı iş akışında kullanılır; istemciye veya `VITE_` değişkenlerine konmamalıdır. |

Vite değişkenleri derleme anında pakete yazılır. Bu yüzden `VITE_SUPABASE_URL` ve `VITE_SUPABASE_ANON_KEY` GitHub Secrets olarak tanımlanmalıdır; aksi halde GitHub Actions derlemesi boş değerlerle üretilir.

## Cloudflare Pages ortam değişkenleri

`sarj-takip` Pages projesinde **Settings → Variables and Secrets** altında hem **Production** hem **Preview** ortamı için şu değişkenleri tanımlayın:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`

Bu proje GitHub Actions ile önceden derlenmiş `dist` çıktısını Direct Upload ile yükler. Cloudflare Pages üzerindeki bu değişkenler, ileride Pages Git bütünleşmesi veya Pages Functions kullanılırsa Production ve Preview derlemelerinin aynı Supabase hedefine bağlanması içindir. Şu anki iş akışında tarayıcıya giden değerler GitHub Secrets üzerinden `npm run build` adımında gömülür.

## Cloudflare Pages projesi

`sarj-takip` adlı Pages projesi henüz yoksa, Wrangler oturumu açıkken şu komutu çalıştırın:

```bash
npx wrangler pages project create sarj-takip --production-branch=main
```

Proje oluştuktan sonra `main` dalına gönderim veya **Cloudflare Pages dağıtımı** iş akışının elle çalıştırılması `dist` klasörünü bu projeye dağıtır.

## İş akışları

- `.github/workflows/deploy-pages.yml`: `main` gönderimi ve elle tetikleme ile Node 22 üzerinde derler, ardından `sarj-takip` Pages projesine dağıtır.
- `.github/workflows/sync-epdk.yml`: her 6 saatte bir (`0 */6 * * *`) ve elle tetikleme ile `node scripts/sync-epdk.mjs` çalıştırır. EPDK API'si anahtarsızdır ve saatte bir tüm liste limiti vardır; 6 saatlik aralık bu limite uygundur.

SPA yönlendirmesi ve güvenlik başlıkları `public/_redirects` ile `public/_headers` dosyalarındadır. Vite bu dosyaları derleme sırasında `dist/` içine kopyalar.
