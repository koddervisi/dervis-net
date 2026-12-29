# Derviş Net — Toplu Bulanık Fotoğraf Netleştirici & Yerel GPU AI Stüdyosu

![Derviş Net Kapak](assets/cover.png)

**Canlı Araç (0 TL · Sunucusuz · Filigransız):** https://koddervisi.github.io/dervis-net/  
**English UI:** https://koddervisi.github.io/dervis-net/?lang=en

Bulanık çıkmış 30+ düğün, portre veya dış çekim fotoğrafını aylık `$39` abonelik ödemeden ve fotoğraflarını hiçbir sunucuya yüklemeden tek tıkla toplu netleştir.

## İki Mod, Tek Açık Kaynak Araç

1. **Tarayıcı Modu (`%100 Tarayıcı İçi · 0 Byte Sunucu`):**
   - Kurulumsuz, üyeliksiz, filigransız.
   - Gerçek **Richardson-Lucy iteratif dekonvolüsyon** (`Odak Kaçması` Gaussian PSF + `El Titremesi` yönlü hareket bulanıklığı PSF) + kenar koruyucu gürültü filtresi.
   - Canlı `Önce / Sonra` bölünmüş perde, `2×` büyüteç ve gerçek Laplacian netlik artış ölçümü (`+%...`).
   - 30+ fotoğrafı tek tıkla toplu işleyip **tek ZIP** olarak indirir.

2. **Yerel GPU AI Motoru (`local-engine/` · NVIDIA RTX / Apple Silicon · 0 TL):**
   - Güçlü bilgisayarında tamamen offline çalışır, orijinal kamera **EXIF** verisini korur.
   - `Spandrel` üzerinde sıfır `basicsr` derdiyle 3 açık kaynak derin öğrenme modeli:
     - **Restormer (`single_image_defocus_deblurring.pth`)** — odak kaçması kurtarma
     - **NAFNet (`NAFNet-REDS-width64.pth`)** — el titremesi / hareket bulanıklığı
     - **CodeFormer + OpenCV YuNet** — yüz sadakati ayarlı (`fidelity`) gelin/damat yüz kurtarma
   - İster web arayüzüne (`Yerel RTX AI` sekmesinden) bağla, ister komut satırından doğrudan klasörden klasöre çalıştır.

## Yerel Çalıştırma (Web Arayüzü)

```bash
git clone https://github.com/koddervisi/dervis-net.git
cd dervis-net
npm install
npm run dev
```

Derleme ve birim test:

```bash
npm test
npm run build
```

## Yerel GPU AI Motoru (RTX / Offline Toplu Klasör)

Windows'ta tek tık başlatma:

```bat
cd local-engine
baslat.bat
```

Veya doğrudan klasördeki 30 fotoğrafı komut satırından toplu düzelt:

```bash
python local-engine/pipeline.py --input ./bulanik_30 --output ./net_30 --mode defocus --face-restore --fidelity 0.78
```

## Lisans

Web uygulaması ve yerel köprü kodu **MIT Lisansı** ile açık kaynaktır. İsteğe bağlı indirilen AI model ağırlıkları kendi orijinal açık kaynak / araştırma lisanslarına tabidir (`NAFNet`: MIT, `Restormer` & `CodeFormer`: akademik/kişisel kullanım koşulları).

---

## English Overview

**Derviş Net** is a 100% browser-based batch photo deblurrer (zero bytes uploaded, no watermarks, no subscriptions) paired with an optional offline local GPU AI engine (`local-engine/`):

- **Browser Mode (`0 Byte Server`):** Iterative Richardson-Lucy deconvolution (defocus Gaussian PSF + directional motion-blur PSF), edge-preserving denoise, live before/after split curtain with `2×` loupe, real Laplacian sharpness delta (`+%`), and single-click batch ZIP export for 30+ photos.
- **Local GPU AI Engine (`0 TL`, Offline, EXIF-Preserving):** Runs Restormer (defocus & real denoising), NAFNet-REDS (motion blur), and CodeFormer + OpenCV YuNet (fidelity-controlled face restoration) via `Spandrel` without `basicsr` build pain.
- **Live App (EN):** https://koddervisi.github.io/dervis-net/?lang=en
- **License:** MIT (`LICENSE`).
