# tablolan · ekip paneli

Ekip içi panel: hikayeler, telifsiz tablolar, dönem stilleri, prompt kaydı, üreticiler, muhasebe, maliyet/fiyat, görevler.

- **Arayüz:** bu repodaki düz HTML/CSS/JS (derleme adımı yok). GitHub Pages ile yayınlanır.
- **Veri:** Supabase (Postgres). Her tablo RLS ile korunur; sadece davet listesindeki aktif üyeler okuyup yazabilir.
- **Görseller:** Supabase Storage, `gorseller` kovası (private). Her görselin küçük önizlemesi ve orijinali saklanır.
- **Yeni bölüm eklemek:** Supabase'de tablo oluştur (aynı `extra`, `created_by`, `updated_*` sütunları + `team full access` politikası), sonra `config.js` içindeki `COLLECTIONS` listesine bir kayıt ekle.
- **Claude ile:** Supabase bağlayıcısı bağlı bir Claude, tablolara doğrudan SQL ile kayıt ekleyip güncelleyebilir. Kayıt ekledikten sonra paneli yenilemek yeterli.
