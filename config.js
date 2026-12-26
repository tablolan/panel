// tablolan ekip paneli — ayarlar
// Supabase bağlantısı (publishable key herkese açık olabilir; verileri RLS kuralları korur)
export const SUPABASE_URL = 'https://antsvrzoozvcknvmkucj.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_Nq7ljRgiDtLn0tsOmbKbuQ_dmoIo1qS';
export const BUCKET = 'gorseller';

// Görev durumları ve öncelikleri (veritabanındaki değerlerle aynı olmalı)
export const STATUSES = [
  { id: 'yapilacak', label: 'Yapılacak' },
  { id: 'yapiliyor', label: 'Yapılıyor' },
  { id: 'incelemede', label: 'İncelemede' },
  { id: 'bitti', label: 'Bitti' },
];
export const PRIORITIES = [
  { id: 'dusuk', label: 'Düşük' },
  { id: 'normal', label: 'Normal' },
  { id: 'yuksek', label: 'Yüksek' },
  { id: 'acil', label: 'Acil' },
];

// Bölümler (Excel sayfaları). Yeni bölüm = veritabanında yeni tablo + buraya bir kayıt.
// Alan türleri: text, longtext, number, select, date, datetime, url, bool
//   list: listede sütun · filter: üstte filtre · opt: seçenek listesi adı (Ayarlar > Seçenek listeleri)
//   opt: '@olculer' -> Maliyet sayfasındaki ölçüler · readonly: hesaplanan alan · required: boş olamaz
const STORY_FIELDS = (withReviews) => [
  { name: 'no', label: 'No', type: 'number', list: true },
  { name: 'baslik', label: 'Başlık', type: 'text', list: true, required: true, wide: true },
  { name: 'durum', label: 'Durum', type: 'select', opt: 'durum', list: true, filter: true },
  { name: 'kitle', label: 'Kitle', type: 'select', opt: 'kitle', list: true, filter: true },
  { name: 'duygu', label: 'Duygu', type: 'select', opt: 'duygu', list: true, filter: true },
  { name: 'dekor_uyumu', label: 'Dekor uyumu', type: 'select', opt: 'dekor_uyumu' },
  { name: 'sorumlu', label: 'Sorumlu', type: 'select', opt: 'sorumlu', filter: true },
  { name: 'tur', label: 'Tür', type: 'select', options: ['Gerçek', 'Sahte'] },
  { name: 'kanca', label: 'Hikâye kancası', type: 'longtext' },
  { name: 'tablo_sahne', label: 'Tablo (sahne tarifi)', type: 'longtext' },
  { name: 'ai_prompt', label: 'AI görsel prompt', type: 'longtext' },
  { name: 'olay_orgusu', label: 'Olay örgüsü', type: 'longtext' },
  { name: 'final_cumlesi', label: 'Final cümlesi', type: 'longtext' },
  ...(withReviews ? [
    { name: 'saruhan_review', label: 'Saruhan review', type: 'longtext' },
    { name: 'metehan_review', label: 'Metehan review', type: 'longtext' },
  ] : []),
  { name: 'kaynak_lisans', label: 'Kaynak ve lisans', type: 'longtext' },
  { name: 'dogrulama_notu', label: 'Doğrulama ve risk notu', type: 'longtext' },
  { name: 'olcu', label: 'Ölçü', type: 'select', opt: '@olculer' },
  { name: 'satilan_adet', label: 'Satılan adet', type: 'number' },
];

export const COLLECTIONS = [
  {
    key: 'gercek', table: 'hikayeler', where: { tur: 'Gerçek' }, label: 'Gerçek hikayeler', single: 'Hikaye',
    titleField: 'baslik', media: true, order: { col: 'no' }, fields: STORY_FIELDS(true),
  },
  {
    key: 'sahte', table: 'hikayeler', where: { tur: 'Sahte' }, label: 'Sahte hikayeler', single: 'Hikaye',
    titleField: 'baslik', media: true, order: { col: 'no' }, fields: STORY_FIELDS(false),
  },
  {
    key: 'telifsiz', table: 'telifsiz_tablolar', label: 'Telifsiz tablolar', single: 'Tablo',
    titleField: 'tablo', media: true, order: { col: 'no' },
    fields: [
      { name: 'no', label: 'No', type: 'number', list: true },
      { name: 'tablo', label: 'Tablo', type: 'text', list: true, required: true, wide: true },
      { name: 'ressam_yil', label: 'Ressam · Yıl', type: 'text', list: true },
      { name: 'durum', label: 'Durum', type: 'select', opt: 'durum', list: true, filter: true },
      { name: 'kitle', label: 'Kitle', type: 'select', opt: 'kitle', list: true, filter: true },
      { name: 'dekor_uyumu', label: 'Dekor uyumu', type: 'select', opt: 'dekor_uyumu' },
      { name: 'sorumlu', label: 'Sorumlu', type: 'select', opt: 'sorumlu', filter: true },
      { name: 'muze', label: 'Müze', type: 'text', filter: true },
      { name: 'gorsel_lisans', label: 'Görsel / lisans', type: 'text' },
      { name: 'hikaye_kancasi', label: 'Hikâye kancası (açılış)', type: 'longtext' },
      { name: 'dogrulanmis_notlar', label: 'Doğrulanmış hikâye notları', type: 'longtext' },
      { name: 'kontrol_notu', label: 'Kontrol notu', type: 'longtext' },
      { name: 'saruhan_review', label: 'Saruhan review', type: 'longtext' },
      { name: 'olcu', label: 'Ölçü', type: 'select', opt: '@olculer' },
      { name: 'satilan_adet', label: 'Satılan adet', type: 'number' },
    ],
  },
  {
    key: 'stiller', table: 'donem_stilleri', label: 'Dönem stilleri', single: 'Stil kartı',
    hint: 'Görsel promptlarında ressam adı kullanılmaz; dönem karakteristiği bu kartlardan türetilir.',
    titleField: 'kod', order: { col: 'kod' },
    fields: [
      { name: 'kod', label: 'Kod', type: 'text', list: true, required: true },
      { name: 'stil_adi', label: 'Stil adı', type: 'text', list: true },
      { name: 'donem_yer', label: 'Dönem / yer', type: 'text', list: true },
      { name: 'test_durumu', label: 'Test durumu', type: 'text', list: true },
      { name: 'teknik', label: 'Teknik & yüzey', type: 'longtext' },
      { name: 'palet', label: 'Palet', type: 'longtext' },
      { name: 'isik', label: 'Işık', type: 'longtext' },
      { name: 'kompozisyon', label: 'Kompozisyon & figür kuralı', type: 'longtext' },
      { name: 'prompt_blogu', label: 'Prompt bloğu (İngilizce)', type: 'longtext' },
      { name: 'kacin', label: 'Kaçın (negatif)', type: 'longtext' },
      { name: 'uygun_hikayeler', label: 'Uygun hikâyeler', type: 'longtext' },
    ],
  },
  {
    key: 'promptlar', table: 'prompt_kaydi', label: 'Prompt kaydı', single: 'Prompt',
    hint: "fal.ai'ye gönderilen her istek buraya eklenir; kurallar Ekip > Kurallar'da.",
    titleField: 'proje', media: true, order: { col: 'no', asc: false },
    fields: [
      { name: 'no', label: 'No', type: 'number', list: true },
      { name: 'tarih', label: 'Tarih', type: 'datetime', list: true },
      { name: 'proje', label: 'Video / proje', type: 'text', list: true, filter: true },
      { name: 'tur', label: 'Tür', type: 'text', list: true, filter: true },
      { name: 'model', label: 'Model (endpoint)', type: 'text', filter: true },
      { name: 'sonuc', label: 'Sonuç', type: 'text', list: true, filter: true },
      { name: 'donem_kodu', label: 'Dönem kartı (kod)', type: 'text' },
      { name: 'ressam_adi', label: 'Ressam adı geçiyor mu?', type: 'text' },
      { name: 'prompt', label: 'Prompt / metin', type: 'longtext' },
      { name: 'parametreler', label: 'Parametreler', type: 'longtext' },
      { name: 'referanslar', label: 'Referans görsel(ler)', type: 'longtext' },
      { name: 'cikti_linki', label: 'Çıktı linki', type: 'url', wide: true },
      { name: 'request_id', label: 'Request ID', type: 'text' },
      { name: 'onizleme', label: 'Görsel (önizleme) notu', type: 'text' },
      { name: 'notlar', label: 'Not', type: 'longtext' },
    ],
  },
  {
    key: 'ureticiler', table: 'ureticiler', label: 'Üretici listesi', single: 'Firma',
    titleField: 'firma', order: { col: 'firma' },
    fields: [
      { name: 'firma', label: 'Firma', type: 'text', list: true, required: true },
      { name: 'durum', label: 'Durum', type: 'select', opt: 'uretici_durum', list: true, filter: true },
      { name: 'telefon', label: 'Telefon', type: 'text', list: true },
      { name: 'eposta_web', label: 'E-posta / web', type: 'text', list: true },
      { name: 'adres', label: 'Şehir ve adres', type: 'text', wide: true },
      { name: 'neden_uygun', label: 'Neden uygun', type: 'longtext' },
      { name: 'dikkat', label: 'Dikkat / sorulacak', type: 'longtext' },
      { name: 'gorusme_notu', label: 'Görüşme notu', type: 'longtext' },
    ],
  },
  {
    key: 'muhasebe', table: 'muhasebe', label: 'Muhasebe', single: 'Kayıt', summary: 'muhasebe',
    hint: "Her para giriş-çıkışı bir satır. Abonelik ödemesini bir kez yaz; harcanan token/krediyi ayrı satırda 'Token / kredi'ye yaz, ücreti yoksa tutarı boş bırak.",
    titleField: 'aciklama', order: { col: 'tarih', asc: false },
    fields: [
      { name: 'tarih', label: 'Tarih', type: 'date', list: true },
      { name: 'tur', label: 'Tür', type: 'select', opt: 'muhasebe_tur', list: true, filter: true, required: true },
      { name: 'kategori', label: 'Kategori', type: 'select', opt: 'muhasebe_kategori', list: true, filter: true },
      { name: 'aciklama', label: 'Açıklama (ne alındı / satıldı)', type: 'text', list: true, wide: true },
      { name: 'ilgili', label: 'İlgili video / tablo', type: 'text' },
      { name: 'token_kredi', label: 'Token / kredi', type: 'number' },
      { name: 'tutar', label: 'Tutar', type: 'number', list: true },
      { name: 'para_birimi', label: 'Para birimi', type: 'select', opt: 'para_birimi', list: true },
      { name: 'kur', label: 'Kur (TRY değilse)', type: 'number' },
      { name: 'tutar_tl', label: 'Tutar (₺)', type: 'number', list: true, readonly: true },
      { name: 'kim_odedi', label: 'Kim ödedi', type: 'select', opt: 'sorumlu', filter: true },
      { name: 'kaynak', label: 'Kaynak', type: 'select', opt: 'muhasebe_kaynak', filter: true },
      { name: 'geri_odendi', label: 'Geri ödendi mi?', type: 'select', opt: 'evet_hayir' },
      { name: 'fis', label: 'Fiş', type: 'select', opt: 'fis' },
    ],
  },
  {
    key: 'kurallar', table: 'kurallar', label: 'Kurallar', single: 'Kural', group: 'Ekip',
    titleField: 'metin', order: { col: 'sira' },
    fields: [
      { name: 'kapsam', label: 'Kapsam', type: 'text', list: true, filter: true },
      { name: 'sira', label: 'Sıra', type: 'number', list: true },
      { name: 'metin', label: 'Kural', type: 'longtext', list: true, required: true },
    ],
  },
];
