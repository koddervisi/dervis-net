export type Lang = 'tr' | 'en';

export interface Dict {
  appName: string;
  appSubtitle: string;
  privacyBadge: string;
  demoBtn: string;
  clearAll: string;
  downloadZip: string;
  heroTitleA: string;
  heroTitleAccent: string;
  heroSub: string;
  dropTitle: string;
  dropSub: string;
  selectPhotos: string;
  loadDemoHero: string;
  privacyFoot: string;
  beforeTag: string;
  afterTag: string;
  dragHint: string;
  zoomOn: string;
  zoomOff: string;
  sharpnessGain: string;
  sharpnessBefore: string;
  sharpnessAfter: string;
  addMore: string;
  batchCount: string;
  statusPending: string;
  statusWorking: string;
  statusDone: string;
  statusError: string;
  engineLabel: string;
  engineBrowser: string;
  engineLocalAi: string;
  engineLocalConnected: string;
  engineLocalSetup: string;
  presetTitle: string;
  presetDefocus: string;
  presetDefocusSub: string;
  presetMotion: string;
  presetMotionSub: string;
  presetPortrait: string;
  presetPortraitSub: string;
  presetText: string;
  presetTextSub: string;
  radiusLabel: string;
  lengthLabel: string;
  angleLabel: string;
  iterationsLabel: string;
  denoiseLabel: string;
  strengthLabel: string;
  faceRestoreLabel: string;
  fidelityLabel: string;
  formatLabel: string;
  deblurAllBtn: string;
  deblurWorkingBtn: string;
  downloadOne: string;
  readyBannerTitle: string;
  readyBannerSub: string;
  zipFilename: string;
  modalTitle: string;
  modalSub: string;
  modalUrlLabel: string;
  modalConnectBtn: string;
  modalChecking: string;
  modalConnectedOk: string;
  modalConnectErr: string;
  modalModelsTitle: string;
  modalCmdTitle: string;
  modalCopy: string;
  modalCopied: string;
  modalClose: string;
}

export const I18N: Record<Lang, Dict> = {
  tr: {
    appName: 'Derviş Net',
    appSubtitle: 'Toplu Bulanık Fotoğraf Netleştirici',
    privacyBadge: '0 Byte Sunucuya Gider · %100 Tarayıcı İçi',
    demoBtn: '30 Foto Demo',
    clearAll: 'Tümünü Temizle',
    downloadZip: 'ZIP İndir',
    heroTitleA: '30 Bulanık Fotoğrafı',
    heroTitleAccent: 'Tek Tıkla Toplu Netleştir',
    heroSub:
      'Odak kaçması ve el titremesini tarayıcında Richardson-Lucy dekonvolüsyonla anında kurtar; istersen RTX bilgisayarında ücretsiz Restormer + NAFNet + CodeFormer yerel AI motoruna bağla.',
    dropTitle: 'Bulanık fotoğrafları buraya sürükle (1–100+ kare)',
    dropSub: 'JPG, PNG, WebP · Sunucuya yüklenmez · Filigransız toplu ZIP çıktı',
    selectPhotos: 'Fotoğrafları Seç',
    loadDemoHero: '30 Bulanık Fotoğraf Demo Yükle',
    privacyFoot: 'Fotoğrafların cihazından çıkmaz · Üyelik yok · Aylık $39 abonelik yok',
    beforeTag: 'BULANIK',
    afterTag: 'NET',
    dragHint: 'Perdeyi Sürükle',
    zoomOn: '2× Yakınlaştır',
    zoomOff: '1× Tam Kare',
    sharpnessGain: 'Netlik Artışı',
    sharpnessBefore: 'Önce',
    sharpnessAfter: 'Sonra',
    addMore: 'Ekle',
    batchCount: 'Fotoğraf Kuyruğu',
    statusPending: 'Hazır',
    statusWorking: 'Netleştiriliyor',
    statusDone: 'Net',
    statusError: 'Hata',
    engineLabel: 'İşlem Motoru',
    engineBrowser: 'Tarayıcı (0 Byte)',
    engineLocalAi: 'Yerel RTX AI',
    engineLocalConnected: 'GPU Bağlı',
    engineLocalSetup: 'Kur / Bağlan',
    presetTitle: 'Bulanıklık Türü',
    presetDefocus: 'Odak Kaçması',
    presetDefocusSub: 'Defocus / Flu',
    presetMotion: 'El Titremesi',
    presetMotionSub: 'Hareket Bulanıklığı',
    presetPortrait: 'Düğün & Portre',
    presetPortraitSub: 'Cilt Korumalı',
    presetText: 'Yazı & Plaka',
    presetTextSub: 'Keskin Detay',
    radiusLabel: 'Odak Yarıçapı',
    lengthLabel: 'Titreme Uzunluğu',
    angleLabel: 'Titreme Açısı',
    iterationsLabel: 'Dekonvolüsyon Turu',
    denoiseLabel: 'Gürültü Koruması',
    strengthLabel: 'Netleştirme Gücü',
    faceRestoreLabel: 'CodeFormer Yüz Kurtarma',
    fidelityLabel: 'Yüz Sadakati (Doğallık)',
    formatLabel: 'Çıktı Formatı',
    deblurAllBtn: 'Fotoğrafı Toplu Netleştir',
    deblurWorkingBtn: 'Toplu İşleniyor',
    downloadOne: 'Bu Kareyi İndir',
    readyBannerTitle: 'Toplu Netleştirme Tamamlandı',
    readyBannerSub: 'Ortalama netlik artışı · Filigransız indir',
    zipFilename: 'dervis-net-toplu-duzeltilenler.zip',
    modalTitle: 'Yerel GPU AI Motoru (0 TL · Topaz Alternatifi)',
    modalSub:
      'Güçlü NVIDIA RTX / Apple Silicon bilgisayarında tamamen offline çalışır. EXIF kamera bilgisini korur ve ağır düğün/portre bulanıklığında derin öğrenme uygular.',
    modalUrlLabel: 'Yerel Motor Adresi',
    modalConnectBtn: 'Bağlantıyı Test Et & Etkinleştir',
    modalChecking: 'Kontrol ediliyor...',
    modalConnectedOk: 'Yerel GPU AI motoru bağlı ve hazır.',
    modalConnectErr: 'Yerel motor çalışmıyor. Aşağıdaki adımla 1 dakikada başlatabilirsin.',
    modalModelsTitle: 'Dahili Açık Kaynak AI Modelleri',
    modalCmdTitle: 'Tek Tık Kurulum (Windows / Terminal)',
    modalCopy: 'Kopyala',
    modalCopied: 'Kopyalandı',
    modalClose: 'Kapat',
  },
  en: {
    appName: 'Derviş Net',
    appSubtitle: 'Batch Blurry Photo Deblur Studio',
    privacyBadge: '0 Bytes Uploaded · 100% In-Browser',
    demoBtn: '30 Photo Demo',
    clearAll: 'Clear All',
    downloadZip: 'Download ZIP',
    heroTitleA: 'Batch Deblur 30 Blurry Photos',
    heroTitleAccent: 'In One Click',
    heroSub:
      'Recover out-of-focus and motion-blurred shots directly in your browser using Richardson-Lucy deconvolution — or connect the free local RTX GPU AI engine (Restormer + NAFNet + CodeFormer).',
    dropTitle: 'Drop blurry photos here (1–100+ shots)',
    dropSub: 'JPG, PNG, WebP · Never leaves your device · Watermark-free batch ZIP export',
    selectPhotos: 'Select Photos',
    loadDemoHero: 'Load 30 Blurry Photos Demo',
    privacyFoot: 'Zero cloud upload · No login · No $39/mo subscription',
    beforeTag: 'BLURRY',
    afterTag: 'SHARP',
    dragHint: 'Drag Curtain',
    zoomOn: '2× Loupe',
    zoomOff: '1× Fit',
    sharpnessGain: 'Sharpness Gain',
    sharpnessBefore: 'Before',
    sharpnessAfter: 'After',
    addMore: 'Add',
    batchCount: 'Photo Queue',
    statusPending: 'Queued',
    statusWorking: 'Deblurring',
    statusDone: 'Sharp',
    statusError: 'Error',
    engineLabel: 'Processing Engine',
    engineBrowser: 'Browser (0 Byte)',
    engineLocalAi: 'Local RTX AI',
    engineLocalConnected: 'GPU Ready',
    engineLocalSetup: 'Setup / Connect',
    presetTitle: 'Blur Type',
    presetDefocus: 'Out of Focus',
    presetDefocusSub: 'Defocus / Soft',
    presetMotion: 'Camera Shake',
    presetMotionSub: 'Motion Blur',
    presetPortrait: 'Wedding & Portrait',
    presetPortraitSub: 'Skin Safe',
    presetText: 'Text & Details',
    presetTextSub: 'Crisp Edges',
    radiusLabel: 'Focus Radius',
    lengthLabel: 'Shake Length',
    angleLabel: 'Shake Angle',
    iterationsLabel: 'Deconvolution Passes',
    denoiseLabel: 'Noise Guard',
    strengthLabel: 'Recovery Strength',
    faceRestoreLabel: 'CodeFormer Face Restore',
    fidelityLabel: 'Face Fidelity (Natural)',
    formatLabel: 'Export Format',
    deblurAllBtn: 'Photos — Batch Deblur',
    deblurWorkingBtn: 'Batch Processing',
    downloadOne: 'Download Current',
    readyBannerTitle: 'Batch Deblur Complete',
    readyBannerSub: 'Avg sharpness boost · Watermark-free export',
    zipFilename: 'dervis-net-batch-deblurred.zip',
    modalTitle: 'Local GPU AI Engine (Free · Topaz Alternative)',
    modalSub:
      'Runs 100% offline on your NVIDIA RTX or Apple Silicon machine. Preserves camera EXIF metadata and applies deep learning restoration to heavy wedding/portrait blur.',
    modalUrlLabel: 'Local Engine URL',
    modalConnectBtn: 'Test Connection & Enable',
    modalChecking: 'Checking...',
    modalConnectedOk: 'Local GPU AI engine connected and ready.',
    modalConnectErr: 'Local engine is not running yet. Start it in 1 step below.',
    modalModelsTitle: 'Included Open-Source AI Models',
    modalCmdTitle: 'One-Step Launch (Windows / Terminal)',
    modalCopy: 'Copy',
    modalCopied: 'Copied',
    modalClose: 'Close',
  },
};

export function detectInitialLang(): Lang {
  if (typeof window === 'undefined') return 'tr';
  const param = new URLSearchParams(window.location.search).get('lang');
  if (param === 'en' || param === 'tr') return param;
  try {
    const saved = localStorage.getItem('dervis-net-lang');
    if (saved === 'en' || saved === 'tr') return saved;
  } catch {
    // ignore storage restrictions
  }
  return 'tr';
}
