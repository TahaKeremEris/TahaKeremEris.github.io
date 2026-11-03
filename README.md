# tahakerem.dev

Taha Kerem Eriş'in kişisel sitesi. Derleme adımı gerektirmez: HTML, CSS ve WebGL2.

Üstteki pervane gerçek bir model. Geometri ve açık su polinomları Wageningen B serisinden geliyor (Oosterveld ve van Oossanen, 1975).

| Dosya | Görevi |
| --- | --- |
| `index.html`, `en/index.html` | Türkçe ve İngilizce sayfalar |
| `assets/bseries.js` | B serisi tabloları ve itme, tork, verim hesabı |
| `assets/propeller.js` | WebGL2 renderer: kanat mesh'i, bronz malzeme, su |
| `assets/site.js` | Kontroller, grafik, scroll ve pervane hareketi |
| `assets/site.css` | Tüm stiller |
| `assets/taha-kerem-eris-cv.pdf` | CV'nin herkese açık kopyası (telefon ve doğum bilgileri çıkarıldı) |

## Yerelde çalıştırma

```bash
python -m http.server 4173
```

Sonra http://localhost:4173 adresini aç. Sayfa ES modülleri kullandığı için dosyayı doğrudan çift tıklayarak açmak çalışmaz.

## İçerik güncelleme

Metinler iki sayfada ayrı ayrı duruyor. Bir şeyi değiştirince hem `index.html` hem `en/index.html` dosyasını güncelle.

## Yayınlama

GitHub Pages `main` dalının kökünden yayın yapar. `CNAME` dosyası özel alan adını tanımlar.
