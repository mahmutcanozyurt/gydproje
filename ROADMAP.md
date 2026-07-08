# Vesta Global — Yol Haritası

> Vizyon: Türkiye çapında gayrimenkul + ticaret arz/talep eşleştirme ve aracılık platformu.
> Talepler (alıcı) ve arzlar (satıcı/ilan) yapılandırılmış kayıt olarak toplanır,
> eşleştirilir ve Vesta iki taraf arasında aracılık ederek komisyon alır.
> Acente ağı havuzu hem besleyen hem satan dağıtım kanalıdır.

---

## Faz 0 — Temel: Kalıcı veri + güvenlik (ÖN ŞART)

Mevcut durum: tüm veriler `server.js` içinde bellek içi dizilerde, sunucu yeniden
başlayınca siliniyor. Şifreler düz metin, API uçlarında yetkilendirme yok.

- [x] ~~PostgreSQL~~ → Geliştirme için SQLite kuruldu (db.js, better-sqlite3); canlıda Turso/Neon'a geçilecek (bkz. Faz 5)
- [ ] Şema: `members`, `offices`, `office_employees`, `leads`, `listings`,
      `demands`, `contracts`, `matches` (detay aşağıda)
- [x] Bellek içi dizilerden DB'ye geçiş (5 koleksiyon kalıcı, seed korundu)
- [x] Şifre hash'leme (bcrypt) — kayıt ve giriş akışları güncellendi
- [x] Oturum yönetimi: JWT (12 saat), rol bazlı erişim (admin / office / member)
- [x] Açık uçların korunması: 26 rota requireAuth ile korundu; kurumsal e-posta girişi client-side sahte doğrulamadan gerçek API'ye taşındı

## Faz 1 — Arz envanteri: İlanlar gerçek kayıt olur

- [ ] İlan (listing) modeli: tür (konut/arsa/sanayi/turizm/ticari/franchise),
      il/ilçe, fiyat, m², nitelikler, görseller, durum, kaynak (Vesta/acente)
- [ ] Acente "Yeni Mülk Bildirimi" formu DB'ye kaydeder
- [ ] Admin ilan onay kuyruğu (incelemede → onaylı → havuzda / reddedildi)
- [ ] Admin "Kurumsal İlanlar" ve acente "Paylaşılan Portföy" ekranları
      gerçek envantere bağlanır (mock içerik kalkar)

## Faz 2 — Talep kaydı: Sihirbaz e-postadan kurtulur

- [ ] Talep (demand) modeli: işlem türü (alım/satım), kategori, il/ilçe,
      bütçe aralığı, vade, getiri beklentisi
- [ ] Sihirbaz çıktısı DB'ye kaydedilir; e-posta bildirimi yan etki olarak kalır
- [ ] Admin "Gelen Talepler" gerçek kayıtlara bağlanır
- [ ] Talep durum takibi: yeni → değerlendirmede → eşleştirildi → sonuçlandı

## Faz 3 — Eşleştirme motoru (platformun kalbi)

- [ ] v1 kural bazlı: kategori + lokasyon (il → ilçe) + bütçe aralığı kesişimi;
      admin talebi açınca "uyan ilanlar" otomatik listelenir
- [ ] v2 puanlama: kısmi eşleşme skoru (komşu ilçe, bütçe toleransı vb.)
- [ ] Eşleşme onayı → mevcut sözleşme akışını tetikler
      (yer gösterme / yetki belgesi; ofis imzası → yatırımcı imzası → CEO onayı)

## Faz 4 — Operasyonu ölçekleme

- [ ] Acente self-servis başvuru → admin onayı → kod üretimi
- [ ] Komisyon takibi gerçek işlem kayıtlarına bağlanır
- [ ] Bildirimler: eşleşme/talep için e-posta, sonra SMS/WhatsApp
- [ ] Kod modülerleştirme: `app.js` (~5.700 satır) ve `server.js` (~1.900 satır)
      tek dosyadan modüllere bölünür

## Faz 5 — Canlıya alma

- [ ] **ÖNEMLİ — Veritabanı geçişi:** Geliştirmede kullanılan SQLite (`vesta.db`)
      Vercel serverless'ta ÇALIŞMAZ (disk geçicidir, yazılan dosya kaybolur).
      Canlıya almadan önce `db.js` katmanı şunlardan birine taşınır:
      **Turso** (bulut SQLite, ücretsiz katman, en az değişiklik) veya
      **Neon Postgres** (ücretsiz katman, Faz 1-2'nin ilişkisel hedefiyle uyumlu).
      VPS/kalıcı diskli hosting seçilirse SQLite olduğu gibi kalabilir.
- [ ] Hosting kararı (Vercel + yönetilen Postgres uyumlu), alan adı, HTTPS
- [ ] KVKK aydınlatma metni ve açık rıza akışları (kişisel veri toplanıyor)
- [ ] Yasal sözleşme şablonlarının avukat onayı

---

## Faz 0 — Detay Plan

### Veritabanı şeması (ilk sürüm)

```
members            id, name, email (unique), password_hash, phone,
                   assigned_office_id → offices, assigned_employee_id → office_employees,
                   profile (jsonb), last_active_at, created_at

offices            id, name, email (unique), password_hash, phone, region_city,
                   region_district, status (gold/silver/bronz/partner), b2b_code (unique),
                   last_active_at, created_at

office_employees   id, office_id → offices, name, email, role_title,
                   b2b_code (unique), last_active_at, created_at

leads              id, type (bireysel/kurumsal), name, email, phone, subject,
                   raw_data (jsonb), status, created_at
                   -- Faz 2'de demands tablosuna evrilir; şimdilik mevcut yapı taşınır

listings           id, source (vesta/office), office_id → offices (nullable),
                   category, title, description, city, district, price,
                   area_m2, attributes (jsonb), images (jsonb),
                   status (incelemede/onaylı/satıldı/pasif), created_at
                   -- Faz 1'de kullanılır, şema Faz 0'da açılır

demands            id, member_id → members (nullable), transaction_type (alım/satım),
                   category, city, district, budget_min, budget_max,
                   term_expectation, return_expectation, status, created_at
                   -- Faz 2'de kullanılır, şema Faz 0'da açılır

contracts          id, contract_no, title, type, member_id → members,
                   office_id → offices, assigned_by, status,
                   office_signed_at, investor_signed_at, admin_approved_at,
                   content (jsonb), created_at

matches            id, demand_id → demands, listing_id → listings, score,
                   status (önerildi/onaylandı/reddedildi), created_at
                   -- Faz 3'te kullanılır
```

### Kimlik doğrulama

- bcrypt ile hash (`password_hash`); kayıt/girişte düz metin şifre asla saklanmaz
- Girişte JWT üret (payload: user id, role: admin|office|employee|member, office_id)
- `requireAuth(roles)` middleware'i; korunan uçlara eklenir
- Erişim kodu girişleri (VESTA-... kodları) aynı JWT'yi üretir, akış değişmez

### Endpoint geçiş sırası

1. DB bağlantısı + şema migration + seed (mevcut demo veriler)
2. `members` uçları (register/login/profile/assign) → DB + bcrypt + JWT
3. `offices` + `b2b` uçları → DB
4. `contracts` + `investor-contracts` uçları → DB
5. `leads` → DB
6. Korumaların açılması (requireAuth) — frontend fetch'lerine token eklenir

### Geçiş notları

- Frontend'de `localStorage`/`sessionStorage` oturum simülasyonu var; JWT'ye
  bağlanırken login yanıtındaki token saklanıp `Authorization: Bearer` ile gönderilir
- `.env`'e `DATABASE_URL` ve `JWT_SECRET` eklenir (repo'ya girmez)
- Vercel serverless (api/index.js) bağlantı havuzu ister → Neon/Supabase'in
  serverless driver'ı veya pgbouncer kullanılır
